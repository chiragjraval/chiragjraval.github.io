"""Shared screener dataset assembly, validation-friendly output, and atomic writes."""

from __future__ import annotations

import copy
import functools
import json
import math
import os
import tempfile
from dataclasses import dataclass, field, replace
from datetime import date, datetime
from pathlib import Path
from typing import Any, Mapping, Sequence

from .indicators import (
    HlcIndicatorRow,
    IndicatorIssue,
    IndicatorRow,
    IndicatorSeries,
    QuarterlyDurabilityRow,
    compute_durability,
    compute_hlc_indicators,
    compute_indicator_series,
    format_indicator_warnings,
    indicator_metadata,
)
from .models import CollectedStock, DataQuality, IndexData, IndicesConfig
from .timeutils import completed_week_cutoff, format_generated_at, week_stamp_friday
from .yfinance_client import ADJUSTMENT_MODE

SCHEMA_VERSION = 2
DATASET_NAME = "yfinance-screener-data"
GENERATED_BY = "yfinance-screener-data"
PRICE_SOURCE = "yfinance"
INDEX_PRICE_SOURCE = "screener"
FUNDAMENTALS_SOURCE = "screener"
STALE_DATA_WARNING_AFTER_DAYS = 7

STOCK_DAILY_COLUMNS = [
    "date", "open", "high", "low", "close", "volume",
    "ema50High", "ema50Low", "ema50", "supertrend", "supertrendDirection",
]
STOCK_WEEKLY_COLUMNS = [
    "date", "weekStartDate", "open", "high", "low", "close", "volume",
    "ema50High", "ema50Low", "ema50", "volumeEma50", "momentumScore",
    "supertrend", "supertrendDirection",
]
INDEX_WEEKLY_COLUMNS = ["date", "weekStartDate", "price", "ema50", "momentumScore"]
QUARTERLY_COLUMNS = [
    "date", "sales", "gpm", "opm", "npm",
    "grossProfit", "operatingProfit", "netProfit",
    "salesTtm", "grossProfitTtm", "operatingProfitTtm", "netProfitTtm",
    "salesDurability", "grossProfitDurability", "operatingProfitDurability", "netProfitDurability",
    "fundamentalsScore", "priorQuarterCount",
]


class NoUsableSeriesError(ValueError):
    pass


@dataclass
class SharedDataset:
    manifest: dict[str, Any]
    universe: dict[str, Any]
    quality: dict[str, Any]
    stock_records: dict[str, dict[str, Any]]
    index_records: dict[str, dict[str, Any]]


@dataclass(frozen=True)
class RetryStockUpdate:
    screener_company_id: str
    stock_record: dict[str, Any]
    universe_entry: dict[str, Any]
    had_missing_fundamentals: bool


def _json_ready(value: Any) -> Any:
    if isinstance(value, float):
        if not math.isfinite(value):
            raise ValueError("non-finite float cannot be serialized to JSON")
        return value
    return value


def _volume_cell(volume: float | None) -> int | float | None:
    if volume is None:
        return None
    if not math.isfinite(volume):
        return None
    rounded = round(volume)
    if volume == rounded:
        return int(rounded)
    return volume


def _describe_issue_value(value: Any) -> str:
    if value is None:
        return "null"
    if isinstance(value, float):
        if math.isnan(value):
            return "NaN"
        if math.isinf(value):
            return "Infinity" if value > 0 else "-Infinity"
    return repr(value)


def _normalize_positive_indicator(value: Any, *, field: str, index: int, date_value: date, issues: list[IndicatorIssue]) -> float | None:
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        issues.append(IndicatorIssue(field, index, f"calculated value is not numeric (received {_describe_issue_value(value)})", date_value))
        return None
    numeric = float(value)
    if not math.isfinite(numeric):
        issues.append(IndicatorIssue(field, index, f"calculated value is not finite (received {_describe_issue_value(numeric)})", date_value))
        return None
    if numeric <= 0:
        issues.append(IndicatorIssue(field, index, f"calculated value must be positive (received {_describe_issue_value(numeric)})", date_value))
        return None
    return numeric


