"""End-to-end yfinance pipeline orchestration and retry-failed merge."""

from __future__ import annotations

import functools
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass, field
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any
from urllib.error import URLError

from .dataset import (
    AssembledDataset,
    NoWeeklyDataError,
    RetryStockUpdate,
    apply_retry_merge,
    assemble_dataset,
    build_stock_daily_output,
    build_stock_outputs,
    load_dataset,
    write_dataset,
    write_retry_dataset,
)
from .config import PipelineConfig, load_indices_config
from .mapping import (
    MappingStore,
    apply_stock_fetch_result,
    load_mapping,
    select_retry_targets,
    summarize_mapping,
)
from .models import CollectedStock, DataQuality, ScreenerEntityRef, normalize_company_link
from .overrides import EMPTY_OVERRIDES, OverrideSet, apply_overrides_to_daily_bars, load_overrides
from .screener import (
    FixtureScreenerTransport,
    LiveScreenerTransport,
    ScreenerClient,
    ScreenerParseError,
    ScreenerTransport,
)
from .split_adjustments import (
    apply_screener_weekly_corroboration,
    apply_yahoo_split_adjustments,
    needs_screener_weekly_corroboration,
)
from .timeutils import completed_week_cutoff, format_generated_at, log_message, logged_stage
from .validation import validate_dataset
from .yfinance_client import (
    FixtureYFinanceProvider,
    LiveYFinanceProvider,
    YFinanceClient,
    aggregate_weekly_bars,
)

_COMPANY_FETCH_WORKERS = 4
_YFINANCE_REQUEST_DELAY_SECONDS = 1.0
_RETRY_PASS_DELAY_SECONDS = 5.0
_MAX_COLLECTION_PASSES = 10
_DEFERRED_RETRY_PASSES = _MAX_COLLECTION_PASSES - 1
_RETRYABLE_FETCH_ERROR_KINDS = frozenset({"rate_limited", "transient"})
_MAPPING_UPDATE_LOCK = threading.Lock()


def _has_retryable_fetch_error(fetched: _StockCandidateFetch | Exception) -> bool:
    return isinstance(fetched, _StockCandidateFetch) and any(
        candidate.error_kind in _RETRYABLE_FETCH_ERROR_KINDS
        for candidate in fetched.candidates
    )


@dataclass
class RunResult:
    dataset: AssembledDataset
    mapping_store: MappingStore
    output_dir: Path
    universe_total: int
    entity_count: int
    mapping_stats: dict[str, Any]
    failed_targets: list[tuple[str, str]] = field(default_factory=list)
    updated_stock_ids: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    retry_mode: bool = False


@dataclass
class _StockCandidateFetch:
    candidates: list[Any]
    bars_by_exchange: dict[str, list[Any]]


def _report_company_status(
    completed: int,
    total: int,
    entity: ScreenerEntityRef,
    *,
    position: int,
    operation: str,
    status: str,
    reason: str | None = None,
) -> None:
    result = f" status={status}"
    if reason:
        result += f"; reason={reason}"
    log_message(
        f"{operation}: completed {completed}/{total}; company {position}/{total} "
        f"{entity.company_name} [companyId={entity.screener_company_id}]{result}"
    )


def _report_company_completion(
    operation: str,
    total: int,
    *,
    collected: int,
    skipped: int,
) -> None:
    log_message(
        f"{operation} progress: completed {total}/{total} companies; "
        f"collected={collected}, skipped={skipped}"
    )


def _now_aware(config: PipelineConfig) -> datetime:
    if config.fixed_now is not None:
        now = config.fixed_now
        if now.tzinfo is None:
            raise ValueError("fixed_now must be timezone-aware")
        return now
    return datetime.now(timezone.utc)


def create_screener_transport(config: PipelineConfig) -> ScreenerTransport:
    if config.is_fixtures:
        return FixtureScreenerTransport(config.fixture_dir)
    return LiveScreenerTransport(request_delay_seconds=config.request_delay_ms / 1000.0)


