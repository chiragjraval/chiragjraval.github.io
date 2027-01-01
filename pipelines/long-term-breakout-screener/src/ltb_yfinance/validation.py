"""Contract validation for the yfinance Long-Term Breakout dataset (schema v4)."""

from __future__ import annotations

import json
import math
from datetime import date
from pathlib import Path
from typing import Any, Sequence

from .analytics import (
    EMA_PERIOD,
    LONG_TERM_MIN_WEEKS,
    SUPERTREND_ATR_PERIOD,
    SUPERTREND_MULTIPLIER,
    TREND_DOWN,
    TREND_UP,
)
from .dataset import (
    ADJUSTMENT_MODE,
    GENERATED_BY,
    INDEX_PRICE_SOURCE,
    INDEX_WEEKLY_COLUMNS,
    PRICE_SOURCE,
    QUARTERLY_COLUMNS,
    SCHEMA_VERSION,
    STOCK_DAILY_COLUMNS,
    STOCK_WEEKLY_COLUMNS,
    AssembledDataset,
)


class DatasetValidationError(ValueError):
    pass


def _require(condition: bool, message: str) -> None:
    if not condition:
        raise DatasetValidationError(message)


def _nonblank(value: Any, field: str) -> str:
    _require(isinstance(value, str) and bool(value.strip()), f"{field} must be a non-blank string")
    return value


def _date_text(value: Any, field: str) -> date:
    _require(isinstance(value, str) and bool(value.strip()), f"{field} must be a non-blank date string")
    try:
        return date.fromisoformat(value)
    except ValueError as exc:
        raise DatasetValidationError(f"{field} is not a valid YYYY-MM-DD date: {value}") from exc


def _number_or_none(value: Any, field: str) -> float | None:
    if value is None:
        return None
    _require(
        isinstance(value, (int, float)) and not isinstance(value, bool),
        f"{field} must be a number or null",
    )
    numeric = float(value)
    _require(math.isfinite(numeric), f"{field} must be finite")
    return numeric


def _number(value: Any, field: str) -> float:
    result = _number_or_none(value, field)
    _require(result is not None, f"{field} must be a number")
    assert result is not None
    return result


def _positive(value: Any, field: str) -> float:
    numeric = _number(value, field)
    _require(numeric > 0, f"{field} must be finite and positive")
    return numeric


def _positive_or_none(value: Any, field: str) -> float | None:
    if value is None:
        return None
    return _positive(value, field)


def _nonnegative_or_none(value: Any, field: str) -> float | None:
    numeric = _number_or_none(value, field)
    if numeric is not None:
        _require(numeric >= 0, f"{field} must be finite and non-negative")
    return numeric


def _validate_supertrend(
    value: Any,
    direction: Any,
    ctx: str,
) -> None:
    _positive_or_none(value, f"{ctx}.supertrend")
    _require(
        direction is None or direction in {"UP", "DOWN"},
        f"{ctx}.supertrendDirection must be UP, DOWN, or null",
    )
    _require(
        (value is None) == (direction is None),
        f"{ctx}.supertrend and supertrendDirection must both be null or both present",
    )


def _finite_or_none(value: Any, field: str) -> float | None:
    return _number_or_none(value, field)


def _score_or_none(value: Any, field: str) -> float | None:
    numeric = _number_or_none(value, field)
    if numeric is not None:
        _require(0.0 <= numeric <= 100.0, f"{field} must be finite and within 0..100")
    return numeric


def _integer(value: Any, field: str) -> int:
    numeric = _number(value, field)
    _require(numeric == math.floor(numeric), f"{field} must be an integer")
    return int(numeric)


def _nearly_equal(left: float, right: float, message: str) -> None:
    _require(math.isfinite(left) and math.isfinite(right) and abs(left - right) <= 1e-6, message)


def _scores_equal(left: float | None, right: float | None, message: str) -> None:
    if left is None or right is None:
        _require(left is None and right is None, message)
        return
    _nearly_equal(left, right, message)


def _require_open_or_closed(value: Any, field: str) -> None:
    _require(value in {"OPEN", "CLOSED", "PENDING_ENTRY"}, f"{field} must be OPEN, CLOSED, or PENDING_ENTRY")


def _validate_mapping_stats(mapping: Any, field: str) -> None:
    _require(isinstance(mapping, dict), f"{field} must be an object when present")
    for key in ("total", "verified", "failed", "failureRate", "lastRetryableCount"):
        _require(key in mapping, f"{field}.{key} is required")
    total = _integer(mapping["total"], f"{field}.total")
    verified = _integer(mapping["verified"], f"{field}.verified")
    failed = _integer(mapping["failed"], f"{field}.failed")
    retryable = _integer(mapping["lastRetryableCount"], f"{field}.lastRetryableCount")
    failure_rate = _number(mapping["failureRate"], f"{field}.failureRate")
    _require(total >= 0 and verified >= 0 and failed >= 0 and retryable >= 0, f"{field} counts must be non-negative")
    _require(verified <= total and failed <= total and retryable <= total, f"{field} counts exceed total")
    _require(0.0 <= failure_rate <= 1.0, f"{field}.failureRate must be within 0..1")
    if total == 0:
        _require(failure_rate == 0.0, f"{field}.failureRate must be 0 when total is 0")
    else:
        _nearly_equal(failure_rate, failed / total, f"{field}.failureRate does not match failed/total")


def _validate_weekly(
    weekly: Any,
    expected_columns: Sequence[str],
    ctx: str,
    *,
    stock_columns: bool,
) -> None:
    _require(isinstance(weekly, dict), f"{ctx} must not be null")
    columns = weekly.get("columns")
    rows = weekly.get("rows")
    _require(columns == list(expected_columns), f"{ctx}.columns do not match contract")
    _require(isinstance(rows, list) and len(rows) > 0, f"{ctx}.rows must not be empty")
    previous_date: date | None = None
    momentum_index = 9 if stock_columns else 3
    for row in rows:
        _require(isinstance(row, list) and len(row) == len(expected_columns), f"{ctx} row width mismatch")
        current_date = _date_text(row[0], f"{ctx}.date")
        if previous_date is not None:
            _require(current_date > previous_date, f"{ctx} dates must be strictly ascending")
        previous_date = current_date
        price = _positive(row[1], f"{ctx}.price")
        _positive_or_none(row[6] if stock_columns else row[2], f"{ctx}.ema50")
        if stock_columns:
            open_price = _positive(row[2], f"{ctx}.open")
            high_price = _positive(row[3], f"{ctx}.high")
            low_price = _positive(row[4], f"{ctx}.low")
            close_price = _positive(row[5], f"{ctx}.close")
            _require(
                high_price >= max(open_price, low_price, close_price) - 1e-6,
                f"{ctx}.high must be >= max(open, low, close)",
            )
            _require(
                low_price <= min(open_price, high_price, close_price) + 1e-6,
                f"{ctx}.low must be <= min(open, high, close)",
            )
            _nearly_equal(price, close_price, f"{ctx}.price must equal close")
            volume = _number_or_none(row[7], f"{ctx}.volume")
            if volume is not None:
                _require(volume >= 0, f"{ctx}.volume must be finite and non-negative")
            _nonnegative_or_none(row[8], f"{ctx}.volumeEma50")
            _positive_or_none(row[10], f"{ctx}.ema50High")
            _positive_or_none(row[11], f"{ctx}.ema50Low")
            _validate_supertrend(row[12], row[13], ctx)
        _score_or_none(row[momentum_index], f"{ctx}.momentumScore")


