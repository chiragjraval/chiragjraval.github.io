"""Dataset assembly, atomic writing, stale cleanup, and retry merge."""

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

from .analytics import (
    AnalyzedBreakout,
    HlcIndicatorRow,
    IndicatorRow,
    IndicatorSeries,
    QuarterlyDurabilityRow,
    analyze_breakouts,
    compute_durability,
    compute_hlc_indicators,
    compute_indicator_series,
    indicator_metadata,
)
from .models import CollectedStock, DataQuality, IndexData, IndicesConfig
from .timeutils import completed_week_cutoff, format_generated_at, up_to_date, week_stamp_friday
from .yfinance_client import ADJUSTMENT_MODE

SCHEMA_VERSION = 4
GENERATED_BY = "ltb-yfinance"
PRICE_SOURCE = "yfinance"
INDEX_PRICE_SOURCE = "screener"
ADJUSTMENT_MODE_NAME = ADJUSTMENT_MODE
STALE_DATA_WARNING_AFTER_DAYS = 7

STOCK_WEEKLY_COLUMNS = [
    "date",
    "price",
    "open",
    "high",
    "low",
    "close",
    "ema50",
    "volume",
    "volumeEma50",
    "momentumScore",
    "ema50High",
    "ema50Low",
    "supertrend",
    "supertrendDirection",
]
STOCK_DAILY_COLUMNS = [
    "date",
    "open",
    "high",
    "low",
    "close",
    "volume",
    "ema50High",
    "ema50Low",
    "ema50",
    "supertrend",
    "supertrendDirection",
]
INDEX_WEEKLY_COLUMNS = ["date", "price", "ema50", "momentumScore"]
QUARTERLY_COLUMNS = [
    "date",
    "sales",
    "gpm",
    "opm",
    "npm",
    "grossProfit",
    "operatingProfit",
    "netProfit",
    "salesTtm",
    "grossProfitTtm",
    "operatingProfitTtm",
    "netProfitTtm",
    "salesDurability",
    "grossProfitDurability",
    "operatingProfitDurability",
    "netProfitDurability",
    "fundamentalsScore",
    "priorQuarterCount",
]


class NoWeeklyDataError(ValueError):
    pass


@dataclass
class AssembledDataset:
    summary: dict[str, Any]
    breakouts: dict[str, Any]
    stock_details: dict[str, dict[str, Any]]
    index_details: dict[str, dict[str, Any]]
    stock_daily_details: dict[str, dict[str, Any]] = field(default_factory=dict)


@dataclass(frozen=True)
class RetryStockUpdate:
    screener_company_id: str
    summary: dict[str, Any]
    detail: dict[str, Any]
    flat_breakouts: tuple[dict[str, Any], ...]
    daily_detail: dict[str, Any]


def _stock_data_quality_warnings(stock: CollectedStock, as_of_week: date) -> list[str]:
    warnings = list(stock.data_quality_warnings)
    eligible_dates = [
        bar.date for bar in stock.daily_bars if bar.date <= as_of_week
    ]
    if eligible_dates:
        latest_date = max(eligible_dates)
        age_days = (as_of_week - latest_date).days
        if age_days > STALE_DATA_WARNING_AFTER_DAYS:
            warnings.append(
                f"Latest valid daily bar is {age_days} days old as of {as_of_week.isoformat()} "
                f"(stale warning threshold: {STALE_DATA_WARNING_AFTER_DAYS} days)."
            )
    return warnings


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


def _compare_numeric_ids(left: str, right: str) -> int:
    try:
        left_int = int(left)
        right_int = int(right)
    except ValueError:
        return (left > right) - (left < right)
    return (left_int > right_int) - (left_int < right_int)


def _sort_stock_summaries(stocks: list[dict[str, Any]]) -> list[dict[str, Any]]:
    def compare(left: dict[str, Any], right: dict[str, Any]) -> int:
        by_id = _compare_numeric_ids(str(left.get("screenerCompanyId", "")), str(right.get("screenerCompanyId", "")))
        if by_id != 0:
            return by_id
        left_code = str(left.get("companyCode", ""))
        right_code = str(right.get("companyCode", ""))
        return (left_code > right_code) - (left_code < right_code)

    return sorted(stocks, key=functools.cmp_to_key(compare))