def create_yfinance_client(config: PipelineConfig, *, sleep: Any = time.sleep) -> YFinanceClient:
    if config.is_fixtures:
        provider = FixtureYFinanceProvider(config.yfinance_fixture_dir)
        delay = 0.0
    else:
        provider = LiveYFinanceProvider(auto_adjust=False)
        delay = _YFINANCE_REQUEST_DELAY_SECONDS
    return YFinanceClient(
        provider,
        max_attempts=config.yfinance_max_attempts,
        retry_backoff_seconds=config.yfinance_backoff_seconds,
        request_delay_seconds=delay,
        cache_dir=config.cache_dir,
        sleep=sleep,
    )


def _compare_entities(left: ScreenerEntityRef, right: ScreenerEntityRef) -> int:
    try:
        left_id = int(left.screener_company_id)
        right_id = int(right.screener_company_id)
        by_id = (left_id > right_id) - (left_id < right_id)
    except ValueError:
        by_id = (left.screener_company_id > right.screener_company_id) - (
            left.screener_company_id < right.screener_company_id
        )
    if by_id != 0:
        return by_id
    return (left.company_code > right.company_code) - (left.company_code < right.company_code)


def collect_indices(
    screener: ScreenerClient,
    indices_config: Any,
    *,
    warnings: list[str] | None = None,
) -> list[Any]:
    benchmark_definition = indices_config.benchmark
    try:
        benchmark = screener.fetch_index_data(benchmark_definition)
    except Exception as exc:
        raise RuntimeError(
            f"Failed to fetch momentum benchmark index '{benchmark_definition.id}' "
            f"({benchmark_definition.name}): {exc}"
        ) from exc
    results = [benchmark]
    for definition in indices_config.indices:
        if definition.id == benchmark_definition.id:
            continue
        try:
            results.append(screener.fetch_index_data(definition))
        except Exception as exc:
            if warnings is not None:
                warnings.append(f"Skipping index '{definition.id}' ({definition.name}): {exc}")
    return results


def _fetch_fundamentals(
    screener: ScreenerClient,
    entity: ScreenerEntityRef,
    warnings: list[str] | None = None,
    data_quality_warnings: list[str] | None = None,
) -> tuple[Any, list[Any]]:
    attributes = None
    quarterly: list[Any] = []
    try:
        attributes = screener.fetch_company_attributes(entity)
    except (ScreenerParseError, URLError, OSError) as exc:
        if warnings is not None:
            warnings.append(f"Failed to fetch company attributes for {entity.screener_company_id}: {exc}")
        if data_quality_warnings is not None:
            data_quality_warnings.append(
                f"Failed to fetch Screener market cap for company {entity.screener_company_id}: {exc}"
            )
    else:
        if attributes is None or attributes.market_cap is None:
            message = f"Screener did not provide a market cap for company {entity.screener_company_id}."
            if warnings is not None:
                warnings.append(message)
            if data_quality_warnings is not None:
                data_quality_warnings.append(message)
    try:
        quarterly = screener.fetch_quarterly_results(entity)
    except (ScreenerParseError, URLError, OSError) as exc:
        if warnings is not None:
            warnings.append(f"Failed to fetch quarterly fundamentals for {entity.screener_company_id}: {exc}")
    return attributes, quarterly


def collect_stock_for_entity(
    entity: ScreenerEntityRef,
    *,
    mapping_store: MappingStore,
    overrides: OverrideSet,
    yfinance_client: YFinanceClient,
    screener: ScreenerClient,
    config: PipelineConfig,
    now: datetime,
    warnings: list[str] | None = None,
) -> tuple[CollectedStock | None, str | None]:
    fetched = _fetch_stock_candidates(
        entity,
        mapping_store=mapping_store,
        yfinance_client=yfinance_client,
        min_bars=config.min_bars,
    )
    return _assemble_stock_from_candidates(
        entity,
        fetched,
        mapping_store=mapping_store,
        overrides=overrides,
        screener=screener,
        config=config,
        now=now,
        warnings=warnings,
    )


def _fetch_stock_candidates(
    entity: ScreenerEntityRef,
    *,
    mapping_store: MappingStore,
    yfinance_client: YFinanceClient,
    min_bars: int,
) -> _StockCandidateFetch:
    company_id = entity.screener_company_id
    entry = mapping_store.stocks[company_id]
    symbols: dict[str, str] = entry["yfinanceSymbols"]
    candidate_results: list[Any] = []
    bars_by_exchange: dict[str, list[Any]] = {}
    for exchange, symbol in symbols.items():
        candidate, bars = yfinance_client.fetch_exchange_candidate(
            exchange,
            symbol,
            min_bars=min_bars,
        )
        candidate_results.append(candidate)
        bars_by_exchange[exchange] = bars
    return _StockCandidateFetch(candidate_results, bars_by_exchange)