def _validate_indicator_metadata(metadata: Any, ctx: str) -> None:
    _require(isinstance(metadata, dict), f"{ctx} must be an object")
    _require(
        _integer(metadata.get("emaPeriod"), f"{ctx}.emaPeriod") == EMA_PERIOD,
        f"{ctx}.emaPeriod must be {EMA_PERIOD}",
    )
    _require(
        _integer(metadata.get("supertrendAtrPeriod"), f"{ctx}.supertrendAtrPeriod")
        == SUPERTREND_ATR_PERIOD,
        f"{ctx}.supertrendAtrPeriod must be {SUPERTREND_ATR_PERIOD}",
    )
    _nearly_equal(
        _number(metadata.get("supertrendMultiplier"), f"{ctx}.supertrendMultiplier"),
        SUPERTREND_MULTIPLIER,
        f"{ctx}.supertrendMultiplier must be {SUPERTREND_MULTIPLIER}",
    )
    _require(
        metadata.get("supertrendDirectionValues") == [TREND_UP, TREND_DOWN],
        f"{ctx}.supertrendDirectionValues must be [{TREND_UP!r}, {TREND_DOWN!r}]",
    )


def _validate_applied_overrides(applied_overrides: Any, ctx: str) -> None:
    _require(isinstance(applied_overrides, list), f"{ctx} must be an array")
    for index, item in enumerate(applied_overrides):
        item_ctx = f"{ctx}[{index}]"
        _require(isinstance(item, dict), f"{item_ctx} must be an object")
        _nonblank(item.get("id"), f"{item_ctx}.id")
        _positive(item.get("priceFactor"), f"{item_ctx}.priceFactor")
        _positive(item.get("volumeFactor"), f"{item_ctx}.volumeFactor")
        affected_bars = _integer(item.get("affectedBars"), f"{item_ctx}.affectedBars")
        _require(affected_bars >= 0, f"{item_ctx}.affectedBars must be non-negative")
        first_date = item.get("firstAffectedDate")
        last_date = item.get("lastAffectedDate")
        if affected_bars == 0:
            _require(
                first_date is None and last_date is None,
                f"{item_ctx} zero affected bars require null affected dates",
            )
        else:
            first_parsed = _date_text(first_date, f"{item_ctx}.firstAffectedDate")
            last_parsed = _date_text(last_date, f"{item_ctx}.lastAffectedDate")
            _require(
                first_parsed <= last_parsed,
                f"{item_ctx}.firstAffectedDate must be on or before lastAffectedDate",
            )


def _validate_applied_split_adjustments(adjustments: Any, ctx: str) -> None:
    _require(isinstance(adjustments, list), f"{ctx} must be an array")
    for index, item in enumerate(adjustments):
        item_ctx = f"{ctx}[{index}]"
        _require(isinstance(item, dict), f"{item_ctx} must be an object")
        _date_text(item.get("eventDate"), f"{item_ctx}.eventDate")
        _date_text(item.get("boundaryDate"), f"{item_ctx}.boundaryDate")
        _positive(item.get("splitRatio"), f"{item_ctx}.splitRatio")
        _positive(item.get("observedCloseRatio"), f"{item_ctx}.observedCloseRatio")
        _finite_or_none(item.get("observedAdjCloseRatio"), f"{item_ctx}.observedAdjCloseRatio")
        _nonblank(item.get("symbol"), f"{item_ctx}.symbol")
        source = item.get("source")
        _require(
            source in ("Yahoo Stock Splits", "Screener weekly close correlation"),
            f"{item_ctx}.source is unsupported",
        )
        if source == "Screener weekly close correlation":
            evidence = item.get("screenerEvidence")
            _require(isinstance(evidence, dict), f"{item_ctx}.screenerEvidence must be an object")
            weeks = evidence.get("weeks")
            _require(isinstance(weeks, list), f"{item_ctx}.screenerEvidence.weeks must be an array")
            parsed_weeks = [
                _date_text(day, f"{item_ctx}.screenerEvidence.weeks[{week_index}]")
                for week_index, day in enumerate(weeks)
            ]
            _require(
                len(parsed_weeks) == 6 and all(
                    (right - left).days == 7
                    for left, right in zip(parsed_weeks, parsed_weeks[1:])
                ),
                f"{item_ctx}.screenerEvidence.weeks must contain consecutive pre/post weeks",
            )
            _positive(
                evidence.get("preScreenerToYfinanceMedian"),
                f"{item_ctx}.screenerEvidence.preScreenerToYfinanceMedian",
            )
            _positive(
                evidence.get("postScreenerToYfinanceMedian"),
                f"{item_ctx}.screenerEvidence.postScreenerToYfinanceMedian",
            )
        affected_bars = _integer(item.get("affectedBars"), f"{item_ctx}.affectedBars")
        _require(affected_bars > 0, f"{item_ctx}.affectedBars must be positive")
        first_date = _date_text(item.get("firstAffectedDate"), f"{item_ctx}.firstAffectedDate")
        last_date = _date_text(item.get("lastAffectedDate"), f"{item_ctx}.lastAffectedDate")
        _require(first_date <= last_date, f"{item_ctx} affected dates are out of order")
        _require(
            item.get("adjustment") == "divide_pre_event_ohlc_and_volume",
            f"{item_ctx}.adjustment is unsupported",
        )