def _normalize_finite_indicator(value: Any, *, field: str, index: int, date_value: date, issues: list[IndicatorIssue], non_negative: bool = False) -> float | None:
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        issues.append(IndicatorIssue(field, index, f"calculated value is not numeric (received {_describe_issue_value(value)})", date_value))
        return None
    numeric = float(value)
    if not math.isfinite(numeric):
        issues.append(IndicatorIssue(field, index, f"calculated value is not finite (received {_describe_issue_value(numeric)})", date_value))
        return None
    if non_negative and numeric < 0:
        issues.append(IndicatorIssue(field, index, f"calculated value must be non-negative (received {_describe_issue_value(numeric)})", date_value))
        return None
    return numeric


def _normalize_score_indicator(value: Any, *, field: str, index: int, date_value: date, issues: list[IndicatorIssue]) -> float | None:
    numeric = _normalize_finite_indicator(value, field=field, index=index, date_value=date_value, issues=issues)
    if numeric is not None and not 0.0 <= numeric <= 100.0:
        issues.append(IndicatorIssue(field, index, f"calculated value must be within 0..100 (received {_describe_issue_value(numeric)})", date_value))
        return None
    return numeric


def _normalize_supertrend_pair(raw_value: Any, raw_direction: Any, *, index: int, date_value: date, issues: list[IndicatorIssue]) -> tuple[float | None, str | None]:
    value = _normalize_positive_indicator(raw_value, field="supertrend", index=index, date_value=date_value, issues=issues)
    value_invalid = raw_value is not None and value is None
    if value is not None:
        if raw_direction in ("UP", "DOWN"):
            return value, raw_direction
        reason = "direction is missing for a non-null supertrend value" if raw_direction is None else f"expected UP or DOWN (received {_describe_issue_value(raw_direction)})"
        issues.append(IndicatorIssue("supertrendDirection", index, reason, date_value))
        return None, None
    if raw_direction is not None and not value_invalid:
        reason = f"expected UP or DOWN (received {_describe_issue_value(raw_direction)})" if raw_direction not in ("UP", "DOWN") else "direction is present while supertrend value is null"
        issues.append(IndicatorIssue("supertrendDirection", index, reason, date_value))
    return None, None


def _normalize_hlc_indicators(indicators: Sequence[Any], dates: Sequence[date], issues: list[IndicatorIssue]) -> list[HlcIndicatorRow]:
    if len(indicators) != len(dates):
        raise ValueError("daily OHLC bars and indicator rows are misaligned")
    normalized: list[HlcIndicatorRow] = []
    for index, (indicator, date_value) in enumerate(zip(indicators, dates)):
        ema50_high = _normalize_positive_indicator(getattr(indicator, "ema50_high", None), field="ema50High", index=index, date_value=date_value, issues=issues)
        ema50_low = _normalize_positive_indicator(getattr(indicator, "ema50_low", None), field="ema50Low", index=index, date_value=date_value, issues=issues)
        ema50 = _normalize_positive_indicator(getattr(indicator, "ema50", None), field="ema50", index=index, date_value=date_value, issues=issues)
        supertrend, direction = _normalize_supertrend_pair(getattr(indicator, "supertrend", None), getattr(indicator, "supertrend_direction", None), index=index, date_value=date_value, issues=issues)
        normalized.append(HlcIndicatorRow(ema50_high=ema50_high, ema50_low=ema50_low, ema50=ema50, supertrend=supertrend, supertrend_direction=direction))
    return normalized


def _normalize_weekly_series(series: IndicatorSeries, issues: list[IndicatorIssue]) -> IndicatorSeries:
    rows: list[IndicatorRow] = []
    for index, row in enumerate(series.rows):
        d = row.date
        ema50 = _normalize_positive_indicator(getattr(row, "ema50", None), field="ema50", index=index, date_value=d, issues=issues)
        ema50_high = _normalize_positive_indicator(getattr(row, "ema50_high", None), field="ema50High", index=index, date_value=d, issues=issues)
        ema50_low = _normalize_positive_indicator(getattr(row, "ema50_low", None), field="ema50Low", index=index, date_value=d, issues=issues)
        supertrend, direction = _normalize_supertrend_pair(getattr(row, "supertrend", None), getattr(row, "supertrend_direction", None), index=index, date_value=d, issues=issues)
        volume_ema50 = _normalize_finite_indicator(getattr(row, "volume_ema50", None), field="volumeEma50", index=index, date_value=d, issues=issues, non_negative=True)
        momentum_score = _normalize_score_indicator(getattr(row, "momentum_score", None), field="momentumScore", index=index, date_value=d, issues=issues)
        rows.append(replace(row, ema50=ema50, ema50_high=ema50_high, ema50_low=ema50_low, supertrend=supertrend, supertrend_direction=direction, volume_ema50=volume_ema50, momentum_score=momentum_score))
    return IndicatorSeries(tuple(rows))