def _assemble_stock_from_candidates(
    entity: ScreenerEntityRef,
    fetched: _StockCandidateFetch,
    *,
    mapping_store: MappingStore,
    overrides: OverrideSet,
    screener: ScreenerClient,
    config: PipelineConfig,
    now: datetime,
    warnings: list[str] | None = None,
) -> tuple[CollectedStock | None, str | None]:
    company_id = entity.screener_company_id
    entry = mapping_store.stocks[company_id]
    with _MAPPING_UPDATE_LOCK:
        outcome = apply_stock_fetch_result(
            mapping_store,
            company_id,
            fetched.candidates,
            checked_at=now,
            min_bars=config.min_bars,
        )
    if outcome.selected is None:
        return None, entry.get("lastError") or "no usable yfinance history"

    selected_exchange = outcome.selected.exchange
    selected_candidate = next(
        candidate
        for candidate in fetched.candidates
        if candidate.exchange == selected_exchange
    )
    selected_bars = fetched.bars_by_exchange.get(selected_exchange, [])
    if not selected_bars:
        return None, f"selected exchange {selected_exchange} returned no usable bars"
    data_quality_warnings = list(selected_candidate.data_quality_warnings)
    if selected_candidate.error_kind == "too_short":
        data_quality_warnings.append(
            f"Limited price history: {len(selected_bars)} valid daily bar(s); "
            "indicator history may be incomplete."
        )
    elif selected_candidate.error_kind == "stale":
        data_quality_warnings.append(
            "The selected exchange candidate was marked as stale; displayed prices may lag."
        )
    for candidate in fetched.candidates:
        if candidate.exchange != selected_exchange:
            data_quality_warnings.extend(
                f"{candidate.exchange}: {warning}"
                for warning in candidate.data_quality_warnings
            )
            if candidate.error_kind in {"too_short", "stale", "invalid_data"}:
                data_quality_warnings.append(
                    f"{candidate.exchange} history quality issue: "
                    f"{candidate.error or candidate.error_kind}."
                )
        if (
            candidate.exchange != selected_exchange
            and candidate.error_kind in _RETRYABLE_FETCH_ERROR_KINDS
        ):
            data_quality_warnings.append(
                f"{candidate.exchange} history remains unavailable after retries "
                f"({candidate.error_kind})."
            )
    company_overrides = overrides.for_company(company_id, entity.company_code)
    split_adjustment = apply_yahoo_split_adjustments(
        selected_bars,
        selected_candidate.split_events,
        symbol=outcome.selected.symbol,
        overridden_ex_dates=[item.ex_date for item in company_overrides],
    )
    data_quality_warnings.extend(split_adjustment.warnings)
    adjusted_bars = split_adjustment.bars
    applied_split_adjustments = list(split_adjustment.audit)
    as_of_week = completed_week_cutoff(now)
    if needs_screener_weekly_corroboration(
        adjusted_bars,
        selected_candidate.split_events,
        split_adjustment.audit,
        as_of_week=as_of_week,
    ):
        audited_event_dates = {item.get("eventDate") for item in split_adjustment.audit}
        unresolved_split_events = tuple(
            (event_date, ratio)
            for event_date, ratio in selected_candidate.split_events
            if event_date.isoformat() not in audited_event_dates
        )
        try:
            screener_weekly_prices = screener.fetch_weekly_stock_prices(entity)
        except (ScreenerParseError, URLError, OSError) as exc:
            data_quality_warnings.append(
                f"Potential price-scale issue could not be corroborated against Screener weekly closes "
                f"({type(exc).__name__}: {exc}); no inferred adjustment was applied."
            )
        else:
            corroboration = apply_screener_weekly_corroboration(
                adjusted_bars,
                screener_weekly_prices,
                split_events=unresolved_split_events,
                symbol=outcome.selected.symbol,
                as_of_week=as_of_week,
                overridden_ex_dates=[item.ex_date for item in company_overrides],
            )
            adjusted_bars = corroboration.bars
            applied_split_adjustments.extend(corroboration.audit)
            data_quality_warnings.extend(corroboration.warnings)
    overridden_bars, override_audit = apply_overrides_to_daily_bars(
        adjusted_bars,
        overrides,
        screener_company_id=company_id,
        company_code=entity.company_code,
    )
    weekly_bars = aggregate_weekly_bars(overridden_bars)
    if not weekly_bars:
        return None, "daily history produced no weekly bars"
    attributes, quarterly = _fetch_fundamentals(
        screener,
        entity,
        warnings,
        data_quality_warnings,
    )
    return (
        CollectedStock(
            entity=entity,
            attributes=attributes,
            weekly_bars=tuple(weekly_bars),
            quarterly_results=tuple(quarterly),
            selected_symbol=outcome.selected.symbol,
            selected_exchange=selected_exchange,
            applied_overrides=override_audit,
            applied_split_adjustments=tuple(applied_split_adjustments),
            daily_bars=tuple(overridden_bars),
            data_quality_warnings=tuple(data_quality_warnings),
        ),
        None,
    )