def _validate_stock_entity(entity: Any, ctx: str, expected_id: str, *, type_name: str) -> None:
    _require(isinstance(entity, dict), f"{ctx} must not be null")
    if type_name == "stock":
        _require(entity.get("type") == "stock", f"{ctx}.type must be 'stock'")
        _require(entity.get("screenerCompanyId") == expected_id, f"{ctx}.screenerCompanyId mismatch")
        _require(entity.get("id") == f"stock:{expected_id}", f"{ctx}.id mismatch")
        _nonblank(entity.get("companyCode"), f"{ctx}.companyCode")
        _nonblank(entity.get("companyName"), f"{ctx}.companyName")
        _nonblank(entity.get("screenerCompanyLink"), f"{ctx}.screenerCompanyLink")
        _finite_or_none(entity.get("marketCap"), f"{ctx}.marketCap")
        _finite_or_none(entity.get("peRatio"), f"{ctx}.peRatio")
        quality_warnings = entity.get("dataQualityWarnings", [])
        _require(
            isinstance(quality_warnings, list)
            and all(isinstance(item, str) and item.strip() for item in quality_warnings),
            f"{ctx}.dataQualityWarnings must be an array of non-empty strings",
        )
    else:
        _require(entity.get("type") == "index", f"{ctx}.type must be 'index'")
        _require(entity.get("indexId") == expected_id, f"{ctx}.indexId mismatch")
        _require(entity.get("id") == f"index:{expected_id}", f"{ctx}.id mismatch")
        _nonblank(entity.get("name"), f"{ctx}.name")
        _nonblank(entity.get("screenerCompanyId"), f"{ctx}.screenerCompanyId")
        _nonblank(entity.get("screenerCompanyLink"), f"{ctx}.screenerCompanyLink")


def _validate_stock_daily_document(daily_document: Any, ctx: str, expected_id: str) -> None:
    _require(isinstance(daily_document, dict), f"{ctx} must not be null")
    _require(
        daily_document.get("schemaVersion") == SCHEMA_VERSION,
        f"{ctx}.schemaVersion must be {SCHEMA_VERSION}",
    )
    _nonblank(daily_document.get("generatedAt"), f"{ctx}.generatedAt")
    as_of_week = _date_text(daily_document.get("asOfWeek"), f"{ctx}.asOfWeek")
    _validate_stock_entity(daily_document.get("entity"), f"{ctx}.entity", expected_id, type_name="stock")
    _require(
        daily_document.get("priceSource") == PRICE_SOURCE,
        f"{ctx}.priceSource must be {PRICE_SOURCE!r}",
    )
    _require(
        daily_document.get("adjustmentMode") == ADJUSTMENT_MODE,
        f"{ctx}.adjustmentMode must be {ADJUSTMENT_MODE!r}",
    )
    _require(
        daily_document.get("generatedBy") == GENERATED_BY,
        f"{ctx}.generatedBy must be {GENERATED_BY!r}",
    )
    _nonblank(daily_document.get("selectedSymbol"), f"{ctx}.selectedSymbol")
    _require(
        daily_document.get("selectedExchange") in {"NSE", "BSE"},
        f"{ctx}.selectedExchange must be NSE or BSE",
    )
    _validate_applied_overrides(daily_document.get("appliedOverrides"), f"{ctx}.appliedOverrides")
    if "appliedSplitAdjustments" in daily_document:
        _validate_applied_split_adjustments(
            daily_document["appliedSplitAdjustments"],
            f"{ctx}.appliedSplitAdjustments",
        )
    _validate_indicator_metadata(daily_document.get("indicatorMetadata"), f"{ctx}.indicatorMetadata")

    daily = daily_document.get("daily")
    _require(isinstance(daily, dict), f"{ctx}.daily must not be null")
    _require(
        daily.get("columns") == list(STOCK_DAILY_COLUMNS),
        f"{ctx}.daily.columns do not match contract",
    )
    rows = daily.get("rows")
    _require(isinstance(rows, list) and len(rows) > 0, f"{ctx}.daily.rows must not be empty")
    previous_date: date | None = None
    for row in rows:
        _require(
            isinstance(row, list) and len(row) == len(STOCK_DAILY_COLUMNS),
            f"{ctx}.daily row width mismatch",
        )
        current_date = _date_text(row[0], f"{ctx}.daily.date")
        _require(current_date <= as_of_week, f"{ctx}.daily.date must be on or before asOfWeek")
        if previous_date is not None:
            _require(current_date > previous_date, f"{ctx}.daily dates must be strictly ascending")
        previous_date = current_date
        open_price = _positive(row[1], f"{ctx}.daily.open")
        high_price = _positive(row[2], f"{ctx}.daily.high")
        low_price = _positive(row[3], f"{ctx}.daily.low")
        close_price = _positive(row[4], f"{ctx}.daily.close")
        _require(
            high_price >= max(open_price, low_price, close_price) - 1e-6,
            f"{ctx}.daily.high must be >= max(open, low, close)",
        )
        _require(
            low_price <= min(open_price, high_price, close_price) + 1e-6,
            f"{ctx}.daily.low must be <= min(open, high, close)",
        )
        volume = _number(row[5], f"{ctx}.daily.volume")
        _require(volume >= 0, f"{ctx}.daily.volume must be non-negative")
        _positive_or_none(row[6], f"{ctx}.daily.ema50High")
        _positive_or_none(row[7], f"{ctx}.daily.ema50Low")
        _positive_or_none(row[8], f"{ctx}.daily.ema50")
        _validate_supertrend(row[9], row[10], f"{ctx}.daily")


def _validate_quarterly(quarterly: Any, ctx: str) -> None:
    _require(isinstance(quarterly, dict), f"{ctx} must not be null")
    _require(quarterly.get("columns") == list(QUARTERLY_COLUMNS), f"{ctx}.columns do not match contract")
    rows = quarterly.get("rows")
    _require(isinstance(rows, list), f"{ctx}.rows must be an array")
    previous_date: date | None = None
    for row in rows:
        _require(isinstance(row, list) and len(row) == len(QUARTERLY_COLUMNS), f"{ctx} row width mismatch")
        current_date = _date_text(row[0], f"{ctx}.date")
        if previous_date is not None:
            _require(current_date > previous_date, f"{ctx} dates must be strictly ascending")
        previous_date = current_date
        for index in range(1, 17):
            field = f"{ctx}.{QUARTERLY_COLUMNS[index]}"
            if 12 <= index <= 16:
                _score_or_none(row[index], field)
            else:
                _finite_or_none(row[index], field)
        prior_count = _integer(row[17], f"{ctx}.priorQuarterCount")
        _require(prior_count >= 0, f"{ctx}.priorQuarterCount must be non-negative")


