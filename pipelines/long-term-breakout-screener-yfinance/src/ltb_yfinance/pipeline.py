"""End-to-end yfinance pipeline orchestration and retry-failed merge."""

from __future__ import annotations

import functools
import time
from dataclasses import dataclass, field
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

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
    FAILED_MAPPING_STATUSES,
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
    ScreenerTransport,
)
from .timeutils import format_generated_at
from .validation import validate_dataset
from .yfinance_client import (
    FixtureYFinanceProvider,
    LiveYFinanceProvider,
    YFinanceClient,
    aggregate_weekly_bars,
)

_COMPANY_PROGRESS_LOG_INTERVAL = 25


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


def _report_company_progress(
    current: int,
    total: int,
    entity: ScreenerEntityRef,
    *,
    operation: str,
) -> None:
    completed = current - 1
    if (
        completed != 0
        and completed % _COMPANY_PROGRESS_LOG_INTERVAL != 0
        and current != total
    ):
        return
    percentage = completed / total * 100 if total else 100.0
    print(
        f"{operation} progress: {completed}/{total} companies completed "
        f"({percentage:.1f}%); processing {current}/{total}: "
        f"{entity.company_name} [companyId={entity.screener_company_id}]",
        flush=True,
    )


def _report_company_completion(
    operation: str,
    total: int,
    *,
    collected: int,
    skipped: int,
) -> None:
    print(
        f"{operation} progress: completed {total}/{total} companies; "
        f"collected={collected}, skipped={skipped}",
        flush=True,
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
        delay = 0.15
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
) -> tuple[Any, list[Any]]:
    attributes = None
    quarterly: list[Any] = []
    try:
        attributes = screener.fetch_company_attributes(entity)
    except Exception as exc:
        if warnings is not None:
            warnings.append(f"Failed to fetch company attributes for {entity.screener_company_id}: {exc}")
    try:
        quarterly = screener.fetch_quarterly_results(entity)
    except Exception as exc:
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
    company_id = entity.screener_company_id
    entry = mapping_store.stocks[company_id]
    symbols: dict[str, str] = entry["yfinanceSymbols"]
    candidate_results: list[Any] = []
    bars_by_exchange: dict[str, list[Any]] = {}
    for exchange, symbol in symbols.items():
        candidate, bars = yfinance_client.fetch_exchange_candidate(
            exchange,
            symbol,
            min_bars=config.min_bars,
        )
        candidate_results.append(candidate)
        bars_by_exchange[exchange] = bars
    outcome = apply_stock_fetch_result(
        mapping_store,
        company_id,
        candidate_results,
        checked_at=now,
        min_bars=config.min_bars,
    )
    if outcome.selected is None:
        return None, entry.get("lastError") or "no usable yfinance history"

    selected_exchange = outcome.selected.exchange
    selected_bars = bars_by_exchange.get(selected_exchange, [])
    if not selected_bars:
        return None, f"selected exchange {selected_exchange} returned no usable bars"
    overridden_bars, override_audit = apply_overrides_to_daily_bars(
        selected_bars,
        overrides,
        screener_company_id=company_id,
        company_code=entity.company_code,
    )
    weekly_bars = aggregate_weekly_bars(overridden_bars)
    if not weekly_bars:
        return None, "daily history produced no weekly bars"
    attributes, quarterly = _fetch_fundamentals(screener, entity, warnings)
    return (
        CollectedStock(
            entity=entity,
            attributes=attributes,
            weekly_bars=tuple(weekly_bars),
            quarterly_results=tuple(quarterly),
            selected_symbol=outcome.selected.symbol,
            selected_exchange=selected_exchange,
            applied_overrides=override_audit,
            daily_bars=tuple(overridden_bars),
        ),
        None,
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

    collected_indices = collect_indices(screener, indices_config, warnings=warnings)
    universe = screener.fetch_universe(config.query_link, config.max_pages)
    entities = sorted(universe.entities, key=functools.cmp_to_key(_compare_entities))
    if not entities:
        raise RuntimeError(
            f"Screener universe query failed or returned zero companies: {config.query_link}"
        )
    if config.max_entities is not None:
        entities = entities[: config.max_entities]
    data_quality = DataQuality()
    collected_stocks: list[CollectedStock] = []
    failed_targets: list[tuple[str, str]] = []

    total_entities = len(entities)
    for current, entity in enumerate(entities, start=1):
        _report_company_progress(
            current,
            total_entities,
            entity,
            operation="YFinance collection",
        )
        _ensure_candidate_mapping(mapping_store, entity)
        entry = mapping_store.stocks[entity.screener_company_id]
        if entry.get("status") in FAILED_MAPPING_STATUSES:
            reason = f"mapping status is {entry.get('status')}; use --retry-failed after correcting mapping/data"
            data_quality.record_skipped_stock(entity, entity.company_code, reason)
            failed_targets.append((entity.screener_company_id, reason))
            continue
        try:
            stock, failure = collect_stock_for_entity(
                entity,
                mapping_store=mapping_store,
                overrides=overrides,
                yfinance_client=yfinance_client,
                screener=screener,
                config=config,
                now=run_at,
                warnings=warnings,
            )
        except Exception as exc:
            stock, failure = None, f"stock collection failed: {exc}"
        if stock is None:
            reason = failure or "no usable yfinance history"
            data_quality.record_skipped_stock(entity, entity.company_code, reason)
            failed_targets.append((entity.screener_company_id, reason))
            continue
        collected_stocks.append(stock)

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
    updates: dict[str, RetryStockUpdate] = {}
    failed_targets: list[tuple[str, str]] = []

    total_targets = len(targets)
    for current, target in enumerate(targets, start=1):
        if target.kind != "stock":
            continue
        company_id = target.id
        entry = mapping_store.stocks[company_id]
        entity = _entity_for_retry(company_id, entry, existing)
        _report_company_progress(
            current,
            total_targets,
            entity,
            operation="YFinance retry",
        )
        try:
            stock, failure = collect_stock_for_entity(
                entity,
                mapping_store=mapping_store,
                overrides=overrides,
                yfinance_client=yfinance_client,
                screener=screener,
                config=config,
                now=run_at,
                warnings=warnings,
            )
            if stock is None:
                failed_targets.append((company_id, failure or "no usable yfinance history"))
                continue
            summary_row, detail, flat_breakouts = build_stock_outputs(
                stock,
                benchmark_dates,
                benchmark_closes,
                as_of_week,
                generated_at,
            )
            daily_detail = build_stock_daily_output(stock, as_of_week, generated_at)
        except NoWeeklyDataError as exc:
            failed_targets.append((company_id, str(exc)))
            continue
        except Exception as exc:
            failed_targets.append((company_id, f"retry failed: {exc}"))
            continue
        updates[company_id] = RetryStockUpdate(
            screener_company_id=company_id,
            summary=summary_row,
            detail=detail,
            flat_breakouts=tuple(flat_breakouts),
            daily_detail=daily_detail,
        )

    _report_company_completion(
        "YFinance retry",
        total_targets,
        collected=len(updates),
        skipped=total_targets - len(updates),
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