def _sort_flat_breakouts(events: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return sorted(
        events,
        key=lambda event: (
            -date.fromisoformat(event["breakoutDate"]).toordinal(),
            -int(event["weeksToBreak"]),
            str(event["eventId"]),
        ),
    )


def _daily_stock_rows(
    bars: Sequence[Any],
    indicators: Sequence[HlcIndicatorRow] | None = None,
) -> list[list[Any]]:
    if indicators is not None and len(indicators) != len(bars):
        raise ValueError("daily OHLC bars and indicator rows are misaligned")
    rows: list[list[Any]] = []
    for index, bar in enumerate(bars):
        indicator = indicators[index] if indicators is not None else None
        rows.append(
            [
                bar.date.isoformat(),
                _json_ready(bar.open),
                _json_ready(bar.high),
                _json_ready(bar.low),
                _json_ready(bar.close),
                _volume_cell(bar.volume),
                _json_ready(indicator.ema50_high) if indicator is not None else None,
                _json_ready(indicator.ema50_low) if indicator is not None else None,
                _json_ready(indicator.ema50) if indicator is not None else None,
                _json_ready(indicator.supertrend) if indicator is not None else None,
                indicator.supertrend_direction if indicator is not None else None,
            ]
        )
    return rows


def _weekly_stock_rows(series: IndicatorSeries, bars: Sequence[Any]) -> list[list[Any]]:
    if len(bars) != len(series):
        raise ValueError("weekly OHLC bars and indicator series are misaligned")
    rows: list[list[Any]] = []
    for indicator, bar in zip(series.rows, bars):
        rows.append(
            [
                indicator.date.isoformat(),
                _json_ready(indicator.price),
                _json_ready(bar.open),
                _json_ready(bar.high),
                _json_ready(bar.low),
                _json_ready(bar.close),
                _json_ready(indicator.ema50),
                _volume_cell(indicator.volume),
                _json_ready(indicator.volume_ema50),
                _json_ready(indicator.momentum_score),
                _json_ready(indicator.ema50_high),
                _json_ready(indicator.ema50_low),
                _json_ready(indicator.supertrend),
                indicator.supertrend_direction,
            ]
        )
    return rows


def _weekly_index_rows(series: IndicatorSeries) -> list[list[Any]]:
    return [
        [
            indicator.date.isoformat(),
            _json_ready(indicator.price),
            _json_ready(indicator.ema50),
            _json_ready(indicator.momentum_score),
        ]
        for indicator in series.rows
    ]


def _quarterly_rows(rows: Sequence[QuarterlyDurabilityRow]) -> list[list[Any]]:
    return [
        [
            row.date.isoformat(),
            _json_ready(row.sales),
            _json_ready(row.gpm),
            _json_ready(row.opm),
            _json_ready(row.npm),
            _json_ready(row.gross_profit),
            _json_ready(row.operating_profit),
            _json_ready(row.net_profit),
            _json_ready(row.sales_ttm),
            _json_ready(row.gross_profit_ttm),
            _json_ready(row.operating_profit_ttm),
            _json_ready(row.net_profit_ttm),
            _json_ready(row.sales_durability),
            _json_ready(row.gross_profit_durability),
            _json_ready(row.operating_profit_durability),
            _json_ready(row.net_profit_durability),
            _json_ready(row.fundamentals_score),
            int(row.prior_quarter_count),
        ]
        for row in rows
    ]


def _peak_dict(peak: Any) -> dict[str, Any]:
    return {
        "peakDate": peak.date.isoformat(),
        "peakPrice": _json_ready(peak.price),
        "status": peak.status,
        "breakoutDate": peak.breakout_date.isoformat() if peak.breakout_date is not None else None,
    }


def _detail_breakout_dict(event: AnalyzedBreakout) -> dict[str, Any]:
    return {
        "eventId": event.event_id,
        "peakDate": event.peak_date.isoformat(),
        "peakPrice": _json_ready(event.peak_price),
        "breakoutDate": event.breakout_date.isoformat(),
        "entryPrice": _json_ready(event.entry_price),
        "weeksToBreak": int(event.weeks_to_break),
        "isLongTerm": bool(event.is_long_term),
        "isAth": bool(event.is_ath),
        "status": event.status,
        "exitDate": event.exit_date.isoformat(),
        "exitPrice": _json_ready(event.exit_price),
        "holdWeeks": int(event.hold_weeks),
        "returnPct": _json_ready(event.return_pct),
        "momentumScore": _json_ready(event.momentum_score),
        "fundamentalsScore": _json_ready(event.fundamentals_score),
        "fundamentalsQuarter": event.fundamentals_quarter.isoformat() if event.fundamentals_quarter is not None else None,
    }


def _summary_breakout_dict(event: AnalyzedBreakout) -> dict[str, Any]:
    return {
        "eventId": event.event_id,
        "peakDate": event.peak_date.isoformat(),
        "peakPrice": _json_ready(event.peak_price),
        "breakoutDate": event.breakout_date.isoformat(),
        "entryPrice": _json_ready(event.entry_price),
        "weeksToBreak": int(event.weeks_to_break),
        "isLongTerm": bool(event.is_long_term),
        "isAth": bool(event.is_ath),
        "status": event.status,
        "exitDate": event.exit_date.isoformat(),
        "exitPrice": _json_ready(event.exit_price),
        "holdWeeks": int(event.hold_weeks),
        "returnPct": _json_ready(event.return_pct),
        "momentumScore": _json_ready(event.momentum_score),
        "fundamentalsScore": _json_ready(event.fundamentals_score),
    }


def _flat_breakout_dict(
    stock: CollectedStock,
    event: AnalyzedBreakout,
    market_cap: float | None,
) -> dict[str, Any]:
    return {
        "eventId": event.event_id,
        "screenerCompanyId": stock.entity.screener_company_id,
        "companyCode": stock.entity.company_code,
        "companyName": stock.entity.company_name,
        "marketCap": _json_ready(market_cap),
        "peakDate": event.peak_date.isoformat(),
        "peakPrice": _json_ready(event.peak_price),
        "breakoutDate": event.breakout_date.isoformat(),
        "breakoutYear": event.breakout_date.year,
        "entryPrice": _json_ready(event.entry_price),
        "weeksToBreak": int(event.weeks_to_break),
        "isLongTerm": bool(event.is_long_term),
        "isAth": bool(event.is_ath),
        "status": event.status,
        "exitDate": event.exit_date.isoformat(),
        "exitPrice": _json_ready(event.exit_price),
        "holdWeeks": int(event.hold_weeks),
        "returnPct": _json_ready(event.return_pct),
        "momentumScore": _json_ready(event.momentum_score),
        "fundamentalsScore": _json_ready(event.fundamentals_score),
        "fundamentalsQuarter": event.fundamentals_quarter.isoformat() if event.fundamentals_quarter is not None else None,
        "salesDurability": _json_ready(event.sales_durability),
        "netProfitDurability": _json_ready(event.net_profit_durability),
    }


def build_stock_outputs(
    stock: CollectedStock,
    benchmark_dates: Sequence[date],
    benchmark_closes: Sequence[float],
    as_of_week: date,
    generated_at: str,
) -> tuple[dict[str, Any], dict[str, Any], list[dict[str, Any]]]:
    """Build summary row, detail document, and flat breakouts for one stock."""
    benchmark_dates_by_week = {
        week_stamp_friday(benchmark_date): benchmark_date
        for benchmark_date in benchmark_dates
    }
    aligned_bars = [
        replace(bar, date=benchmark_dates_by_week.get(bar.date, bar.date))
        for bar in stock.weekly_bars
    ]
    bars = [bar for bar in aligned_bars if bar.date <= as_of_week]
    if not bars:
        raise NoWeeklyDataError(f"no weekly prices on or before asOfWeek {as_of_week.isoformat()}")
    dates = [bar.date for bar in bars]
    highs = [bar.high for bar in bars]
    lows = [bar.low for bar in bars]
    closes = [bar.close for bar in bars]
    volumes: list[float | None] = [bar.volume for bar in bars]
    series = compute_indicator_series(
        dates,
        closes,
        volumes,
        benchmark_dates,
        benchmark_closes,
        highs=highs,
        lows=lows,
        is_benchmark=False,
    )
    quarterly_rows = compute_durability(stock.quarterly_results)
    analysis = analyze_breakouts(
        series,
        as_of_week,
        f"stock:{stock.entity.screener_company_id}",
        quarterly_rows,
    )

    attributes = stock.attributes
    market_cap = attributes.market_cap if attributes is not None else None
    pe_ratio = attributes.pe_ratio if attributes is not None else None
    description = attributes.description if attributes is not None else None
    company_id = stock.entity.screener_company_id
    data_quality_warnings = _stock_data_quality_warnings(stock, as_of_week)

    detail_entity = {
        "id": f"stock:{company_id}",
        "type": "stock",
        "screenerCompanyId": company_id,
        "companyCode": stock.entity.company_code,
        "companyName": stock.entity.company_name,
        "screenerCompanyLink": stock.entity.company_link,
        "marketCap": _json_ready(market_cap),
        "peRatio": _json_ready(pe_ratio),
        "description": description,
        "dataQualityWarnings": data_quality_warnings,
    }
    detail = {
        "schemaVersion": SCHEMA_VERSION,
        "generatedAt": generated_at,
        "entity": detail_entity,
        "asOfWeek": as_of_week.isoformat(),
        "weekly": {"columns": list(STOCK_WEEKLY_COLUMNS), "rows": _weekly_stock_rows(series, bars)},
        "quarterly": {"columns": list(QUARTERLY_COLUMNS), "rows": _quarterly_rows(quarterly_rows)},
        "peaks": [_peak_dict(peak) for peak in analysis.peaks],
        "breakouts": [_detail_breakout_dict(event) for event in analysis.breakouts],
        "priceSource": PRICE_SOURCE,
        "adjustmentMode": ADJUSTMENT_MODE,
        "generatedBy": GENERATED_BY,
        "selectedSymbol": stock.selected_symbol,
        "selectedExchange": stock.selected_exchange,
        "appliedOverrides": [dict(item) for item in stock.applied_overrides],
        "appliedSplitAdjustments": [dict(item) for item in stock.applied_split_adjustments],
        "indicatorMetadata": indicator_metadata(),
    }

    this_week_breakouts = [
        _summary_breakout_dict(event) for event in analysis.breakouts if event.breakout_date == as_of_week
    ]
    is_long_term_this_week = any(item["isLongTerm"] for item in this_week_breakouts)
    long_term_count = sum(1 for event in analysis.breakouts if event.is_long_term)
    open_trade_count = sum(1 for event in analysis.breakouts if event.is_long_term and event.status == "OPEN")
    latest = series.row(len(series) - 1)
    latest_fundamentals = quarterly_rows[-1].fundamentals_score if quarterly_rows else None
    summary = {
        "id": f"stock:{company_id}",
        "type": "stock",
        "screenerCompanyId": company_id,
        "companyCode": stock.entity.company_code,
        "companyName": stock.entity.company_name,
        "screenerCompanyLink": stock.entity.company_link,
        "detailFile": f"details/stocks/{company_id}.json",
        "dailyFile": f"daily/stocks/{company_id}.json",
        "marketCap": _json_ready(market_cap),
        "peRatio": _json_ready(pe_ratio),
        "latestDate": latest.date.isoformat(),
        "latestPrice": _json_ready(latest.price),
        "latestMomentumScore": _json_ready(latest.momentum_score),
        "latestFundamentalsScore": _json_ready(latest_fundamentals),
        "isLongTermBreakoutThisWeek": is_long_term_this_week,
        "thisWeekBreakouts": this_week_breakouts,
        "longTermBreakoutCount": long_term_count,
        "openTradeCount": open_trade_count,
        "dataQualityWarnings": data_quality_warnings,
    }
    flat_breakouts = [_flat_breakout_dict(stock, event, market_cap) for event in analysis.breakouts]
    return summary, detail, flat_breakouts


def build_stock_daily_output(
    stock: CollectedStock,
    as_of_week: date,
    generated_at: str,
) -> dict[str, Any]:
    """Build the persisted adjusted daily OHLCV document for one stock."""
    daily_bars = [bar for bar in stock.daily_bars if bar.date <= as_of_week]
    if not daily_bars:
        raise NoWeeklyDataError(
            f"no daily prices on or before asOfWeek {as_of_week.isoformat()}"
        )
    daily_indicators = compute_hlc_indicators(
        [bar.high for bar in daily_bars],
        [bar.low for bar in daily_bars],
        [bar.close for bar in daily_bars],
    )
    attributes = stock.attributes
    company_id = stock.entity.screener_company_id
    entity = {
        "id": f"stock:{company_id}",
        "type": "stock",
        "screenerCompanyId": company_id,
        "companyCode": stock.entity.company_code,
        "companyName": stock.entity.company_name,
        "screenerCompanyLink": stock.entity.company_link,
        "marketCap": _json_ready(attributes.market_cap if attributes is not None else None),
        "peRatio": _json_ready(attributes.pe_ratio if attributes is not None else None),
        "description": attributes.description if attributes is not None else None,
        "dataQualityWarnings": _stock_data_quality_warnings(stock, as_of_week),
    }
    return {
        "schemaVersion": SCHEMA_VERSION,
        "generatedAt": generated_at,
        "entity": entity,
        "asOfWeek": as_of_week.isoformat(),
        "daily": {
            "columns": list(STOCK_DAILY_COLUMNS),
            "rows": _daily_stock_rows(daily_bars, daily_indicators),
        },
        "priceSource": PRICE_SOURCE,
        "adjustmentMode": ADJUSTMENT_MODE,
        "generatedBy": GENERATED_BY,
        "selectedSymbol": stock.selected_symbol,
        "selectedExchange": stock.selected_exchange,
        "appliedOverrides": [dict(item) for item in stock.applied_overrides],
        "appliedSplitAdjustments": [dict(item) for item in stock.applied_split_adjustments],
        "indicatorMetadata": indicator_metadata(),
    }


def build_index_outputs(
    definition: Any,
    index_data: IndexData,
    benchmark_dates: Sequence[date],
    benchmark_closes: Sequence[float],
    as_of_week: date,
    generated_at: str,
    *,
    is_benchmark: bool,
) -> tuple[dict[str, Any], dict[str, Any]] | None:
    points = [point for point in index_data.weekly_points if point.date <= as_of_week]
    if not points:
        return None
    dates = [point.date for point in points]
    closes = [point.price for point in points]
    series = compute_indicator_series(
        dates,
        closes,
        None,
        benchmark_dates,
        benchmark_closes,
        is_benchmark=is_benchmark,
    )
    analysis = analyze_breakouts(series, as_of_week, f"index:{definition.id}", [])
    entity = {
        "id": f"index:{definition.id}",
        "type": "index",
        "indexId": definition.id,
        "name": definition.name,
        "screenerCompanyId": definition.screener_company_id,
        "screenerCompanyLink": definition.referer_url,
    }
    detail = {
        "schemaVersion": SCHEMA_VERSION,
        "generatedAt": generated_at,
        "entity": entity,
        "asOfWeek": as_of_week.isoformat(),
        "weekly": {"columns": list(INDEX_WEEKLY_COLUMNS), "rows": _weekly_index_rows(series)},
        "peaks": [_peak_dict(peak) for peak in analysis.peaks],
        "breakouts": [_detail_breakout_dict(event) for event in analysis.breakouts],
        "priceSource": INDEX_PRICE_SOURCE,
        "generatedBy": GENERATED_BY,
    }
    latest = series.row(len(series) - 1)
    is_breakout_this_week = any(event.breakout_date == as_of_week for event in analysis.breakouts)
    summary = {
        "id": f"index:{definition.id}",
        "type": "index",
        "indexId": definition.id,
        "name": definition.name,
        "screenerCompanyId": definition.screener_company_id,
        "screenerCompanyLink": definition.referer_url,
        "detailFile": f"details/indices/{definition.id}.json",
        "latestDate": latest.date.isoformat(),
        "latestPrice": _json_ready(latest.price),
        "latestMomentumScore": _json_ready(latest.momentum_score),
        "isBreakoutThisWeek": is_breakout_this_week,
        "breakoutCount": len(analysis.breakouts),
    }
    return summary, detail


def assemble_dataset(
    indices_config: IndicesConfig,
    collected_indices: Sequence[IndexData],
    collected_stocks: Sequence[CollectedStock],
    data_quality: DataQuality,
    now: datetime,
    *,
    mapping_stats: dict[str, Any] | None = None,
) -> AssembledDataset:
    if now.tzinfo is None:
        raise ValueError("now must be timezone-aware")
    benchmark_definition = indices_config.benchmark
    indices_by_id = {item.definition.id: item for item in collected_indices}
    benchmark_data = indices_by_id.get(benchmark_definition.id)
    if benchmark_data is None:
        raise ValueError(
            f"Collected indices do not include momentum benchmark '{benchmark_definition.id}'"
        )
    cutoff = completed_week_cutoff(now)
    benchmark_completed = [point for point in benchmark_data.weekly_points if point.date <= cutoff]
    if not benchmark_completed:
        raise ValueError(
            f"Benchmark index '{benchmark_definition.id}' has no completed weekly observations on or before {cutoff.isoformat()}"
        )
    as_of_week = benchmark_completed[-1].date
    benchmark_dates = [point.date for point in benchmark_completed]
    benchmark_closes = [point.price for point in benchmark_completed]
    generated_at = format_generated_at(now)

    index_summaries: list[dict[str, Any]] = []
    index_details: dict[str, dict[str, Any]] = {}
    for definition in indices_config.indices:
        index_data = indices_by_id.get(definition.id)
        if index_data is None:
            continue
        outputs = build_index_outputs(
            definition,
            index_data,
            benchmark_dates,
            benchmark_closes,
            as_of_week,
            generated_at,
            is_benchmark=(definition.id == benchmark_definition.id),
        )
        if outputs is None:
            continue
        index_summary, index_detail = outputs
        index_summaries.append(index_summary)
        index_details[definition.id] = index_detail

    sorted_stocks = sorted(
        list(collected_stocks),
        key=functools.cmp_to_key(
            lambda left, right: _compare_numeric_ids(
                left.entity.screener_company_id, right.entity.screener_company_id
            )
            if left.entity.screener_company_id != right.entity.screener_company_id
            else ((left.entity.company_code > right.entity.company_code) - (left.entity.company_code < right.entity.company_code))
        ),
    )
    stock_summaries: list[dict[str, Any]] = []
    stock_details: dict[str, dict[str, Any]] = {}
    stock_daily_details: dict[str, dict[str, Any]] = {}
    flat_breakouts: list[dict[str, Any]] = []
    for stock in sorted_stocks:
        try:
            stock_summary, stock_detail, stock_breakouts = build_stock_outputs(
                stock,
                benchmark_dates,
                benchmark_closes,
                as_of_week,
                generated_at,
            )
            stock_daily_detail = build_stock_daily_output(stock, as_of_week, generated_at)
        except NoWeeklyDataError as exc:
            data_quality.record_skipped_stock(stock.entity, stock.entity.company_code, str(exc))
            continue
        company_id = stock.entity.screener_company_id
        stock_summaries.append(stock_summary)
        stock_details[company_id] = stock_detail
        stock_daily_details[company_id] = stock_daily_detail
        flat_breakouts.extend(stock_breakouts)
        if not stock.quarterly_results:
            data_quality.record_missing_fundamentals()

    flat_breakouts = _sort_flat_breakouts(flat_breakouts)
    summary = {
        "schemaVersion": SCHEMA_VERSION,
        "generatedAt": generated_at,
        "asOfWeek": as_of_week.isoformat(),
        "weeklyDates": [item.isoformat() for item in benchmark_dates],
        "benchmark": {
            "id": benchmark_definition.id,
            "name": benchmark_definition.name,
            "screenerCompanyId": benchmark_definition.screener_company_id,
        },
        "totalStocks": len(stock_summaries),
        "totalIndices": len(index_summaries),
        "dataQuality": data_quality.to_dict(mapping=mapping_stats),
        "stocks": stock_summaries,
        "indices": index_summaries,
        "priceSource": PRICE_SOURCE,
        "indexPriceSource": INDEX_PRICE_SOURCE,
        "adjustmentMode": ADJUSTMENT_MODE,
        "generatedBy": GENERATED_BY,
    }
    breakouts = {
        "schemaVersion": SCHEMA_VERSION,
        "generatedAt": generated_at,
        "asOfWeek": as_of_week.isoformat(),
        "breakouts": flat_breakouts,
        "priceSource": PRICE_SOURCE,
        "indexPriceSource": INDEX_PRICE_SOURCE,
        "adjustmentMode": ADJUSTMENT_MODE,
        "generatedBy": GENERATED_BY,
    }
    return AssembledDataset(summary, breakouts, stock_details, index_details, stock_daily_details)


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


def _cleanup_stale_details(directory: Path, expected_names: Sequence[str]) -> None:
    if not directory.is_dir():
        return
    expected = set(expected_names)
    for path in directory.iterdir():
        if path.is_file() and path.suffix == ".json" and path.name not in expected:
            path.unlink()


def write_dataset(output_dir: str | Path, dataset: AssembledDataset, *, stale_cleanup: bool = True) -> None:
    root = Path(output_dir)
    stock_dir = root / "details" / "stocks"
    index_dir = root / "details" / "indices"
    daily_dir = root / "daily" / "stocks"
    stock_dir.mkdir(parents=True, exist_ok=True)
    index_dir.mkdir(parents=True, exist_ok=True)
    daily_dir.mkdir(parents=True, exist_ok=True)
    for company_id, detail in dataset.stock_details.items():
        _write_json_atomic(stock_dir / f"{company_id}.json", detail)
    for index_id, detail in dataset.index_details.items():
        _write_json_atomic(index_dir / f"{index_id}.json", detail)
    for company_id, daily_detail in dataset.stock_daily_details.items():
        _write_json_atomic(daily_dir / f"{company_id}.json", daily_detail)
    if stale_cleanup:
        _cleanup_stale_details(stock_dir, [f"{company_id}.json" for company_id in dataset.stock_details])
        _cleanup_stale_details(index_dir, [f"{index_id}.json" for index_id in dataset.index_details])
        _cleanup_stale_details(
            daily_dir,
            [f"{company_id}.json" for company_id in dataset.stock_daily_details],
        )
    _write_json_atomic(root / "breakouts.json", dataset.breakouts)
    _write_json_atomic(root / "summary.json", dataset.summary)


def write_retry_dataset(
    output_dir: str | Path,
    dataset: AssembledDataset,
    *,
    updated_stock_ids: Sequence[str],
) -> None:
    """Write only updated stock details plus summary/breakouts; leave others untouched."""
    root = Path(output_dir)
    stock_dir = root / "details" / "stocks"
    daily_dir = root / "daily" / "stocks"
    stock_dir.mkdir(parents=True, exist_ok=True)
    daily_dir.mkdir(parents=True, exist_ok=True)
    for company_id in updated_stock_ids:
        if company_id in dataset.stock_details:
            _write_json_atomic(stock_dir / f"{company_id}.json", dataset.stock_details[company_id])
        if company_id in dataset.stock_daily_details:
            _write_json_atomic(daily_dir / f"{company_id}.json", dataset.stock_daily_details[company_id])
    _write_json_atomic(root / "breakouts.json", dataset.breakouts)
    _write_json_atomic(root / "summary.json", dataset.summary)


def load_dataset(output_dir: str | Path) -> AssembledDataset:
    root = Path(output_dir)
    summary = json.loads((root / "summary.json").read_text(encoding="utf-8"))
    breakouts = json.loads((root / "breakouts.json").read_text(encoding="utf-8"))
    stock_details: dict[str, dict[str, Any]] = {}
    stock_daily_details: dict[str, dict[str, Any]] = {}
    for stock in summary.get("stocks", []):
        company_id = stock["screenerCompanyId"]
        path = root / stock["detailFile"]
        stock_details[company_id] = json.loads(path.read_text(encoding="utf-8"))
        daily_path = root / stock.get("dailyFile", f"daily/stocks/{company_id}.json")
        stock_daily_details[company_id] = json.loads(daily_path.read_text(encoding="utf-8"))
    index_details: dict[str, dict[str, Any]] = {}
    for index in summary.get("indices", []):
        index_id = index["indexId"]
        path = root / index["detailFile"]
        index_details[index_id] = json.loads(path.read_text(encoding="utf-8"))
    return AssembledDataset(summary, breakouts, stock_details, index_details, stock_daily_details)


def apply_retry_merge(
    existing: AssembledDataset,
    updates: Mapping[str, RetryStockUpdate],
    mapping_stats: dict[str, Any],
    generated_at: str,
) -> AssembledDataset:
    """Merge resolved retry stock outputs into the existing dataset."""
    summary = copy.deepcopy(existing.summary)
    breakouts = copy.deepcopy(existing.breakouts)
    stock_details = dict(existing.stock_details)
    index_details = dict(existing.index_details)
    stock_daily_details = dict(existing.stock_daily_details)

    stocks_by_id = {str(item["screenerCompanyId"]): item for item in summary.get("stocks", [])}
    existing_details = stock_details
    missing_count = int(summary.get("dataQuality", {}).get("stocksWithMissingFundamentals", 0))
    skipped = [
        item
        for item in summary.get("dataQuality", {}).get("skippedStocks", [])
        if str(item.get("screenerCompanyId")) not in updates
    ]
    flat_events = [
        event
        for event in breakouts.get("breakouts", [])
        if str(event.get("screenerCompanyId")) not in updates
    ]

    for company_id, update in updates.items():
        old_detail = existing_details.get(company_id)
        old_missing = bool(
            old_detail is not None and len(old_detail.get("quarterly", {}).get("rows", [])) == 0
        )
        new_missing = len(update.detail.get("quarterly", {}).get("rows", [])) == 0
        missing_count += (1 if new_missing else 0) - (1 if old_missing else 0)
        stocks_by_id[company_id] = update.summary
        stock_details[company_id] = update.detail
        stock_daily_details[company_id] = update.daily_detail
        flat_events.extend(update.flat_breakouts)

    summary["stocks"] = _sort_stock_summaries(list(stocks_by_id.values()))
    summary["totalStocks"] = len(summary["stocks"])
    summary["totalIndices"] = len(summary.get("indices", []))
    summary["generatedAt"] = generated_at
    summary.setdefault("dataQuality", {})
    summary["dataQuality"]["skippedStocks"] = skipped
    summary["dataQuality"]["stocksWithMissingFundamentals"] = max(0, missing_count)
    summary["dataQuality"]["mapping"] = copy.deepcopy(mapping_stats)

    breakouts["generatedAt"] = generated_at
    breakouts["asOfWeek"] = summary.get("asOfWeek")
    breakouts["breakouts"] = _sort_flat_breakouts(flat_events)
    return AssembledDataset(summary, breakouts, stock_details, index_details, stock_daily_details)