def _validate_peaks(peaks: Any, ctx: str) -> None:
    _require(isinstance(peaks, list), f"{ctx} must be an array")
    for peak in peaks:
        _require(isinstance(peak, dict), f"{ctx} contains null")
        peak_date = _date_text(peak.get("peakDate"), f"{ctx}.peakDate")
        _positive(peak.get("peakPrice"), f"{ctx}.peakPrice")
        status = peak.get("status")
        _require(status in {"BROKEN", "UNBROKEN"}, f"{ctx}.status must be BROKEN or UNBROKEN")
        if status == "BROKEN":
            breakout_date = _date_text(peak.get("breakoutDate"), f"{ctx}.breakoutDate")
            _require(breakout_date > peak_date, f"{ctx}.breakoutDate must be after peakDate")
        else:
            _require(peak.get("breakoutDate") is None, f"{ctx}.breakoutDate must be null when UNBROKEN")


def _validate_detail_breakouts(breakouts: Any, ctx: str) -> None:
    _require(isinstance(breakouts, list), f"{ctx} must be an array")
    for event in breakouts:
        _require(isinstance(event, dict), f"{ctx} contains null")
        event_ctx = f"{ctx}[{event.get('eventId')}]"
        _nonblank(event.get("eventId"), f"{event_ctx}.eventId")
        peak_date = _date_text(event.get("peakDate"), f"{event_ctx}.peakDate")
        _positive(event.get("peakPrice"), f"{event_ctx}.peakPrice")
        breakout_date = _date_text(event.get("breakoutDate"), f"{event_ctx}.breakoutDate")
        _require(breakout_date > peak_date, f"{event_ctx}.breakoutDate must be after peakDate")
        if event.get("entryDate") is not None:
            _date_text(event.get("entryDate"), f"{event_ctx}.entryDate")
        status = event.get("status")
        _require_open_or_closed(status, f"{event_ctx}.status")
        if status == "PENDING_ENTRY":
            _require(event.get("entryDate") is None, f"{event_ctx}.entryDate must be null for PENDING_ENTRY")
            _require(event.get("entryPrice") is None, f"{event_ctx}.entryPrice must be null for PENDING_ENTRY")
            _require(event.get("exitDate") is None, f"{event_ctx}.exitDate must be null for PENDING_ENTRY")
            _require(event.get("exitPrice") is None, f"{event_ctx}.exitPrice must be null for PENDING_ENTRY")
            _require(event.get("holdWeeks") is None, f"{event_ctx}.holdWeeks must be null for PENDING_ENTRY")
            _require(event.get("returnPct") is None, f"{event_ctx}.returnPct must be null for PENDING_ENTRY")
        else:
            _positive(event.get("entryPrice"), f"{event_ctx}.entryPrice")
            _date_text(event.get("exitDate"), f"{event_ctx}.exitDate")
            _positive(event.get("exitPrice"), f"{event_ctx}.exitPrice")
            hold = _integer(event.get("holdWeeks"), f"{event_ctx}.holdWeeks")
            _require(hold >= 0, f"{event_ctx}.holdWeeks must be non-negative")
            _number(event.get("returnPct"), f"{event_ctx}.returnPct")
        weeks = _integer(event.get("weeksToBreak"), f"{event_ctx}.weeksToBreak")
        _require(weeks > 0, f"{event_ctx}.weeksToBreak must be positive")
        _require(event.get("isLongTerm") == (weeks >= LONG_TERM_MIN_WEEKS), f"{event_ctx}.isLongTerm inconsistent with weeksToBreak")
        _require(isinstance(event.get("isAth"), bool), f"{event_ctx}.isAth must be boolean")
        _score_or_none(event.get("momentumScore"), f"{event_ctx}.momentumScore")
        _score_or_none(event.get("fundamentalsScore"), f"{event_ctx}.fundamentalsScore")
        if event.get("fundamentalsQuarter") is not None:
            _date_text(event.get("fundamentalsQuarter"), f"{event_ctx}.fundamentalsQuarter")


def _validate_stock_detail(detail: Any, ctx: str, expected_id: str) -> None:
    _require(isinstance(detail, dict), f"{ctx} must not be null")
    _require(
        detail.get("schemaVersion") == SCHEMA_VERSION,
        f"{ctx}.schemaVersion must be {SCHEMA_VERSION}",
    )
    _nonblank(detail.get("generatedAt"), f"{ctx}.generatedAt")
    _date_text(detail.get("asOfWeek"), f"{ctx}.asOfWeek")
    entity = detail.get("entity")
    _require(isinstance(entity, dict), f"{ctx}.entity must not be null")
    _require(entity.get("type") == "stock", f"{ctx}.entity.type must be 'stock'")
    _require(entity.get("screenerCompanyId") == expected_id, f"{ctx}.entity.screenerCompanyId mismatch")
    _require(entity.get("id") == f"stock:{expected_id}", f"{ctx}.entity.id mismatch")
    _nonblank(entity.get("companyCode"), f"{ctx}.entity.companyCode")
    _nonblank(entity.get("companyName"), f"{ctx}.entity.companyName")
    _nonblank(entity.get("screenerCompanyLink"), f"{ctx}.entity.screenerCompanyLink")
    _finite_or_none(entity.get("marketCap"), f"{ctx}.entity.marketCap")
    _finite_or_none(entity.get("peRatio"), f"{ctx}.entity.peRatio")
    quality_warnings = entity.get("dataQualityWarnings", [])
    _require(
        isinstance(quality_warnings, list)
        and all(isinstance(item, str) and item.strip() for item in quality_warnings),
        f"{ctx}.entity.dataQualityWarnings must be an array of non-empty strings",
    )
    _validate_weekly(detail.get("weekly"), STOCK_WEEKLY_COLUMNS, f"{ctx}.weekly", stock_columns=True)
    _validate_quarterly(detail.get("quarterly"), f"{ctx}.quarterly")
    _validate_peaks(detail.get("peaks"), f"{ctx}.peaks")
    _validate_detail_breakouts(detail.get("breakouts"), f"{ctx}.breakouts")
    _require(detail.get("priceSource") == PRICE_SOURCE, f"{ctx}.priceSource must be {PRICE_SOURCE!r}")
    _require(detail.get("adjustmentMode") == ADJUSTMENT_MODE, f"{ctx}.adjustmentMode must be {ADJUSTMENT_MODE!r}")
    _require(detail.get("generatedBy") == GENERATED_BY, f"{ctx}.generatedBy must be {GENERATED_BY!r}")
    _nonblank(detail.get("selectedSymbol"), f"{ctx}.selectedSymbol")
    _require(detail.get("selectedExchange") in {"NSE", "BSE"}, f"{ctx}.selectedExchange must be NSE or BSE")
    _validate_applied_overrides(detail.get("appliedOverrides"), f"{ctx}.appliedOverrides")
    if "appliedSplitAdjustments" in detail:
        _validate_applied_split_adjustments(
            detail["appliedSplitAdjustments"],
            f"{ctx}.appliedSplitAdjustments",
        )
    _validate_indicator_metadata(detail.get("indicatorMetadata"), f"{ctx}.indicatorMetadata")