def _assemble_company_safely(
    entity: ScreenerEntityRef,
    fetched: _StockCandidateFetch | Exception,
    *,
    mapping_store: MappingStore,
    overrides: OverrideSet,
    screener: ScreenerClient,
    config: PipelineConfig,
    now: datetime,
) -> tuple[CollectedStock | None, str | None, list[str]]:
    local_warnings: list[str] = []
    try:
        if isinstance(fetched, Exception):
            raise fetched
        stock, failure = _assemble_stock_from_candidates(
            entity,
            fetched,
            mapping_store=mapping_store,
            overrides=overrides,
            screener=screener,
            config=config,
            now=now,
            warnings=local_warnings,
        )
        return stock, failure, local_warnings
    except Exception as exc:
        return None, f"stock collection failed: {exc}", local_warnings


def _build_retry_update(
    entity: ScreenerEntityRef,
    fetched: _StockCandidateFetch | Exception,
    *,
    mapping_store: MappingStore,
    overrides: OverrideSet,
    screener: ScreenerClient,
    config: PipelineConfig,
    now: datetime,
    benchmark_dates: list[date],
    benchmark_closes: list[float],
    as_of_week: date,
    generated_at: str,
) -> tuple[RetryStockUpdate | None, str | None, list[str]]:
    stock, failure, local_warnings = _assemble_company_safely(
        entity,
        fetched,
        mapping_store=mapping_store,
        overrides=overrides,
        screener=screener,
        config=config,
        now=now,
    )
    if stock is None:
        return None, failure or "no usable yfinance history", local_warnings
    try:
        summary_row, detail, flat_breakouts = build_stock_outputs(
            stock,
            benchmark_dates,
            benchmark_closes,
            as_of_week,
            generated_at,
        )
        daily_detail = build_stock_daily_output(stock, as_of_week, generated_at)
    except NoWeeklyDataError as exc:
        return None, str(exc), local_warnings
    return (
        RetryStockUpdate(
            screener_company_id=entity.screener_company_id,
            summary=summary_row,
            detail=detail,
            flat_breakouts=tuple(flat_breakouts),
            daily_detail=daily_detail,
        ),
        None,
        local_warnings,
    )


def _fetch_company_candidates_concurrently(
    companies: list[tuple[int, ScreenerEntityRef]],
    *,
    mapping_store: MappingStore,
    yfinance_client: YFinanceClient,
    min_bars: int,
):
    with ThreadPoolExecutor(max_workers=_COMPANY_FETCH_WORKERS) as executor:
        futures = {
            executor.submit(
                _fetch_stock_candidates,
                entity,
                mapping_store=mapping_store,
                yfinance_client=yfinance_client,
                min_bars=min_bars,
            ): (position, entity)
            for position, entity in companies
        }
        for future in as_completed(futures):
            position, entity = futures[future]
            try:
                fetched = future.result()
            except Exception as exc:
                fetched = exc
            yield position, entity, fetched


