"""End-to-end shared YFinance screener data pipeline orchestration."""

from __future__ import annotations

import functools
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .config import PipelineConfig, load_indices_config
from .dataset import (
    SharedDataset,
    RetryStockUpdate,
    NoUsableSeriesError,
    apply_retry_merge,
    assemble_dataset,
    build_stock_record,
    load_dataset,
    write_dataset,
    write_retry_dataset,
)
from .mapping_store import (
    MappingStore,
    apply_stock_fetch_result,
    load_mapping,
    select_retry_targets,
    summarize_mapping,
)
from .models import CollectedStock, DataQuality, ScreenerEntityRef, normalize_company_link
from .overrides import EMPTY_OVERRIDES, OverrideSet, apply_overrides_to_daily_bars, load_overrides
from .screener_client import (
    FixtureScreenerTransport,
    LiveScreenerTransport,
    ScreenerClient,
    ScreenerParseError,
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


@dataclass
class RunResult:
    dataset: SharedDataset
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


def _has_retryable_fetch_error(fetched: _StockCandidateFetch | Exception) -> bool:
    return isinstance(fetched, _StockCandidateFetch) and any(
        candidate.error_kind in _RETRYABLE_FETCH_ERROR_KINDS for candidate in fetched.candidates
    )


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


def create_screener_transport(config: PipelineConfig):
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
        by_id = (int(left.screener_company_id) > int(right.screener_company_id)) - (int(left.screener_company_id) < int(right.screener_company_id))
    except ValueError:
        by_id = (left.screener_company_id > right.screener_company_id) - (left.screener_company_id < right.screener_company_id)
    if by_id != 0:
        return by_id
    return (left.company_code > right.company_code) - (left.company_code < right.company_code)


def collect_indices(screener: ScreenerClient, indices_config: Any, *, warnings: list[str] | None = None) -> list[Any]:
    benchmark = screener.fetch_index_data(indices_config.benchmark)
    results = [benchmark]
    for definition in indices_config.indices:
        if definition.id == indices_config.benchmark.id:
            continue
        try:
            results.append(screener.fetch_index_data(definition))
        except Exception as exc:
            if warnings is not None:
                warnings.append(f"Skipping index '{definition.id}' ({definition.name}): {exc}")
    return results


def _fetch_fundamentals(screener: ScreenerClient, entity: ScreenerEntityRef, warnings: list[str] | None = None, data_quality_warnings: list[str] | None = None):
    attributes = None
    quarterly: list[Any] = []
    try:
        attributes = screener.fetch_company_attributes(entity)
    except Exception as exc:
        if warnings is not None:
            warnings.append(f"Failed to fetch company attributes for {entity.screener_company_id}: {exc}")
        if data_quality_warnings is not None:
            data_quality_warnings.append(f"Failed to fetch Screener market cap for company {entity.screener_company_id}: {exc}")
    else:
        if attributes is None or attributes.market_cap is None:
            msg = f"Screener did not provide a market cap for company {entity.screener_company_id}."
            if warnings is not None:
                warnings.append(msg)
            if data_quality_warnings is not None:
                data_quality_warnings.append(msg)
    try:
        quarterly = screener.fetch_quarterly_results(entity)
    except Exception as exc:
        if warnings is not None:
            warnings.append(f"Failed to fetch quarterly fundamentals for {entity.screener_company_id}: {exc}")
    return attributes, quarterly


def _fetch_stock_candidates(entity: ScreenerEntityRef, *, mapping_store: MappingStore, yfinance_client: YFinanceClient, min_bars: int) -> _StockCandidateFetch:
    company_id = entity.screener_company_id
    entry = mapping_store.stocks[company_id]
    symbols: dict[str, str] = entry["yfinanceSymbols"]
    candidate_results: list[Any] = []
    bars_by_exchange: dict[str, list[Any]] = {}
    for exchange, symbol in symbols.items():
        candidate, bars = yfinance_client.fetch_exchange_candidate(exchange, symbol, min_bars=min_bars)
        candidate_results.append(candidate)
        bars_by_exchange[exchange] = bars
    return _StockCandidateFetch(candidate_results, bars_by_exchange)


def _assemble_stock_from_candidates(entity: ScreenerEntityRef, fetched: _StockCandidateFetch, *, mapping_store: MappingStore, overrides: OverrideSet, screener: ScreenerClient, config: PipelineConfig, now: datetime, warnings: list[str] | None = None):
    company_id = entity.screener_company_id
    entry = mapping_store.stocks[company_id]
    with _MAPPING_UPDATE_LOCK:
        outcome = apply_stock_fetch_result(mapping_store, company_id, fetched.candidates, checked_at=now, min_bars=config.min_bars)
    if outcome.selected is None:
        return None, entry.get("lastError") or "no usable yfinance history"
    selected_exchange = outcome.selected.exchange
    selected_candidate = next(c for c in fetched.candidates if c.exchange == selected_exchange)
    selected_bars = fetched.bars_by_exchange.get(selected_exchange, [])
    if not selected_bars:
        return None, f"selected exchange {selected_exchange} returned no usable bars"
    data_quality_warnings = list(selected_candidate.data_quality_warnings)
    for candidate in fetched.candidates:
        if candidate.exchange != selected_exchange:
            data_quality_warnings.extend(f"{candidate.exchange}: {w}" for w in candidate.data_quality_warnings)
            if candidate.error_kind in {"too_short", "stale", "invalid_data"}:
                data_quality_warnings.append(f"{candidate.exchange} history quality issue: {candidate.error or candidate.error_kind}.")
        if candidate.exchange != selected_exchange and candidate.error_kind in _RETRYABLE_FETCH_ERROR_KINDS:
            data_quality_warnings.append(f"{candidate.exchange} history remains unavailable after retries ({candidate.error_kind}).")
    company_overrides = overrides.for_company(company_id, entity.company_code)
    split_adjustment = apply_yahoo_split_adjustments(selected_bars, selected_candidate.split_events, symbol=outcome.selected.symbol, overridden_ex_dates=[item.ex_date for item in company_overrides])
    data_quality_warnings.extend(split_adjustment.warnings)
    adjusted_bars = split_adjustment.bars
    applied_split_adjustments = list(split_adjustment.audit)
    as_of_week = completed_week_cutoff(now)
    if needs_screener_weekly_corroboration(adjusted_bars, selected_candidate.split_events, split_adjustment.audit, as_of_week=as_of_week):
        audited_event_dates = {item.get("eventDate") for item in split_adjustment.audit}
        unresolved_split_events = tuple((event_date, ratio) for event_date, ratio in selected_candidate.split_events if event_date.isoformat() not in audited_event_dates)
        try:
            screener_weekly_prices = screener.fetch_weekly_stock_prices(entity)
        except Exception as exc:
            data_quality_warnings.append(f"Potential price-scale issue could not be corroborated against Screener weekly closes ({type(exc).__name__}: {exc}); no inferred adjustment was applied.")
        else:
            corroboration = apply_screener_weekly_corroboration(adjusted_bars, screener_weekly_prices, split_events=unresolved_split_events, symbol=outcome.selected.symbol, as_of_week=as_of_week, overridden_ex_dates=[item.ex_date for item in company_overrides])
            adjusted_bars = corroboration.bars
            applied_split_adjustments.extend(corroboration.audit)
            data_quality_warnings.extend(corroboration.warnings)
    overridden_bars, override_audit = apply_overrides_to_daily_bars(adjusted_bars, overrides, screener_company_id=company_id, company_code=entity.company_code)
    weekly_bars = aggregate_weekly_bars(overridden_bars)
    if not weekly_bars:
        return None, "daily history produced no weekly bars"
    attributes, quarterly = _fetch_fundamentals(screener, entity, warnings, data_quality_warnings)
    return (CollectedStock(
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
    ), None)

def _ensure_candidate_mapping(mapping_store: MappingStore, entity: ScreenerEntityRef) -> None:
    company_id = entity.screener_company_id
    if company_id in mapping_store.stocks:
        return
    code = entity.company_code.strip()
    mapping_store.stocks[company_id] = {
        "companyCode": code,
        "companyName": entity.company_name or code,
        "yfinanceSymbols": {"NSE": f"{code}.NS", "BSE": f"{code}.BO"},
        "status": "candidate",
        "lastRunStatus": "not_run",
        "lastError": None,
        "failureCount": 0,
    }
    mapping_store.validate()


def _assemble_company_safely(entity: ScreenerEntityRef, fetched: _StockCandidateFetch | Exception, *, mapping_store: MappingStore, overrides: OverrideSet, screener: ScreenerClient, config: PipelineConfig, now: datetime):
    local_warnings: list[str] = []
    try:
        if isinstance(fetched, Exception):
            raise fetched
        stock, failure = _assemble_stock_from_candidates(entity, fetched, mapping_store=mapping_store, overrides=overrides, screener=screener, config=config, now=now, warnings=local_warnings)
        return stock, failure, local_warnings
    except Exception as exc:
        return None, f"stock collection failed: {exc}", local_warnings


def _fetch_company_candidates_concurrently(companies, *, mapping_store, yfinance_client, min_bars):
    with ThreadPoolExecutor(max_workers=_COMPANY_FETCH_WORKERS) as executor:
        futures = {executor.submit(_fetch_stock_candidates, entity, mapping_store=mapping_store, yfinance_client=yfinance_client, min_bars=min_bars): (position, entity) for position, entity in companies}
        for future in as_completed(futures):
            position, entity = futures[future]
            try:
                fetched = future.result()
            except Exception as exc:
                fetched = exc
            yield position, entity, fetched


def run_pipeline(config: PipelineConfig, *, now: datetime | None = None, sleep: Any = time.sleep) -> RunResult:
    run_at = now if now is not None else _now_aware(config)
    if run_at.tzinfo is None:
        raise ValueError("now must be timezone-aware")
    mapping_store = load_mapping(config.effective_mapping_file)
    overrides = load_overrides(config.overrides_file) if config.overrides_file else EMPTY_OVERRIDES
    indices_config = load_indices_config(config.indices_file)
    screener = ScreenerClient(create_screener_transport(config))
    yfinance_client = create_yfinance_client(config, sleep=sleep)
    warnings: list[str] = []
    if config.max_pages < 1:
        raise ValueError("max_pages must be positive")

    with logged_stage("Screener index collection"):
        collected_indices = collect_indices(screener, indices_config, warnings=warnings)
    with logged_stage("Screener company-universe fetch"):
        universe = screener.fetch_universe(config.query_link, config.max_pages)
    entities = sorted(universe.entities, key=functools.cmp_to_key(_compare_entities))
    if not entities:
        raise RuntimeError(f"Screener universe query failed or returned zero companies: {config.query_link}")
    if config.max_entities is not None:
        entities = entities[: config.max_entities]
    data_quality = DataQuality()
    log_message(f"YFinance collection: starting {len(entities)} companies")

    pending: list[tuple[int, ScreenerEntityRef]] = []
    company_results: dict[int, tuple[CollectedStock | None, str | None]] = {}
    for current, entity in enumerate(entities, start=1):
        _ensure_candidate_mapping(mapping_store, entity)
        entry = mapping_store.stocks[entity.screener_company_id]
        if entry.get("status") == "unresolved":
            reason = entry.get("lastError") or "unresolved mapping; use retry-failed to recheck"
            company_results[current] = (None, reason)
            continue
        pending.append((current, entity))

    candidate_fetches: dict[int, tuple[ScreenerEntityRef, _StockCandidateFetch | Exception]] = {}
    fetched_count = 0
    for current, entity, fetched in _fetch_company_candidates_concurrently(pending, mapping_store=mapping_store, yfinance_client=yfinance_client, min_bars=config.min_bars):
        candidate_fetches[current] = (entity, fetched)
        fetched_count += 1
        if isinstance(fetched, Exception):
            _report_company_status(fetched_count, len(pending), entity, position=current, operation="YFinance fetch", status="failed", reason=str(fetched))
        else:
            ok = [c for c in fetched.candidates if not c.has_error and c.bars > 0]
            status = "fetched" if ok else "no_candidate"
            reason = f"candidates={len(fetched.candidates)} usable={len(ok)}"
            _report_company_status(fetched_count, len(pending), entity, position=current, operation="YFinance fetch", status=status, reason=reason)

    with ThreadPoolExecutor(max_workers=_COMPANY_FETCH_WORKERS) as executor:
        collection_futures = {
            executor.submit(_assemble_company_safely, entity, fetched, mapping_store=mapping_store, overrides=overrides, screener=screener, config=config, now=run_at): (current, entity)
            for current, (entity, fetched) in candidate_fetches.items()
        }
        for future in as_completed(collection_futures):
            current, entity = collection_futures[future]
            stock, failure, company_warnings = future.result()
            warnings.extend(company_warnings)
            company_results[current] = (stock, failure or ("no usable yfinance history" if stock is None else None))

    collected_stocks: list[CollectedStock] = []
    failed_targets: list[tuple[str, str]] = []
    collected_count = 0
    skipped_count = 0
    for current, entity in enumerate(entities, start=1):
        stock, reason = company_results.get(current, (None, "not processed"))
        if stock is not None:
            collected_stocks.append(stock)
            collected_count += 1
            _report_company_status(collected_count + skipped_count, len(entities), entity, position=current, operation="YFinance collection", status="collected", reason=f"symbol={stock.selected_symbol}")
        else:
            failure_reason = reason or "no usable yfinance history"
            data_quality.record_skipped_stock(entity, entity.company_code, failure_reason)
            failed_targets.append((entity.screener_company_id, failure_reason))
            skipped_count += 1
            _report_company_status(collected_count + skipped_count, len(entities), entity, position=current, operation="YFinance collection", status="skipped", reason=failure_reason)
    _report_company_completion("YFinance collection", len(entities), collected=collected_count, skipped=skipped_count)

    mapping_stats = summarize_mapping(mapping_store)
    dataset = assemble_dataset(indices_config, collected_indices, collected_stocks, data_quality, run_at, mapping_store=mapping_store, mapping_stats=mapping_stats)
    validate_dataset(dataset)
    write_dataset(config.output_dir, dataset, stale_cleanup=True)
    if config.effective_save_mapping:
        mapping_store.save(config.effective_mapping_file)
    return RunResult(dataset=dataset, mapping_store=mapping_store, output_dir=config.output_dir, universe_total=universe.total_results.total_companies, entity_count=len(entities), mapping_stats=mapping_stats, failed_targets=failed_targets, warnings=warnings, retry_mode=False)


def _entity_for_retry(company_id: str, entry: dict[str, Any], existing: SharedDataset) -> ScreenerEntityRef:
    for e in existing.universe.get("entities", []):
        if str(e.get("screenerCompanyId")) == company_id:
            return ScreenerEntityRef(screener_company_id=company_id, company_code=str(e.get("companyCode") or entry.get("companyCode") or company_id), company_name=str(e.get("companyName") or entry.get("companyName") or ""), company_link=str(e.get("screenerCompanyLink") or normalize_company_link(None, str(e.get("companyCode") or company_id))))
    code = str(entry.get("companyCode") or company_id)
    return ScreenerEntityRef(screener_company_id=company_id, company_code=code, company_name=str(entry.get("companyName") or code), company_link=normalize_company_link(None, code))


def run_retry_pipeline(config: PipelineConfig, *, now: datetime | None = None, sleep: Any = time.sleep) -> RunResult:
    run_at = now if now is not None else _now_aware(config)
    if run_at.tzinfo is None:
        raise ValueError("now must be timezone-aware")
    output_dir = Path(config.output_dir)
    if not (output_dir / "manifest.json").is_file():
        raise FileNotFoundError(f"--retry-failed requires an existing dataset at {output_dir}; run a full pipeline first")
    mapping_store = load_mapping(config.effective_mapping_file)
    overrides = load_overrides(config.overrides_file) if config.overrides_file else EMPTY_OVERRIDES
    existing = load_dataset(output_dir)
    validate_dataset(existing)
    from datetime import date as _date; as_of_week = _date.fromisoformat(existing.manifest["asOfWeek"])
    generated_at = format_generated_at(run_at)

    screener = ScreenerClient(create_screener_transport(config))
    yfinance_client = create_yfinance_client(config, sleep=sleep)
    warnings: list[str] = []
    targets = [t for t in select_retry_targets(mapping_store) if t.kind == "stock"]
    pending: list[tuple[int, ScreenerEntityRef]] = []
    for position, target in enumerate(targets, start=1):
        pending.append((position, _entity_for_retry(target.id, mapping_store.stocks[target.id], existing)))

    candidate_fetches: dict[int, tuple[ScreenerEntityRef, _StockCandidateFetch | Exception]] = {}
    log_message(f"YFinance retry: starting {len(pending)} companies")
    for current, entity, fetched in _fetch_company_candidates_concurrently(pending, mapping_store=mapping_store, yfinance_client=yfinance_client, min_bars=config.min_bars):
        candidate_fetches[current] = (entity, fetched)
        if isinstance(fetched, Exception):
            _report_company_status(current, len(pending), entity, position=current, operation="YFinance retry fetch", status="failed", reason=str(fetched))
        else:
            ok = [c for c in fetched.candidates if not c.has_error and c.bars > 0]
            _report_company_status(current, len(pending), entity, position=current, operation="YFinance retry fetch", status="fetched" if ok else "no_candidate", reason=f"candidates={len(fetched.candidates)} usable={len(ok)}")

    updates: dict[str, RetryStockUpdate] = {}
    failed_targets: list[tuple[str, str]] = []
    # Need benchmark for building records
    # For retry we rebuild using existing manifest benchmark dates if possible; easier to use stored weeklyDates as benchmark proxy
    from .indicators import compute_indicator_series  # noqa: F401
    benchmark_dates = [_date.fromisoformat(d) for d in existing.manifest.get("weeklyDates", [])]
    # Derive benchmark closes from existing index record if present
    benchmark_id = existing.manifest.get("benchmark", {}).get("id")
    benchmark_record = existing.index_records.get(benchmark_id) if benchmark_id else None
    benchmark_closes = [float(row[1]) for row in (benchmark_record or {}).get("weekly", {}).get("rows", [])] if benchmark_record else []
    if not benchmark_dates or not benchmark_closes or len(benchmark_dates) != len(benchmark_closes):
        # Fallback: no safe retry without benchmark series
        raise ValueError("Existing dataset is missing benchmark weekly series required for retry")

    for current, (entity, fetched) in candidate_fetches.items():
        stock, failure, local_warnings = _assemble_company_safely(entity, fetched, mapping_store=mapping_store, overrides=overrides, screener=screener, config=config, now=run_at)
        warnings.extend(local_warnings)
        cid = entity.screener_company_id
        if stock is None:
            reason = failure or "no usable yfinance history"
            failed_targets.append((cid, reason))
            _report_company_status(current, len(pending), entity, position=current, operation="YFinance retry", status="skipped", reason=reason)
            continue
        try:
            record = build_stock_record(stock, benchmark_dates, benchmark_closes, as_of_week, generated_at)
        except NoUsableSeriesError as exc:
            failed_targets.append((cid, str(exc)))
            _report_company_status(current, len(pending), entity, position=current, operation="YFinance retry", status="skipped", reason=str(exc))
            continue
        updates[cid] = RetryStockUpdate(
            screener_company_id=cid,
            stock_record=record,
            universe_entry={
                "screenerCompanyId": cid,
                "companyCode": stock.entity.company_code,
                "companyName": stock.entity.company_name,
                "screenerCompanyLink": stock.entity.company_link,
                "selectedExchange": stock.selected_exchange,
                "selectedSymbol": stock.selected_symbol,
                "included": True,
                "mappingStatus": mapping_store.stocks.get(cid, {}).get("status"),
            },
            had_missing_fundamentals=not stock.quarterly_results,
        )
        _report_company_status(current, len(pending), entity, position=current, operation="YFinance retry", status="collected", reason=f"symbol={stock.selected_symbol}")
    _report_company_completion("YFinance retry", len(pending), collected=len(updates), skipped=len(failed_targets))

    mapping_stats = summarize_mapping(mapping_store)
    merged = apply_retry_merge(existing, updates, mapping_stats, generated_at)
    validate_dataset(merged)
    write_retry_dataset(output_dir, merged, updated_stock_ids=list(updates.keys()))
    if config.effective_save_mapping:
        mapping_store.save(config.effective_mapping_file)
    return RunResult(dataset=merged, mapping_store=mapping_store, output_dir=output_dir, universe_total=0, entity_count=len(targets), mapping_stats=mapping_stats, failed_targets=failed_targets, updated_stock_ids=list(updates.keys()), warnings=warnings, retry_mode=True)


def run(config: PipelineConfig, *, now: datetime | None = None, sleep: Any = time.sleep) -> RunResult:
    if config.retry_failed:
        return run_retry_pipeline(config, now=now, sleep=sleep)
    return run_pipeline(config, now=now, sleep=sleep)