def _validate_index_detail(detail: Any, ctx: str, expected_id: str) -> None:
    _require(isinstance(detail, dict), f"{ctx} must not be null")
    _require(
        detail.get("schemaVersion") == SCHEMA_VERSION,
        f"{ctx}.schemaVersion must be {SCHEMA_VERSION}",
    )
    _nonblank(detail.get("generatedAt"), f"{ctx}.generatedAt")
    _date_text(detail.get("asOfWeek"), f"{ctx}.asOfWeek")
    entity = detail.get("entity")
    _require(isinstance(entity, dict), f"{ctx}.entity must not be null")
    _require(entity.get("type") == "index", f"{ctx}.entity.type must be 'index'")
    _require(entity.get("indexId") == expected_id, f"{ctx}.entity.indexId mismatch")
    _require(entity.get("id") == f"index:{expected_id}", f"{ctx}.entity.id mismatch")
    _nonblank(entity.get("name"), f"{ctx}.entity.name")
    _nonblank(entity.get("screenerCompanyId"), f"{ctx}.entity.screenerCompanyId")
    _nonblank(entity.get("screenerCompanyLink"), f"{ctx}.entity.screenerCompanyLink")
    _validate_weekly(detail.get("weekly"), INDEX_WEEKLY_COLUMNS, f"{ctx}.weekly", stock_columns=False)
    _validate_peaks(detail.get("peaks"), f"{ctx}.peaks")
    _validate_detail_breakouts(detail.get("breakouts"), f"{ctx}.breakouts")
    _require(detail.get("priceSource") == INDEX_PRICE_SOURCE, f"{ctx}.priceSource must be {INDEX_PRICE_SOURCE!r}")
    _require(detail.get("generatedBy") == GENERATED_BY, f"{ctx}.generatedBy must be {GENERATED_BY!r}")


def _validate_summary_breakout_event(event: Any, ctx: str, as_of_week: date) -> bool:
    _require(isinstance(event, dict), f"{ctx} contains null")
    _nonblank(event.get("eventId"), f"{ctx}.eventId")
    _date_text(event.get("peakDate"), f"{ctx}.peakDate")
    _positive(event.get("peakPrice"), f"{ctx}.peakPrice")
    breakout_date = _date_text(event.get("breakoutDate"), f"{ctx}.breakoutDate")
    _require(breakout_date == as_of_week, f"{ctx} event must have breakoutDate == asOfWeek")
    if event.get("entryDate") is not None:
        _date_text(event.get("entryDate"), f"{ctx}.entryDate")
    status = event.get("status")
    _require_open_or_closed(status, f"{ctx}.status")
    if status == "PENDING_ENTRY":
        _require(event.get("entryDate") is None, f"{ctx}.entryDate must be null for PENDING_ENTRY")
        _require(event.get("entryPrice") is None, f"{ctx}.entryPrice must be null for PENDING_ENTRY")
        _require(event.get("exitDate") is None, f"{ctx}.exitDate must be null for PENDING_ENTRY")
        _require(event.get("exitPrice") is None, f"{ctx}.exitPrice must be null for PENDING_ENTRY")
        _require(event.get("holdWeeks") is None, f"{ctx}.holdWeeks must be null for PENDING_ENTRY")
        _require(event.get("returnPct") is None, f"{ctx}.returnPct must be null for PENDING_ENTRY")
    else:
        _positive(event.get("entryPrice"), f"{ctx}.entryPrice")
        _date_text(event.get("exitDate"), f"{ctx}.exitDate")
        _positive(event.get("exitPrice"), f"{ctx}.exitPrice")
        _require(_integer(event.get("holdWeeks"), f"{ctx}.holdWeeks") >= 0, f"{ctx}.holdWeeks must be non-negative")
        _number(event.get("returnPct"), f"{ctx}.returnPct")
    weeks = _integer(event.get("weeksToBreak"), f"{ctx}.weeksToBreak")
    _require(weeks > 0, f"{ctx}.weeksToBreak must be positive")
    _require(event.get("isLongTerm") == (weeks >= LONG_TERM_MIN_WEEKS), f"{ctx}.isLongTerm inconsistent with weeksToBreak")
    _require(isinstance(event.get("isAth"), bool), f"{ctx}.isAth must be boolean")
    _score_or_none(event.get("momentumScore"), f"{ctx}.momentumScore")
    _score_or_none(event.get("fundamentalsScore"), f"{ctx}.fundamentalsScore")
    return bool(event.get("isLongTerm"))