def _retry_retryable_company_fetches(
    fetches: dict[int, tuple[ScreenerEntityRef, _StockCandidateFetch | Exception]],
    *,
    mapping_store: MappingStore,
    yfinance_client: YFinanceClient,
    min_bars: int,
    sleep: Any,
    operation: str,
) -> None:
    pending = [
        (entity, fetched)
        for _, (entity, fetched) in sorted(fetches.items())
        if _has_retryable_fetch_error(fetched)
    ]
    if not pending:
        return

    log_message(
        f"{operation} retry recovery: up to {_MAX_COLLECTION_PASSES} total passes "
        f"(1 initial + {_DEFERRED_RETRY_PASSES} retries) for {len(pending)} companies; "
        f"cooldown={_RETRY_PASS_DELAY_SECONDS:.1f}s/pass"
    )
    for retry_attempt in range(1, _DEFERRED_RETRY_PASSES + 1):
        pending = [
            (entity, fetched)
            for entity, fetched in pending
            if _has_retryable_fetch_error(fetched)
        ]
        if not pending:
            break
        log_message(
            f"{operation} retry recovery: starting retry pass "
            f"{retry_attempt}/{_DEFERRED_RETRY_PASSES} for {len(pending)} companies"
        )
        sleep(_RETRY_PASS_DELAY_SECONDS)
        for retry_position, (entity, fetched) in enumerate(pending, start=1):
            limited_exchanges = [
                candidate.exchange
                for candidate in fetched.candidates
                if candidate.error_kind in _RETRYABLE_FETCH_ERROR_KINDS
            ]
            log_message(
                f"{operation} retry recovery: pass {retry_attempt}/"
                f"{_DEFERRED_RETRY_PASSES}, company {retry_position}/{len(pending)}: "
                f"{entity.company_name} [companyId={entity.screener_company_id}] "
                f"exchanges={','.join(limited_exchanges)}"
            )
            symbols: dict[str, str] = mapping_store.stocks[entity.screener_company_id]["yfinanceSymbols"]
            for candidate_index, candidate in enumerate(fetched.candidates):
                if candidate.error_kind not in _RETRYABLE_FETCH_ERROR_KINDS:
                    continue
                replacement, bars = yfinance_client.fetch_exchange_candidate(
                    candidate.exchange,
                    symbols[candidate.exchange],
                    min_bars=min_bars,
                )
                fetched.candidates[candidate_index] = replacement
                fetched.bars_by_exchange[candidate.exchange] = bars
                log_message(
                    f"{operation} retry recovery: company {entity.company_name} "
                    f"[companyId={entity.screener_company_id}] exchange={candidate.exchange} "
                    f"retry={retry_attempt}/{_DEFERRED_RETRY_PASSES} "
                    f"status={'recovered' if replacement.error_kind not in _RETRYABLE_FETCH_ERROR_KINDS else 'still_retryable'}"
                )


def _load_override_set(path: str | Path) -> OverrideSet:
    if path is None:
        return EMPTY_OVERRIDES
    return load_overrides(path)


def _ensure_candidate_mapping(mapping_store: MappingStore, entity: ScreenerEntityRef) -> None:
    """Create a candidate mapping entry for a newly seen Screener company.

    Screener's company URL code is the best available exchange-neutral seed;
    both NSE and BSE candidates are probed and the longer usable history wins.
    """
    company_id = entity.screener_company_id
    if company_id in mapping_store.stocks:
        return
    code = entity.company_code.strip()
    mapping_store.stocks[company_id] = {
        "companyCode": code,
        "companyName": entity.company_name or code,
        "yfinanceSymbols": {
            "NSE": f"{code}.NS",
            "BSE": f"{code}.BO",
        },
        "status": "candidate",
        "lastRunStatus": "not_run",
        "lastError": None,
        "failureCount": 0,
    }
    mapping_store.validate()