def _daily_rows(bars: Sequence[Any], indicators: Sequence[HlcIndicatorRow] | None = None) -> list[list[Any]]:
    if indicators is not None and len(indicators) != len(bars):
        raise ValueError("daily OHLC bars and indicator rows are misaligned")
    rows: list[list[Any]] = []
    for index, bar in enumerate(bars):
        ind = indicators[index] if indicators is not None else None
        rows.append([
            bar.date.isoformat(), _json_ready(bar.open), _json_ready(bar.high), _json_ready(bar.low), _json_ready(bar.close), _volume_cell(bar.volume),
            _json_ready(ind.ema50_high) if ind else None, _json_ready(ind.ema50_low) if ind else None, _json_ready(ind.ema50) if ind else None,
            _json_ready(ind.supertrend) if ind else None, ind.supertrend_direction if ind else None,
        ])
    return rows


def _weekly_rows(series: IndicatorSeries, bars: Sequence[Any]) -> list[list[Any]]:
    if len(bars) != len(series):
        raise ValueError("weekly OHLC bars and indicator series are misaligned")
    rows: list[list[Any]] = []
    for indicator, bar in zip(series.rows, bars):
        week_start = getattr(bar, "week_start_date", None)
        rows.append([
            indicator.date.isoformat(),
            week_start.isoformat() if week_start is not None else indicator.date.isoformat(),
            _json_ready(bar.open), _json_ready(bar.high), _json_ready(bar.low), _json_ready(bar.close), _volume_cell(indicator.volume),
            _json_ready(indicator.ema50_high), _json_ready(indicator.ema50_low), _json_ready(indicator.ema50), _json_ready(indicator.volume_ema50), _json_ready(indicator.momentum_score),
            _json_ready(indicator.supertrend), indicator.supertrend_direction,
        ])
    return rows


def _index_weekly_rows(series: IndicatorSeries, points: Sequence[Any] | None = None) -> list[list[Any]]:
    rows: list[list[Any]] = []
    for i, indicator in enumerate(series.rows):
        point = points[i] if points is not None and i < len(points) else None
        week_start = getattr(point, "week_start_date", None) if point is not None else None
        rows.append([
            indicator.date.isoformat(),
            week_start.isoformat() if week_start is not None else indicator.date.isoformat(),
            _json_ready(indicator.price),
            _json_ready(indicator.ema50),
            _json_ready(indicator.momentum_score),
        ])
    return rows


def _quarterly_rows(rows: Sequence[QuarterlyDurabilityRow]) -> list[list[Any]]:
    return [[
        row.date.isoformat(), _json_ready(row.sales), _json_ready(row.gpm), _json_ready(row.opm), _json_ready(row.npm),
        _json_ready(row.gross_profit), _json_ready(row.operating_profit), _json_ready(row.net_profit),
        _json_ready(row.sales_ttm), _json_ready(row.gross_profit_ttm), _json_ready(row.operating_profit_ttm), _json_ready(row.net_profit_ttm),
        _json_ready(row.sales_durability), _json_ready(row.gross_profit_durability), _json_ready(row.operating_profit_durability), _json_ready(row.net_profit_durability),
        _json_ready(row.fundamentals_score), int(row.prior_quarter_count),
    ] for row in rows]


def _stock_data_quality_warnings(stock: CollectedStock, as_of_week: date) -> list[str]:
    warnings = list(stock.data_quality_warnings)
    eligible_dates = [bar.date for bar in stock.daily_bars if bar.date <= as_of_week]
    if eligible_dates:
        latest_date = max(eligible_dates)
        age_days = (as_of_week - latest_date).days
        if age_days > STALE_DATA_WARNING_AFTER_DAYS:
            warnings.append(
                f"Latest valid daily bar is {age_days} days old as of {as_of_week.isoformat()} (stale warning threshold: {STALE_DATA_WARNING_AFTER_DAYS} days)."
            )
    return warnings


def _sort_stock_ids(ids: Sequence[str]) -> list[str]:
    def key(v: str):
        try:
            return (0, int(v), v)
        except ValueError:
            return (1, 0, v)
    return sorted(ids, key=key)