def _validate_stock_summary(dataset: AssembledDataset, as_of_week: date, stock: Any) -> None:
    _require(isinstance(stock, dict), "summary.stocks contains null")
    company_id = _nonblank(stock.get("screenerCompanyId"), "summary.stock.screenerCompanyId")
    ctx = f"summary.stock[{company_id}]"
    _require(stock.get("id") == f"stock:{company_id}", f"{ctx}.id must be stock:<screenerCompanyId>")
    _require(stock.get("type") == "stock", f"{ctx}.type must be 'stock'")
    _nonblank(stock.get("companyCode"), f"{ctx}.companyCode")
    _nonblank(stock.get("companyName"), f"{ctx}.companyName")
    _nonblank(stock.get("screenerCompanyLink"), f"{ctx}.screenerCompanyLink")
    _require(stock.get("detailFile") == f"details/stocks/{company_id}.json", f"{ctx}.detailFile does not match contract path")
    _require(stock.get("dailyFile") == f"daily/stocks/{company_id}.json", f"{ctx}.dailyFile does not match contract path")
    _finite_or_none(stock.get("marketCap"), f"{ctx}.marketCap")
    _finite_or_none(stock.get("peRatio"), f"{ctx}.peRatio")
    _date_text(stock.get("latestDate"), f"{ctx}.latestDate")
    _positive(stock.get("latestPrice"), f"{ctx}.latestPrice")
    _score_or_none(stock.get("latestMomentumScore"), f"{ctx}.latestMomentumScore")
    _score_or_none(stock.get("latestFundamentalsScore"), f"{ctx}.latestFundamentalsScore")
    long_term_count = _integer(stock.get("longTermBreakoutCount"), f"{ctx}.longTermBreakoutCount")
    open_count = _integer(stock.get("openTradeCount"), f"{ctx}.openTradeCount")
    _require(long_term_count >= 0 and open_count >= 0, f"{ctx} counts must be non-negative")
    this_week = stock.get("thisWeekBreakouts")
    _require(isinstance(this_week, list), f"{ctx}.thisWeekBreakouts must not be null")
    any_long_term = False
    for event in this_week:
        any_long_term = _validate_summary_breakout_event(event, f"{ctx}.thisWeekBreakouts", as_of_week) or any_long_term
    _require(stock.get("isLongTermBreakoutThisWeek") == any_long_term, f"{ctx}.isLongTermBreakoutThisWeek inconsistent with thisWeekBreakouts")

    detail = dataset.stock_details.get(company_id)
    _require(detail is not None, f"{ctx} detail document is missing")
    _validate_stock_detail(detail, f"{ctx} detail", company_id)
    entity = detail["entity"]
    _require(stock["id"] == entity["id"], f"{ctx} detail entity id mismatch")
    _require(stock["companyCode"] == entity["companyCode"], f"{ctx} detail companyCode mismatch")
    _require(stock["companyName"] == entity["companyName"], f"{ctx} detail companyName mismatch")
    _require(stock["screenerCompanyLink"] == entity["screenerCompanyLink"], f"{ctx} detail link mismatch")
    _require(stock.get("marketCap") == entity.get("marketCap"), f"{ctx} detail marketCap mismatch")
    _require(stock.get("peRatio") == entity.get("peRatio"), f"{ctx} detail peRatio mismatch")
    quality_warnings = stock.get("dataQualityWarnings", [])
    _require(
        isinstance(quality_warnings, list)
        and all(isinstance(item, str) and item.strip() for item in quality_warnings),
        f"{ctx}.dataQualityWarnings must be an array of non-empty strings",
    )
    _require(
        quality_warnings == entity.get("dataQualityWarnings", []),
        f"{ctx} detail data quality warnings mismatch",
    )

    daily_document = dataset.stock_daily_details.get(company_id)
    _require(daily_document is not None, f"{ctx} daily document is missing")
    _validate_stock_daily_document(daily_document, f"{ctx} daily", company_id)
    _require(
        daily_document["asOfWeek"] == as_of_week.isoformat(),
        f"{ctx} daily asOfWeek does not match summary",
    )
    _require(
        daily_document["generatedAt"] == detail["generatedAt"],
        f"{ctx} daily generatedAt does not match detail",
    )
    _require(daily_document["entity"] == entity, f"{ctx} daily entity does not match detail entity")
    _require(
        daily_document["selectedSymbol"] == detail["selectedSymbol"],
        f"{ctx} daily selectedSymbol does not match detail",
    )
    _require(
        daily_document["selectedExchange"] == detail["selectedExchange"],
        f"{ctx} daily selectedExchange does not match detail",
    )
    _require(
        daily_document["appliedOverrides"] == detail["appliedOverrides"],
        f"{ctx} daily appliedOverrides do not match detail",
    )
    _require(
        daily_document.get("appliedSplitAdjustments", [])
        == detail.get("appliedSplitAdjustments", []),
        f"{ctx} daily appliedSplitAdjustments do not match detail",
    )

    weekly = detail["weekly"]
    rows = weekly["rows"]
    columns = weekly["columns"]
    last_row = rows[-1]
    momentum_index = columns.index("momentumScore")
    _require(stock["latestDate"] == last_row[0], f"{ctx} latestDate does not match last weekly row")
    _nearly_equal(_positive(stock["latestPrice"], f"{ctx}.latestPrice"), _number(last_row[1], f"{ctx} last weekly price"), f"{ctx} latestPrice does not match last weekly row")
    _scores_equal(stock.get("latestMomentumScore"), _number_or_none(last_row[momentum_index], f"{ctx} last momentum"), f"{ctx} latestMomentumScore does not match last weekly row")

    detail_breakouts = detail["breakouts"]
    expected_long_term = sum(1 for event in detail_breakouts if event.get("isLongTerm"))
    expected_open = sum(1 for event in detail_breakouts if event.get("isLongTerm") and event.get("status") == "OPEN")
    _require(long_term_count == expected_long_term, f"{ctx} longTermBreakoutCount does not match detail breakouts")
    _require(open_count == expected_open, f"{ctx} openTradeCount does not match detail breakouts")
    quarterly_rows = detail["quarterly"]["rows"]
    expected_latest_fundamentals = quarterly_rows[-1][16] if quarterly_rows else None
    _scores_equal(
        stock.get("latestFundamentalsScore"),
        expected_latest_fundamentals,
        f"{ctx} latestFundamentalsScore does not match last quarterly row",
    )
    detail_this_week_ids = {
        event["eventId"] for event in detail_breakouts if event.get("breakoutDate") == as_of_week.isoformat()
    }
    summary_this_week_ids = {event["eventId"] for event in this_week}
    _require(detail_this_week_ids == summary_this_week_ids, f"{ctx} thisWeekBreakouts do not match detail this-week breakouts")