def run_pipeline(
    config: PipelineConfig,
    *,
    now: datetime | None = None,
    sleep: Any = time.sleep,
) -> RunResult:
    run_at = now if now is not None else _now_aware(config)
    if run_at.tzinfo is None:
        raise ValueError("now must be timezone-aware")
    mapping_store = load_mapping(config.effective_mapping_file)
    overrides = _load_override_set(config.overrides_file)
    indices_config = load_indices_config(config.indices_file)
    screener = ScreenerClient(create_screener_transport(config))
    yfinance_client = create_yfinance_client(config, sleep=sleep)
    warnings: list[str] = []
    if config.max_pages < 1:
        raise ValueError("max_pages must be positive")
    if config.max_entities is not None and config.max_entities < 1:
        raise ValueError("max_entities must be positive when provided")

    with logged_stage("Screener index collection"):
        collected_indices = collect_indices(screener, indices_config, warnings=warnings)
    with logged_stage("Screener company-universe fetch"):
        universe = screener.fetch_universe(config.query_link, config.max_pages)
    entities = sorted(universe.entities, key=functools.cmp_to_key(_compare_entities))
    if not entities:
        raise RuntimeError(
            f"Screener universe query failed or returned zero companies: {config.query_link}"
        )
    if config.max_entities is not None:
        entities = entities[: config.max_entities]
    data_quality = DataQuality()
    total_entities = len(entities)
    log_message(
        f"YFinance collection: starting {total_entities} companies "
        f"with {_COMPANY_FETCH_WORKERS} Yahoo fetch workers"
    )
    candidate_fetches: dict[int, tuple[ScreenerEntityRef, _StockCandidateFetch | Exception]] = {}
    company_results: dict[int, tuple[CollectedStock | None, str | None]] = {}
    pending: list[tuple[int, ScreenerEntityRef]] = []
    for current, entity in enumerate(entities, start=1):
        _ensure_candidate_mapping(mapping_store, entity)
        entry = mapping_store.stocks[entity.screener_company_id]
        if entry.get("status") == "unresolved":
            reason = entry.get("lastError") or "unresolved mapping; use retry-failed to recheck"
            company_results[current] = (None, reason)
            _report_company_status(
                current,
                total_entities,
                entity,
                position=current,
                operation="YFinance candidate fetch",
                status="skipped_unresolved",
                reason=reason,
            )
            continue
        pending.append((current, entity))

    fetched_count = 0
    pending_count = len(pending)
    with logged_stage("YFinance candidate fetching"):
        for current, entity, fetched in _fetch_company_candidates_concurrently(
            pending,
            mapping_store=mapping_store,
            yfinance_client=yfinance_client,
            min_bars=config.min_bars,
        ):
            candidate_fetches[current] = (entity, fetched)
            fetched_count += 1
            has_retryable_error = _has_retryable_fetch_error(fetched)
            _report_company_status(
                fetched_count,
                pending_count,
                entity,
                position=current,
                operation="YFinance candidate fetch",
                status="retry_pending"
                if has_retryable_error
                else "fetch_failed"
                if isinstance(fetched, Exception)
                else "fetched",
            )

    with logged_stage("YFinance retry passes"):
        _retry_retryable_company_fetches(
            candidate_fetches,
            mapping_store=mapping_store,
            yfinance_client=yfinance_client,
            min_bars=config.min_bars,
            sleep=sleep,
            operation="YFinance collection",
        )

    completed = 0
    collection_jobs = [
        (current, entity, candidate_fetches[current][1])
        for current, entity in enumerate(entities, start=1)
        if current in candidate_fetches
    ]
    with logged_stage("Concurrent company collection"):
        with ThreadPoolExecutor(max_workers=_COMPANY_FETCH_WORKERS) as executor:
            collection_futures = {
                executor.submit(
                    _assemble_company_safely,
                    entity,
                    fetched,
                    mapping_store=mapping_store,
                    overrides=overrides,
                    screener=screener,
                    config=config,
                    now=run_at,
                ): (current, entity, fetched)
                for current, entity, fetched in collection_jobs
            }
            for future in as_completed(collection_futures):
                current, entity, fetched = collection_futures[future]
                stock, failure, company_warnings = future.result()
                warnings.extend(company_warnings)
                reason = failure or ("no usable yfinance history" if stock is None else None)
                status = "collected" if stock is not None else "skipped"
                if stock is not None and isinstance(fetched, _StockCandidateFetch):
                    remaining_retryable = [
                        f"{candidate.exchange} ({candidate.error_kind})"
                        for candidate in fetched.candidates
                        if candidate.error_kind in _RETRYABLE_FETCH_ERROR_KINDS
                    ]
                    if remaining_retryable:
                        status = "collected_with_retryable_error"
                        reason = "still retryable: " + ", ".join(remaining_retryable)
                company_results[current] = (stock, reason)
                completed += 1
                _report_company_status(
                    completed,
                    total_entities,
                    entity,
                    position=current,
                    operation="YFinance collection",
                    status=status,
                    reason=reason,
                )

    with logged_stage("Dataset assembly, validation, and write"):
        collected_stocks: list[CollectedStock] = []
        failed_targets: list[tuple[str, str]] = []
        for current, entity in enumerate(entities, start=1):
            stock, reason = company_results[current]
            if stock is not None:
                collected_stocks.append(stock)
            else:
                failure_reason = reason or "no usable yfinance history"
                data_quality.record_skipped_stock(entity, entity.company_code, failure_reason)
                failed_targets.append((entity.screener_company_id, failure_reason))

        _report_company_completion(
            "YFinance collection",
            total_entities,
            collected=len(collected_stocks),
            skipped=len(failed_targets),
        )
        mapping_stats = summarize_mapping(mapping_store)
        dataset = assemble_dataset(
            indices_config,
            collected_indices,
            collected_stocks,
            data_quality,
            run_at,
            mapping_stats=mapping_stats,
        )
        validate_dataset(dataset)
        write_dataset(config.output_dir, dataset, stale_cleanup=True)
    if config.effective_save_mapping:
        mapping_store.save(config.effective_mapping_file)
    return RunResult(
        dataset=dataset,
        mapping_store=mapping_store,
        output_dir=config.output_dir,
        universe_total=universe.total_results.total_companies,
        entity_count=len(entities),
        mapping_stats=mapping_stats,
        failed_targets=failed_targets,
        warnings=warnings,
        retry_mode=False,
    )