def _prepare_weekly_series(stock: CollectedStock, benchmark_dates: Sequence[date], benchmark_closes: Sequence[float], as_of_week: date):
    benchmark_dates_by_week = {week_stamp_friday(d): d for d in benchmark_dates}
    aligned_bars = [replace(bar, date=benchmark_dates_by_week.get(bar.date, bar.date)) for bar in stock.weekly_bars]
    bars = [bar for bar in aligned_bars if bar.date <= as_of_week]
    if not bars:
        raise NoUsableSeriesError(f"no weekly prices on or before asOfWeek {as_of_week.isoformat()}")
    dates = [bar.date for bar in bars]
    issues: list[IndicatorIssue] = []
    try:
        raw = compute_indicator_series(dates, [bar.close for bar in bars], [bar.volume for bar in bars], benchmark_dates, benchmark_closes,
                                       highs=[bar.high for bar in bars], lows=[bar.low for bar in bars], is_benchmark=False, issue_sink=issues)
        series = _normalize_weekly_series(raw, issues)
        warnings = list(format_indicator_warnings(issues, timeframe="weekly"))
    except (ValueError, ArithmeticError) as exc:
        rows = [IndicatorRow(date=bar.date, price=float(bar.close), ema50=None, volume=bar.volume, volume_ema50=None, roc13=None, roc26=None, roc52=None,
                             benchmark_roc26=None, relative_return=None, absolute_score=None, relative_score=None, momentum_score=None,
                             ema50_high=None, ema50_low=None, supertrend=None, supertrend_direction=None, high=bar.high, low=bar.low) for bar in bars]
        series = IndicatorSeries(tuple(rows))
        warnings = [f"weekly derived indicators set to null: indicator calculation failed ({type(exc).__name__}: {exc})."]
    quarterly_rows = compute_durability(stock.quarterly_results)
    return bars, series, quarterly_rows, warnings


def _prepare_daily_series(stock: CollectedStock, as_of_week: date):
    daily_bars = [bar for bar in stock.daily_bars if bar.date <= as_of_week]
    if not daily_bars:
        raise NoUsableSeriesError(f"no daily prices on or before asOfWeek {as_of_week.isoformat()}")
    dates = [bar.date for bar in daily_bars]
    issues: list[IndicatorIssue] = []
    local: list[IndicatorIssue] = []
    try:
        raw = compute_hlc_indicators([bar.high for bar in daily_bars], [bar.low for bar in daily_bars], [bar.close for bar in daily_bars], issue_sink=local)
        for issue in local:
            issue_date = dates[issue.index] if 0 <= issue.index < len(dates) else None
            issues.append(replace(issue, date=issue_date))
        indicators = _normalize_hlc_indicators(raw, dates, issues)
        warnings = list(format_indicator_warnings(issues, timeframe="daily"))
    except (ValueError, ArithmeticError) as exc:
        indicators = [HlcIndicatorRow(ema50_high=None, ema50_low=None, ema50=None, supertrend=None, supertrend_direction=None) for _ in daily_bars]
        warnings = [f"daily derived indicators set to null: indicator calculation failed ({type(exc).__name__}: {exc})."]
    return daily_bars, indicators, warnings


def build_stock_record(stock: CollectedStock, benchmark_dates: Sequence[date], benchmark_closes: Sequence[float], as_of_week: date, generated_at: str) -> dict[str, Any]:
    bars, series, quarterly_rows, weekly_warnings = _prepare_weekly_series(stock, benchmark_dates, benchmark_closes, as_of_week)
    daily_bars, daily_indicators, daily_warnings = _prepare_daily_series(stock, as_of_week)
    warnings = _stock_data_quality_warnings(stock, as_of_week) + weekly_warnings + daily_warnings
    attrs = stock.attributes
    return {
        "schemaVersion": SCHEMA_VERSION,
        "generatedAt": generated_at,
        "asOfWeek": as_of_week.isoformat(),
        "entity": {
            "id": f"stock:{stock.entity.screener_company_id}",
            "type": "stock",
            "screenerCompanyId": stock.entity.screener_company_id,
            "companyCode": stock.entity.company_code,
            "companyName": stock.entity.company_name,
            "screenerCompanyLink": stock.entity.company_link,
            "marketCap": _json_ready(attrs.market_cap) if attrs else None,
            "peRatio": _json_ready(attrs.pe_ratio) if attrs else None,
            "description": attrs.description if attrs else None,
        },
        "selectedSymbol": stock.selected_symbol,
        "selectedExchange": stock.selected_exchange,
        "daily": {"columns": list(STOCK_DAILY_COLUMNS), "rows": _daily_rows(daily_bars, daily_indicators)},
        "weekly": {"columns": list(STOCK_WEEKLY_COLUMNS), "rows": _weekly_rows(series, bars)},
        "quarterly": {"columns": list(QUARTERLY_COLUMNS), "rows": _quarterly_rows(quarterly_rows)},
        "provenance": {
            "priceSource": PRICE_SOURCE,
            "adjustmentMode": ADJUSTMENT_MODE,
            "appliedOverrides": [dict(item) for item in stock.applied_overrides],
            "appliedSplitAdjustments": [dict(item) for item in stock.applied_split_adjustments],
        },
        "dataQualityWarnings": warnings,
        "indicatorMetadata": indicator_metadata(),
    }


