"""Run the LTB strategy using a precomputed shared yfinance-screener-data artifact."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .config import DEFAULT_INDICES_FILE, load_indices_config
from .dataset import AssembledDataset, assemble_dataset, write_dataset
from .models import (
    CollectedStock,
    CompanyAttributes,
    DailyBar,
    DataQuality,
    IndexData,
    IndexWeeklyPoint,
    QuarterlyResult,
    ScreenerEntityRef,
    WeeklyBar,
)
from .shared_input import SharedDatasetInput, load_shared_dataset
from .timeutils import format_generated_at, log_message
from .validation import validate_dataset


@dataclass
class StrategyRunResult:
    dataset: AssembledDataset
    output_dir: Path
    shared_input: SharedDatasetInput


def _parse_date(value: str):
    from datetime import date
    return date.fromisoformat(value)


def _as_float(value):
    return None if value is None else float(value)


def _build_index_data(index_records: dict[str, dict[str, Any]], indices_config):
    by_id = {}
    for index_id, record in index_records.items():
        definition = next((d for d in indices_config.indices if d.id == index_id), None)
        if definition is None:
            # skip unknown index
            continue
        weekly = record.get("weekly", {})
        rows = weekly.get("rows", [])
        cols = {name: idx for idx, name in enumerate(weekly.get("columns", []))}
        date_idx = cols.get("date", 0)
        price_idx = cols.get("price", 1)
        week_start_idx = cols.get("weekStartDate")
        points = []
        for row in rows:
            week_start = _parse_date(row[week_start_idx]) if week_start_idx is not None and row[week_start_idx] is not None else None
            points.append(IndexWeeklyPoint(
                date=_parse_date(row[date_idx]),
                price=float(row[price_idx]),
                week_start_date=week_start,
            ))
        if points:
            by_id[index_id] = IndexData(definition=definition, weekly_points=tuple(points))
    return list(by_id.values())


def _build_collected_stock(record: dict[str, Any]) -> CollectedStock:
    e = record["entity"]
    entity = ScreenerEntityRef(
        screener_company_id=str(e["screenerCompanyId"]),
        company_code=str(e.get("companyCode") or ""),
        company_name=str(e.get("companyName") or ""),
        company_link=str(e.get("screenerCompanyLink") or ""),
    )
    attrs = None
    if e.get("marketCap") is not None or e.get("peRatio") is not None or e.get("description"):
        attrs = CompanyAttributes(
            company_code=entity.company_code,
            company_name=entity.company_name,
            market_cap=_as_float(e.get("marketCap")),
            pe_ratio=_as_float(e.get("peRatio")),
            description=e.get("description") or "",
        )

    daily_cols = record["daily"]["columns"]
    d_idx = {name: i for i, name in enumerate(daily_cols)}
    daily_bars = []
    for row in record["daily"]["rows"]:
        daily_bars.append(DailyBar(
            date=_parse_date(row[d_idx["date"]]),
            open=float(row[d_idx["open"]]),
            high=float(row[d_idx["high"]]),
            low=float(row[d_idx["low"]]),
            close=float(row[d_idx["close"]]),
            volume=float(row[d_idx["volume"]]) if row[d_idx.get("volume", 5)] is not None else 0.0,
        ))

    weekly_cols = record["weekly"]["columns"]
    w_idx = {name: i for i, name in enumerate(weekly_cols)}
    weekly_bars = []
    week_start_idx = w_idx.get("weekStartDate")
    for row in record["weekly"]["rows"]:
        week_start = _parse_date(row[week_start_idx]) if week_start_idx is not None and row[week_start_idx] is not None else None
        weekly_bars.append(WeeklyBar(
            date=_parse_date(row[w_idx["date"]]),
            open=float(row[w_idx["open"]]),
            high=float(row[w_idx["high"]]),
            low=float(row[w_idx["low"]]),
            close=float(row[w_idx["close"]]),
            volume=float(row[w_idx["volume"]]) if row[w_idx.get("volume", 5)] is not None else 0.0,
            week_start_date=week_start,
        ))

    quarterly_rows = []
    q = record.get("quarterly", {})
    q_cols = q.get("columns", [])
    q_idx = {name: i for i, name in enumerate(q_cols)}
    for row in q.get("rows", []):
        quarterly_rows.append(QuarterlyResult(
            date=_parse_date(row[q_idx["date"]]),
            sales=_as_float(row[q_idx.get("sales")]) if "sales" in q_idx else None,
            gpm=_as_float(row[q_idx.get("gpm")]) if "gpm" in q_idx else None,
            opm=_as_float(row[q_idx.get("opm")]) if "opm" in q_idx else None,
            npm=_as_float(row[q_idx.get("npm")]) if "npm" in q_idx else None,
            gross_profit=_as_float(row[q_idx.get("grossProfit")]) if "grossProfit" in q_idx else None,
            operating_profit=_as_float(row[q_idx.get("operatingProfit")]) if "operatingProfit" in q_idx else None,
            net_profit=_as_float(row[q_idx.get("netProfit")]) if "netProfit" in q_idx else None,
        ))

    prov = record.get("provenance", {})
    return CollectedStock(
        entity=entity,
        attributes=attrs,
        weekly_bars=tuple(weekly_bars),
        quarterly_results=tuple(quarterly_rows),
        selected_symbol=record.get("selectedSymbol"),
        selected_exchange=record.get("selectedExchange"),
        applied_overrides=tuple(prov.get("appliedOverrides", [])),
        applied_split_adjustments=tuple(prov.get("appliedSplitAdjustments", [])),
        daily_bars=tuple(daily_bars),
        data_quality_warnings=tuple(record.get("dataQualityWarnings", [])),
    )


def run_strategy_from_shared_data(
    shared_data_dir: str | Path,
    output_dir: str | Path,
    *,
    indices_file: str | Path = DEFAULT_INDICES_FILE,
    fixed_now: datetime | None = None,
) -> StrategyRunResult:
    shared = load_shared_dataset(shared_data_dir)
    indices_config = load_indices_config(indices_file)
    collected_indices = _build_index_data(shared.index_records, indices_config)
    if not collected_indices:
        raise ValueError("Shared dataset did not contain usable index records matching indices config")

    collected_stocks = []
    data_quality = DataQuality()
    for cid, record in shared.stock_records.items():
        try:
            collected_stocks.append(_build_collected_stock(record))
        except Exception as exc:
            e = record.get("entity", {})
            ref = ScreenerEntityRef(screener_company_id=str(e.get("screenerCompanyId", cid)), company_code=str(e.get("companyCode", cid)), company_name=str(e.get("companyName", "")), company_link=str(e.get("screenerCompanyLink", "")))
            data_quality.record_skipped_stock(ref, ref.company_code, f"invalid shared stock record: {exc}")

    # carry over shared skipped stocks
    for item in shared.quality.get("skippedStocks", []):
        try:
            ref = ScreenerEntityRef(screener_company_id=str(item.get("screenerCompanyId")), company_code=str(item.get("companyCode") or item.get("screenerCompanyId")), company_name=str(item.get("companyCode") or ""), company_link="")
            data_quality.record_skipped_stock(ref, ref.company_code, str(item.get("reason") or "skipped in shared dataset"))
        except Exception:
            pass

    now = fixed_now or datetime.fromisoformat(shared.manifest["generatedAt"].replace("Z", "+00:00"))
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    mapping_stats = shared.quality.get("mapping")

    dataset = assemble_dataset(indices_config, collected_indices, collected_stocks, data_quality, now, mapping_stats=mapping_stats)
    validate_dataset(dataset)
    out = Path(output_dir)
    write_dataset(out, dataset, stale_cleanup=True)
    log_message(f"Strategy complete from shared data: asOfWeek={dataset.summary['asOfWeek']}, stocks={dataset.summary['totalStocks']}, outputDir={out}")
    return StrategyRunResult(dataset=dataset, output_dir=out, shared_input=shared)