def _validate_index_summary(dataset: AssembledDataset, as_of_week: date, index: Any) -> None:
    _require(isinstance(index, dict), "summary.indices contains null")
    index_id = _nonblank(index.get("indexId"), "summary.index.indexId")
    ctx = f"summary.index[{index_id}]"
    _require(index.get("id") == f"index:{index_id}", f"{ctx}.id must be index:<indexId>")
    _require(index.get("type") == "index", f"{ctx}.type must be 'index'")
    _nonblank(index.get("name"), f"{ctx}.name")
    _nonblank(index.get("screenerCompanyId"), f"{ctx}.screenerCompanyId")
    _nonblank(index.get("screenerCompanyLink"), f"{ctx}.screenerCompanyLink")
    _require(index.get("detailFile") == f"details/indices/{index_id}.json", f"{ctx}.detailFile does not match contract path")
    _date_text(index.get("latestDate"), f"{ctx}.latestDate")
    _positive(index.get("latestPrice"), f"{ctx}.latestPrice")
    _score_or_none(index.get("latestMomentumScore"), f"{ctx}.latestMomentumScore")
    breakout_count = _integer(index.get("breakoutCount"), f"{ctx}.breakoutCount")
    _require(breakout_count >= 0, f"{ctx}.breakoutCount must be non-negative")

    detail = dataset.index_details.get(index_id)
    _require(detail is not None, f"{ctx} detail document is missing")
    _validate_index_detail(detail, f"{ctx} detail", index_id)
    entity = detail["entity"]
    _require(index["id"] == entity["id"], f"{ctx} detail entity id mismatch")
    _require(index["name"] == entity["name"], f"{ctx} detail name mismatch")
    _require(index["screenerCompanyId"] == entity["screenerCompanyId"], f"{ctx} detail screenerCompanyId mismatch")
    _require(index["screenerCompanyLink"] == entity["screenerCompanyLink"], f"{ctx} detail link mismatch")
    last_row = detail["weekly"]["rows"][-1]
    _require(index["latestDate"] == last_row[0], f"{ctx} latestDate does not match last weekly row")
    _nearly_equal(_positive(index["latestPrice"], f"{ctx}.latestPrice"), _number(last_row[1], f"{ctx} last weekly price"), f"{ctx} latestPrice does not match last weekly row")
    _scores_equal(index.get("latestMomentumScore"), _number_or_none(last_row[3], f"{ctx} last momentum"), f"{ctx} latestMomentumScore does not match last weekly row")
    detail_breakouts = detail["breakouts"]
    _require(breakout_count == len(detail_breakouts), f"{ctx} breakoutCount does not match detail breakouts")
    is_this_week = any(event.get("breakoutDate") == as_of_week.isoformat() for event in detail_breakouts)
    _require(index.get("isBreakoutThisWeek") == is_this_week, f"{ctx} isBreakoutThisWeek does not match detail breakouts")


def _validate_flat_breakouts(dataset: AssembledDataset, summary: dict[str, Any]) -> None:
    breakouts = dataset.breakouts
    _require(isinstance(breakouts, dict), "breakouts document must not be null")
    _require(
        breakouts.get("schemaVersion") == SCHEMA_VERSION,
        f"breakouts.schemaVersion must be {SCHEMA_VERSION}",
    )
    _nonblank(breakouts.get("generatedAt"), "breakouts.generatedAt")
    _require(breakouts.get("generatedAt") == summary.get("generatedAt"), "breakouts.generatedAt must match summary.generatedAt")
    _require(breakouts.get("asOfWeek") == summary.get("asOfWeek"), "breakouts.asOfWeek must match summary.asOfWeek")
    _require(breakouts.get("priceSource") == PRICE_SOURCE, f"breakouts.priceSource must be {PRICE_SOURCE!r}")
    _require(breakouts.get("indexPriceSource") == INDEX_PRICE_SOURCE, f"breakouts.indexPriceSource must be {INDEX_PRICE_SOURCE!r}")
    _require(breakouts.get("adjustmentMode") == ADJUSTMENT_MODE, f"breakouts.adjustmentMode must be {ADJUSTMENT_MODE!r}")
    _require(breakouts.get("generatedBy") == GENERATED_BY, f"breakouts.generatedBy must be {GENERATED_BY!r}")
    events = breakouts.get("breakouts")
    _require(isinstance(events, list), "breakouts.breakouts must be an array")
    for event in events:
        _require(isinstance(event, dict), "breakouts.breakouts contains null")
        event_ctx = f"breakouts[{event.get('eventId')}]"
        _nonblank(event.get("eventId"), f"{event_ctx}.eventId")
        _nonblank(event.get("screenerCompanyId"), f"{event_ctx}.screenerCompanyId")
        _nonblank(event.get("companyCode"), f"{event_ctx}.companyCode")
        _nonblank(event.get("companyName"), f"{event_ctx}.companyName")
        _finite_or_none(event.get("marketCap"), f"{event_ctx}.marketCap")
        peak_date = _date_text(event.get("peakDate"), f"{event_ctx}.peakDate")
        _positive(event.get("peakPrice"), f"{event_ctx}.peakPrice")
        breakout_date = _date_text(event.get("breakoutDate"), f"{event_ctx}.breakoutDate")
        _require(_integer(event.get("breakoutYear"), f"{event_ctx}.breakoutYear") == breakout_date.year, f"{event_ctx}.breakoutYear mismatch")
        _require(breakout_date > peak_date, f"{event_ctx}.breakoutDate must be after peakDate")
        if event.get("entryDate") is not None:
            _date_text(event.get("entryDate"), f"{event_ctx}.entryDate")
        status = event.get("status")
        _require_open_or_closed(status, f"{event_ctx}.status")
        if status == "PENDING_ENTRY":
            _require(event.get("entryDate") is None, f"{event_ctx}.entryDate must be null for PENDING_ENTRY")
            _require(event.get("entryPrice") is None, f"{event_ctx}.entryPrice must be null for PENDING_ENTRY")
            _require(event.get("exitDate") is None, f"{event_ctx}.exitDate must be null for PENDING_ENTRY")
            _require(event.get("exitPrice") is None, f"{event_ctx}.exitPrice must be null for PENDING_ENTRY")
            _require(event.get("holdWeeks") is None, f"{event_ctx}.holdWeeks must be null for PENDING_ENTRY")
            _require(event.get("returnPct") is None, f"{event_ctx}.returnPct must be null for PENDING_ENTRY")
        else:
            _positive(event.get("entryPrice"), f"{event_ctx}.entryPrice")
            _date_text(event.get("exitDate"), f"{event_ctx}.exitDate")
            _positive(event.get("exitPrice"), f"{event_ctx}.exitPrice")
            _require(_integer(event.get("holdWeeks"), f"{event_ctx}.holdWeeks") >= 0, f"{event_ctx}.holdWeeks must be non-negative")
            _number(event.get("returnPct"), f"{event_ctx}.returnPct")
        weeks = _integer(event.get("weeksToBreak"), f"{event_ctx}.weeksToBreak")
        _require(weeks > 0, f"{event_ctx}.weeksToBreak must be positive")
        _require(event.get("isLongTerm") == (weeks >= LONG_TERM_MIN_WEEKS), f"{event_ctx}.isLongTerm inconsistent with weeksToBreak")
        _require(isinstance(event.get("isAth"), bool), f"{event_ctx}.isAth must be boolean")
        _number(event.get("returnPct"), f"{event_ctx}.returnPct")
        _score_or_none(event.get("momentumScore"), f"{event_ctx}.momentumScore")
        _score_or_none(event.get("fundamentalsScore"), f"{event_ctx}.fundamentalsScore")
        if event.get("fundamentalsQuarter") is not None:
            _date_text(event.get("fundamentalsQuarter"), f"{event_ctx}.fundamentalsQuarter")
        _score_or_none(event.get("salesDurability"), f"{event_ctx}.salesDurability")
        _score_or_none(event.get("netProfitDurability"), f"{event_ctx}.netProfitDurability")

    detail_event_ids = {
        event["eventId"]
        for detail in dataset.stock_details.values()
        for event in detail.get("breakouts", [])
    }
    flat_event_ids = {event["eventId"] for event in events}
    _require(
        detail_event_ids == flat_event_ids,
        "breakouts.json must include every stock breakout from detail documents (short-term and long-term)",
    )