def build_index_record(definition: Any, index_data: IndexData, benchmark_dates: Sequence[date], benchmark_closes: Sequence[float], as_of_week: date, generated_at: str, *, is_benchmark: bool) -> dict[str, Any] | None:
    points = [point for point in index_data.weekly_points if point.date <= as_of_week]
    if not points:
        return None
    dates = [point.date for point in points]
    closes = [point.price for point in points]
    series = compute_indicator_series(dates, closes, None, benchmark_dates, benchmark_closes, is_benchmark=is_benchmark)
    return {
        "schemaVersion": SCHEMA_VERSION,
        "generatedAt": generated_at,
        "asOfWeek": as_of_week.isoformat(),
        "entity": {
            "id": f"index:{definition.id}",
            "type": "index",
            "indexId": definition.id,
            "name": definition.name,
            "screenerCompanyId": definition.screener_company_id,
            "screenerCompanyLink": definition.referer_url,
        },
        "weekly": {"columns": list(INDEX_WEEKLY_COLUMNS), "rows": _index_weekly_rows(series, points)},
        "provenance": {"priceSource": INDEX_PRICE_SOURCE},
        "dataQualityWarnings": [],
        "indicatorMetadata": indicator_metadata(),
    }


def assemble_dataset(indices_config: IndicesConfig, collected_indices: Sequence[IndexData], collected_stocks: Sequence[CollectedStock], data_quality: DataQuality, now: datetime, *, mapping_store: Any = None, mapping_stats: dict[str, Any] | None = None) -> SharedDataset:
    if now.tzinfo is None:
        raise ValueError("now must be timezone-aware")
    benchmark_definition = indices_config.benchmark
    indices_by_id = {item.definition.id: item for item in collected_indices}
    benchmark_data = indices_by_id.get(benchmark_definition.id)
    if benchmark_data is None:
        raise ValueError(f"Collected indices do not include momentum benchmark '{benchmark_definition.id}'")
    cutoff = completed_week_cutoff(now)
    benchmark_completed = [point for point in benchmark_data.weekly_points if point.date <= cutoff]
    if not benchmark_completed:
        raise ValueError(f"Benchmark index '{benchmark_definition.id}' has no completed weekly observations on or before {cutoff.isoformat()}")
    as_of_week = benchmark_completed[-1].date
    benchmark_dates = [point.date for point in benchmark_completed]
    benchmark_closes = [point.price for point in benchmark_completed]
    generated_at = format_generated_at(now)

    index_records: dict[str, dict[str, Any]] = {}
    for definition in indices_config.indices:
        index_data = indices_by_id.get(definition.id)
        if index_data is None:
            continue
        record = build_index_record(definition, index_data, benchmark_dates, benchmark_closes, as_of_week, generated_at, is_benchmark=(definition.id == benchmark_definition.id))
        if record is not None:
            index_records[definition.id] = record

    sorted_stocks = sorted(list(collected_stocks), key=lambda s: (int(s.entity.screener_company_id) if s.entity.screener_company_id.isdigit() else 10**18, s.entity.screener_company_id, s.entity.company_code))
    stock_records: dict[str, dict[str, Any]] = {}
    universe_entries: list[dict[str, Any]] = []
    for stock in sorted_stocks:
        try:
            record = build_stock_record(stock, benchmark_dates, benchmark_closes, as_of_week, generated_at)
        except NoUsableSeriesError as exc:
            data_quality.record_skipped_stock(stock.entity, stock.entity.company_code, str(exc))
            continue
        cid = stock.entity.screener_company_id
        stock_records[cid] = record
        universe_entries.append({
            "screenerCompanyId": cid,
            "companyCode": stock.entity.company_code,
            "companyName": stock.entity.company_name,
            "screenerCompanyLink": stock.entity.company_link,
            "selectedExchange": stock.selected_exchange,
            "selectedSymbol": stock.selected_symbol,
            "included": True,
            "mappingStatus": (mapping_store.stocks.get(cid, {}).get("status") if mapping_store is not None else None),
        })
        if not stock.quarterly_results:
            data_quality.record_missing_fundamentals()

    # Include skipped/unresolved mapping entries in universe for transparency.
    included_ids = {e["screenerCompanyId"] for e in universe_entries}
    if mapping_store is not None:
        for cid, entry in mapping_store.stocks.items():
            if cid in included_ids:
                continue
            universe_entries.append({
                "screenerCompanyId": cid,
                "companyCode": entry.get("companyCode"),
                "companyName": entry.get("companyName"),
                "screenerCompanyLink": None,
                "selectedExchange": (entry.get("selectedSymbol") or {}).get("exchange") if isinstance(entry.get("selectedSymbol"), dict) else None,
                "selectedSymbol": (entry.get("selectedSymbol") or {}).get("symbol") if isinstance(entry.get("selectedSymbol"), dict) else None,
                "included": False,
                "mappingStatus": entry.get("status"),
                "lastError": entry.get("lastError"),
            })
    universe_entries.sort(key=lambda e: (int(e["screenerCompanyId"]) if str(e.get("screenerCompanyId","")).isdigit() else 10**18, str(e.get("screenerCompanyId","")), str(e.get("companyCode",""))))

    manifest = {
        "schemaVersion": SCHEMA_VERSION,
        "dataset": DATASET_NAME,
        "generatedAt": generated_at,
        "asOfWeek": as_of_week.isoformat(),
        "generatedBy": GENERATED_BY,
        "source": {"prices": PRICE_SOURCE, "fundamentals": FUNDAMENTALS_SOURCE, "indices": INDEX_PRICE_SOURCE},
        "adjustmentMode": ADJUSTMENT_MODE,
        "indicatorMetadata": indicator_metadata(),
        "benchmark": {
            "id": benchmark_definition.id,
            "name": benchmark_definition.name,
            "screenerCompanyId": benchmark_definition.screener_company_id,
        },
        "weeklyDates": [d.isoformat() for d in benchmark_dates],
        "counts": {
            "stocksIncluded": len(stock_records),
            "stocksSkipped": len(data_quality.skipped_stocks),
            "indicesIncluded": len(index_records),
        },
        "files": {
            "universe": "universe.json",
            "quality": "quality.json",
            "stocksDir": "stocks",
            "indicesDir": "indices",
        },
    }
    universe = {
        "schemaVersion": SCHEMA_VERSION,
        "generatedAt": generated_at,
        "asOfWeek": as_of_week.isoformat(),
        "entities": universe_entries,
    }
    quality = {
        "schemaVersion": SCHEMA_VERSION,
        "generatedAt": generated_at,
        "asOfWeek": as_of_week.isoformat(),
        "skippedStocks": [dict(item) for item in data_quality.skipped_stocks],
        "stocksWithMissingFundamentals": data_quality.stocks_with_missing_fundamentals,
        "mapping": copy.deepcopy(mapping_stats) if mapping_stats is not None else None,
    }
    return SharedDataset(manifest=manifest, universe=universe, quality=quality, stock_records=stock_records, index_records=index_records)