def _entity_for_retry(
    company_id: str,
    entry: dict[str, Any],
    existing_summary: AssembledDataset,
) -> ScreenerEntityRef:
    for stock in existing_summary.summary.get("stocks", []):
        if str(stock.get("screenerCompanyId")) == company_id:
            return ScreenerEntityRef(
                screener_company_id=company_id,
                company_code=str(stock.get("companyCode") or entry.get("companyCode") or company_id),
                company_name=str(stock.get("companyName") or entry.get("companyName") or ""),
                company_link=str(stock.get("screenerCompanyLink") or normalize_company_link(None, str(stock.get("companyCode") or company_id))),
            )
    code = str(entry.get("companyCode") or company_id)
    return ScreenerEntityRef(
        screener_company_id=company_id,
        company_code=code,
        company_name=str(entry.get("companyName") or code),
        company_link=normalize_company_link(None, code),
    )


def run_retry_pipeline(
    config: PipelineConfig,
    *,
    now: datetime | None = None,
    sleep: Any = time.sleep,
) -> RunResult:
    run_at = now if now is not None else _now_aware(config)
    if run_at.tzinfo is None:
        raise ValueError("now must be timezone-aware")
    output_dir = Path(config.output_dir)
    if not (output_dir / "summary.json").is_file():
        raise FileNotFoundError(
            f"--retry-failed requires an existing dataset at {output_dir}; run a full pipeline first"
        )
    mapping_store = load_mapping(config.effective_mapping_file)
    overrides = _load_override_set(config.overrides_file)
    existing = load_dataset(output_dir)
    validate_dataset(existing)
    as_of_week = date.fromisoformat(existing.summary["asOfWeek"])
    benchmark_id = existing.summary["benchmark"]["id"]
    benchmark_detail = existing.index_details.get(benchmark_id)
    if benchmark_detail is None:
        raise ValueError(f"Existing dataset is missing benchmark detail '{benchmark_id}'")
    benchmark_rows = benchmark_detail["weekly"]["rows"]
    benchmark_dates = [date.fromisoformat(row[0]) for row in benchmark_rows if date.fromisoformat(row[0]) <= as_of_week]
    benchmark_closes = [float(row[1]) for row in benchmark_rows if date.fromisoformat(row[0]) <= as_of_week]
    generated_at = format_generated_at(run_at)

    screener = ScreenerClient(create_screener_transport(config))
    yfinance_client = create_yfinance_client(config, sleep=sleep)
    warnings: list[str] = []
    targets = select_retry_targets(mapping_store)
    stock_targets = [
        (position, target)
        for position, target in enumerate(targets, start=1)
        if target.kind == "stock"
    ]
    total_targets = len(stock_targets)
    log_message(
        f"YFinance retry: starting {total_targets} companies "
        f"with {_COMPANY_FETCH_WORKERS} Yahoo fetch workers"
    )
    pending: list[tuple[int, ScreenerEntityRef]] = []
    for position, target in stock_targets:
        company_id = target.id
        entry = mapping_store.stocks[company_id]
        entity = _entity_for_retry(company_id, entry, existing)
        pending.append((position, entity))
    entities_by_position = {position: entity for position, entity in pending}
    candidate_fetches: dict[int, tuple[ScreenerEntityRef, _StockCandidateFetch | Exception]] = {}
    fetched_count = 0
    for current, entity, fetched in _fetch_company_candidates_concurrently(
        pending,
        mapping_store=mapping_store,
        yfinance_client=yfinance_client,
        min_bars=config.min_bars,
    ):
        candidate_fetches[current] = (entity, fetched)
        fetched_count += 1
        has_retryable_error = _has_retryable_fetch_error(fetched)
        _report_company_status(
            fetched_count,
            total_targets,
            entity,
            position=current,
            operation="YFinance retry fetch",
            status="retry_pending"
            if has_retryable_error
            else "fetch_failed"
            if isinstance(fetched, Exception)
            else "fetched",
        )

    _retry_retryable_company_fetches(
        candidate_fetches,
        mapping_store=mapping_store,
        yfinance_client=yfinance_client,
        min_bars=config.min_bars,
        sleep=sleep,
        operation="YFinance retry",
    )

    updates_by_position: dict[int, RetryStockUpdate] = {}
    failures_by_position: dict[int, tuple[str, str]] = {}
    completed = 0
    retry_jobs = [
        (current, entities_by_position[current], candidate_fetches[current][1])
        for current, _ in stock_targets
    ]
    with ThreadPoolExecutor(max_workers=_COMPANY_FETCH_WORKERS) as executor:
        retry_futures = {
            executor.submit(
                _build_retry_update,
                entity,
                fetched,
                mapping_store=mapping_store,
                overrides=overrides,
                screener=screener,
                config=config,
                now=run_at,
                benchmark_dates=benchmark_dates,
                benchmark_closes=benchmark_closes,
                as_of_week=as_of_week,
                generated_at=generated_at,
            ): (current, entity, fetched)
            for current, entity, fetched in retry_jobs
        }
        for future in as_completed(retry_futures):
            current, entity, fetched = retry_futures[future]
            update, reason, company_warnings = future.result()
            warnings.extend(company_warnings)
            company_id = entity.screener_company_id
            if update is not None:
                updates_by_position[current] = update
            status = "updated" if reason is None else "failed"
            log_reason = reason
            if reason is None and isinstance(fetched, _StockCandidateFetch):
                remaining_retryable = [
                    f"{candidate.exchange} ({candidate.error_kind})"
                    for candidate in fetched.candidates
                    if candidate.error_kind in _RETRYABLE_FETCH_ERROR_KINDS
                ]
                if remaining_retryable:
                    status = "updated_with_retryable_error"
                    log_reason = "still retryable: " + ", ".join(remaining_retryable)
            if reason is not None:
                failures_by_position[current] = (company_id, reason)
            completed += 1
            _report_company_status(
                completed,
                total_targets,
                entity,
                position=current,
                operation="YFinance retry",
                status=status,
                reason=log_reason,
            )

    updates = {
        update.screener_company_id: update
        for position, update in sorted(updates_by_position.items())
    }
    failed_targets = [
        failures_by_position[position]
        for position in sorted(failures_by_position)
    ]

    _report_company_completion(
        "YFinance retry",
        total_targets,
        collected=len(updates),
        skipped=len(failed_targets),
    )
    mapping_stats = summarize_mapping(mapping_store)
    merged = apply_retry_merge(existing, updates, mapping_stats, generated_at)
    validate_dataset(merged)
    write_retry_dataset(output_dir, merged, updated_stock_ids=list(updates.keys()))
    if config.effective_save_mapping:
        mapping_store.save(config.effective_mapping_file)
    return RunResult(
        dataset=merged,
        mapping_store=mapping_store,
        output_dir=output_dir,
        universe_total=0,
        entity_count=len(targets),
        mapping_stats=mapping_stats,
        failed_targets=failed_targets,
        updated_stock_ids=list(updates.keys()),
        warnings=warnings,
        retry_mode=True,
    )


def run(config: PipelineConfig, *, now: datetime | None = None, sleep: Any = time.sleep) -> RunResult:
    if config.retry_failed:
        return run_retry_pipeline(config, now=now, sleep=sleep)
    return run_pipeline(config, now=now, sleep=sleep)