def validate_dataset(dataset: AssembledDataset) -> None:
    _require(dataset is not None, "dataset must not be null")
    summary = dataset.summary
    _require(isinstance(summary, dict), "summary must not be null")
    _require(
        summary.get("schemaVersion") == SCHEMA_VERSION,
        f"summary.schemaVersion must be {SCHEMA_VERSION}",
    )
    _nonblank(summary.get("generatedAt"), "summary.generatedAt")
    _require(summary.get("priceSource") == PRICE_SOURCE, f"summary.priceSource must be {PRICE_SOURCE!r}")
    _require(summary.get("indexPriceSource") == INDEX_PRICE_SOURCE, f"summary.indexPriceSource must be {INDEX_PRICE_SOURCE!r}")
    _require(summary.get("adjustmentMode") == ADJUSTMENT_MODE, f"summary.adjustmentMode must be {ADJUSTMENT_MODE!r}")
    _require(summary.get("generatedBy") == GENERATED_BY, f"summary.generatedBy must be {GENERATED_BY!r}")
    as_of_week = _date_text(summary.get("asOfWeek"), "summary.asOfWeek")
    weekly_dates = summary.get("weeklyDates")
    _require(isinstance(weekly_dates, list) and len(weekly_dates) > 0, "summary.weeklyDates must not be empty")
    previous_weekly_date: date | None = None
    last_weekly_date: date | None = None
    for value in weekly_dates:
        current = _date_text(value, "summary.weeklyDates")
        if previous_weekly_date is not None:
            _require(current > previous_weekly_date, "summary.weeklyDates must be strictly ascending")
        previous_weekly_date = current
        last_weekly_date = current
    _require(last_weekly_date == as_of_week, "summary.weeklyDates must end at asOfWeek")
    benchmark = summary.get("benchmark")
    _require(isinstance(benchmark, dict), "summary.benchmark must not be null")
    _nonblank(benchmark.get("id"), "summary.benchmark.id")
    _nonblank(benchmark.get("name"), "summary.benchmark.name")
    _nonblank(benchmark.get("screenerCompanyId"), "summary.benchmark.screenerCompanyId")
    stocks = summary.get("stocks")
    indices = summary.get("indices")
    _require(isinstance(stocks, list), "summary.stocks must be an array")
    _require(isinstance(indices, list), "summary.indices must be an array")
    _require(summary.get("totalStocks") == len(stocks), "summary.totalStocks must equal stocks array length")
    _require(summary.get("totalIndices") == len(indices), "summary.totalIndices must equal indices array length")
    data_quality = summary.get("dataQuality")
    _require(isinstance(data_quality, dict), "summary.dataQuality must not be null")
    missing_fundamentals = _integer(
        data_quality.get("stocksWithMissingFundamentals"),
        "summary.dataQuality.stocksWithMissingFundamentals",
    )
    _require(missing_fundamentals >= 0, "summary.dataQuality.stocksWithMissingFundamentals must be non-negative")
    skipped = data_quality.get("skippedStocks")
    _require(isinstance(skipped, list), "summary.dataQuality.skippedStocks must be an array")
    for item in skipped:
        _require(isinstance(item, dict), "summary.dataQuality.skippedStocks contains null")
        _nonblank(item.get("screenerCompanyId"), "skippedStock.screenerCompanyId")
        _nonblank(item.get("companyCode"), "skippedStock.companyCode")
        _nonblank(item.get("reason"), "skippedStock.reason")
    if "mapping" in data_quality:
        _validate_mapping_stats(data_quality["mapping"], "summary.dataQuality.mapping")

    seen_stock_ids: set[str] = set()
    for stock in stocks:
        _require(isinstance(stock, dict), "summary.stocks contains null")
        company_id = _nonblank(stock.get("screenerCompanyId"), "summary.stock.screenerCompanyId")
        _require(company_id not in seen_stock_ids, f"Duplicate stock summary id: {company_id}")
        seen_stock_ids.add(company_id)
        _validate_stock_summary(dataset, as_of_week, stock)

    seen_index_ids: set[str] = set()
    for index in indices:
        _require(isinstance(index, dict), "summary.indices contains null")
        index_id = _nonblank(index.get("indexId"), "summary.index.indexId")
        _require(index_id not in seen_index_ids, f"Duplicate index summary id: {index_id}")
        seen_index_ids.add(index_id)
        _validate_index_summary(dataset, as_of_week, index)

    _validate_flat_breakouts(dataset, summary)

    try:
        json.dumps(summary, allow_nan=False)
        json.dumps(dataset.breakouts, allow_nan=False)
        for detail in dataset.stock_details.values():
            json.dumps(detail, allow_nan=False)
        for daily_detail in dataset.stock_daily_details.values():
            json.dumps(daily_detail, allow_nan=False)
        for detail in dataset.index_details.values():
            json.dumps(detail, allow_nan=False)
    except (TypeError, ValueError) as exc:
        raise DatasetValidationError(f"Dataset is not safely JSON serializable: {exc}") from exc


def validate_output_directory(output_dir: str | Path) -> None:
    from .dataset import load_dataset

    root = Path(output_dir)
    try:
        dataset = load_dataset(root)
    except (OSError, json.JSONDecodeError, KeyError) as exc:
        raise DatasetValidationError(f"Unable to load dataset from {root}: {exc}") from exc
    validate_dataset(dataset)