def _write_json_atomic(path: str | Path, payload: Any) -> None:
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(payload, indent=2, ensure_ascii=False, allow_nan=False) + "\n"
    fd, temp_name = tempfile.mkstemp(prefix=f".{target.name}.", suffix=".tmp", dir=str(target.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(text)
        os.replace(temp_name, target)
    except Exception:
        try:
            os.unlink(temp_name)
        except OSError:
            pass
        raise


def _cleanup_stale_json(directory: Path, expected_names: Sequence[str]) -> None:
    if not directory.is_dir():
        return
    expected = set(expected_names)
    for path in directory.iterdir():
        if path.is_file() and path.suffix == ".json" and path.name not in expected:
            path.unlink()


def write_dataset(output_dir: str | Path, dataset: SharedDataset, *, stale_cleanup: bool = True) -> None:
    root = Path(output_dir)
    stocks_dir = root / "stocks"
    indices_dir = root / "indices"
    stocks_dir.mkdir(parents=True, exist_ok=True)
    indices_dir.mkdir(parents=True, exist_ok=True)
    _write_json_atomic(root / "manifest.json", dataset.manifest)
    _write_json_atomic(root / "universe.json", dataset.universe)
    _write_json_atomic(root / "quality.json", dataset.quality)
    for cid, record in dataset.stock_records.items():
        _write_json_atomic(stocks_dir / f"{cid}.json", record)
    for index_id, record in dataset.index_records.items():
        _write_json_atomic(indices_dir / f"{index_id}.json", record)
    if stale_cleanup:
        _cleanup_stale_json(stocks_dir, [f"{cid}.json" for cid in dataset.stock_records])
        _cleanup_stale_json(indices_dir, [f"{iid}.json" for iid in dataset.index_records])


def write_retry_dataset(output_dir: str | Path, dataset: SharedDataset, *, updated_stock_ids: Sequence[str]) -> None:
    root = Path(output_dir)
    stocks_dir = root / "stocks"
    stocks_dir.mkdir(parents=True, exist_ok=True)
    for cid in updated_stock_ids:
        if cid in dataset.stock_records:
            _write_json_atomic(stocks_dir / f"{cid}.json", dataset.stock_records[cid])
    _write_json_atomic(root / "manifest.json", dataset.manifest)
    _write_json_atomic(root / "universe.json", dataset.universe)
    _write_json_atomic(root / "quality.json", dataset.quality)


def load_dataset(output_dir: str | Path) -> SharedDataset:
    root = Path(output_dir)
    manifest = json.loads((root / "manifest.json").read_text(encoding="utf-8"))
    universe = json.loads((root / "universe.json").read_text(encoding="utf-8"))
    quality = json.loads((root / "quality.json").read_text(encoding="utf-8"))
    stock_records: dict[str, dict[str, Any]] = {}
    stocks_dir = root / "stocks"
    if stocks_dir.is_dir():
        for path in stocks_dir.glob("*.json"):
            stock_records[path.stem] = json.loads(path.read_text(encoding="utf-8"))
    index_records: dict[str, dict[str, Any]] = {}
    indices_dir = root / "indices"
    if indices_dir.is_dir():
        for path in indices_dir.glob("*.json"):
            index_records[path.stem] = json.loads(path.read_text(encoding="utf-8"))
    return SharedDataset(manifest=manifest, universe=universe, quality=quality, stock_records=stock_records, index_records=index_records)


def apply_retry_merge(existing: SharedDataset, updates: Mapping[str, RetryStockUpdate], mapping_stats: dict[str, Any], generated_at: str) -> SharedDataset:
    manifest = copy.deepcopy(existing.manifest)
    universe = copy.deepcopy(existing.universe)
    quality = copy.deepcopy(existing.quality)
    stock_records = dict(existing.stock_records)
    index_records = dict(existing.index_records)

    entities_by_id = {str(e.get("screenerCompanyId")): e for e in universe.get("entities", [])}
    missing_count = int(quality.get("stocksWithMissingFundamentals", 0))
    skipped = [item for item in quality.get("skippedStocks", []) if str(item.get("screenerCompanyId")) not in updates]

    for cid, update in updates.items():
        old = stock_records.get(cid)
        old_missing = bool(old is not None and len(old.get("quarterly", {}).get("rows", [])) == 0)
        missing_count += (1 if update.had_missing_fundamentals else 0) - (1 if old_missing else 0)
        stock_records[cid] = update.stock_record
        entities_by_id[cid] = update.universe_entry

    universe["entities"] = sorted(entities_by_id.values(), key=lambda e: (int(e["screenerCompanyId"]) if str(e.get("screenerCompanyId","")).isdigit() else 10**18, str(e.get("screenerCompanyId",""))))
    universe["generatedAt"] = generated_at
    manifest["generatedAt"] = generated_at
    manifest.setdefault("counts", {})["stocksIncluded"] = len(stock_records)
    manifest["counts"]["stocksSkipped"] = len(skipped)
    quality["generatedAt"] = generated_at
    quality["skippedStocks"] = skipped
    quality["stocksWithMissingFundamentals"] = max(0, missing_count)
    quality["mapping"] = copy.deepcopy(mapping_stats)
    return SharedDataset(manifest=manifest, universe=universe, quality=quality, stock_records=stock_records, index_records=index_records)
