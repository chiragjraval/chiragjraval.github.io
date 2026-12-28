"""Conservative corporate-action scale corrections for Yahoo histories."""

from __future__ import annotations

import math
from bisect import bisect_left
from dataclasses import dataclass, replace
from datetime import date
from statistics import median
from typing import Sequence

from .models import DailyBar, WeeklyPricePoint
from .timeutils import week_stamp_friday

_PRICE_GAP_TOLERANCE = 0.12
_EVENT_WINDOW_DAYS = 5
_CORROBORATION_EVENT_WINDOW_DAYS = 30
_MIN_PRICE_SCALE_RATIO = 1.5
_MIN_CORROBORATION_WEEKS = 3


@dataclass(frozen=True)
class SplitAdjustmentResult:
    bars: tuple[DailyBar, ...]
    audit: tuple[dict[str, object], ...]
    warnings: tuple[str, ...]


def apply_yahoo_split_adjustments(
    bars: Sequence[DailyBar],
    split_events: Sequence[tuple[date, float]],
    *,
    symbol: str,
    overridden_ex_dates: Sequence[date] = (),
) -> SplitAdjustmentResult:
    """Adjust only when a Yahoo split event aligns with a clear OHLC scale boundary."""
    ordered = tuple(sorted(bars, key=lambda bar: bar.date))
    if not ordered or not split_events:
        return SplitAdjustmentResult(ordered, (), ())

    skipped_dates = set(overridden_ex_dates)
    adjusted_dates: dict[date, float] = {}
    used_boundary_dates: set[date] = set()
    audit: list[dict[str, object]] = []
    warnings: list[str] = []

    for event_date, split_ratio in sorted(split_events, key=lambda item: item[0]):
        if event_date in skipped_dates:
            continue

        candidates: list[tuple[int, float, float | None]] = []
        for index in range(1, len(ordered)):
            previous = ordered[index - 1]
            current = ordered[index]
            days_from_event = (current.date - event_date).days
            if days_from_event > _EVENT_WINDOW_DAYS or current.date in used_boundary_dates:
                continue
            if (current.date - previous.date).days > 10:
                continue
            close_ratio = previous.close / current.close
            if math.isclose(close_ratio, split_ratio, rel_tol=_PRICE_GAP_TOLERANCE):
                adj_close_ratio = None
                if previous.adj_close is not None and current.adj_close is not None:
                    adj_close_ratio = previous.adj_close / current.adj_close
                candidates.append((index, close_ratio, adj_close_ratio))

        near_event_candidates = [
            candidate
            for candidate in candidates
            if abs((ordered[candidate[0]].date - event_date).days) <= _EVENT_WINDOW_DAYS
        ]
        if near_event_candidates:
            candidates = near_event_candidates

        if len(candidates) != 1:
            if len(candidates) > 1:
                warnings.append(
                    f"Yahoo split {split_ratio:g}:1 on {event_date.isoformat()} matched multiple price boundaries; left unchanged."
                )
            continue

        index, observed_ratio, adj_close_ratio = candidates[0]
        boundary_date = ordered[index].date
        if boundary_date in adjusted_dates:
            warnings.append(
                f"Multiple Yahoo split events matched {boundary_date.isoformat()}; left the later event unchanged."
            )
            continue

        adjusted_dates[boundary_date] = float(split_ratio)
        used_boundary_dates.add(boundary_date)
        audit.append(
            {
                "eventDate": event_date.isoformat(),
                "boundaryDate": boundary_date.isoformat(),
                "splitRatio": float(split_ratio),
                "observedCloseRatio": observed_ratio,
                "observedAdjCloseRatio": adj_close_ratio,
                "symbol": symbol,
                "source": "Yahoo Stock Splits",
                "affectedBars": index,
                "firstAffectedDate": ordered[0].date.isoformat() if index else None,
                "lastAffectedDate": ordered[index - 1].date.isoformat() if index else None,
                "adjustment": "divide_pre_event_ohlc_and_volume",
            }
        )

    if not adjusted_dates:
        return SplitAdjustmentResult(ordered, tuple(audit), tuple(warnings))

    adjustments_by_index: dict[int, float] = {}
    for boundary_date, ratio in adjusted_dates.items():
        boundary_index = next(index for index, bar in enumerate(ordered) if bar.date == boundary_date)
        for index in range(boundary_index):
            adjustments_by_index[index] = adjustments_by_index.get(index, 1.0) * ratio

    adjusted_bars = tuple(
        replace(
            bar,
            open=bar.open / adjustments_by_index[index],
            high=bar.high / adjustments_by_index[index],
            low=bar.low / adjustments_by_index[index],
            close=bar.close / adjustments_by_index[index],
            volume=bar.volume * adjustments_by_index[index],
        )
        if index in adjustments_by_index
        else bar
        for index, bar in enumerate(ordered)
    )
    return SplitAdjustmentResult(adjusted_bars, tuple(audit), tuple(warnings))


def needs_screener_weekly_corroboration(
    bars: Sequence[DailyBar],
    split_events: Sequence[tuple[date, float]],
    applied_adjustments: Sequence[dict[str, object]],
    *,
    as_of_week: date,
) -> bool:
    """Request independent weekly closes only for unexplained scale changes."""
    ordered = tuple(sorted(bars, key=lambda bar: bar.date))
    audited_events = {item.get("eventDate") for item in applied_adjustments}

    for previous, current in zip(ordered, ordered[1:]):
        if week_stamp_friday(current.date) > as_of_week:
            continue
        close_ratio = previous.close / current.close
        if _is_price_scale_ratio(close_ratio):
            return True

    return any(
        event_date <= as_of_week and event_date.isoformat() not in audited_events
        for event_date, _ in split_events
    )


def apply_screener_weekly_corroboration(
    bars: Sequence[DailyBar],
    screener_points: Sequence[WeeklyPricePoint],
    *,
    split_events: Sequence[tuple[date, float]],
    symbol: str,
    as_of_week: date,
    overridden_ex_dates: Sequence[date] = (),
) -> SplitAdjustmentResult:
    """Apply a scale correction only when weekly source ratios corroborate a daily boundary."""
    ordered = tuple(sorted(bars, key=lambda bar: bar.date))
    if not ordered:
        return SplitAdjustmentResult(ordered, (), ())
    if not screener_points:
        return SplitAdjustmentResult(
            ordered,
            (),
            (f"Screener returned no weekly closes to corroborate a potential price-scale issue for {symbol}.",),
        )

    yfinance_weekly: dict[date, float] = {}
    for bar in ordered:
        week = week_stamp_friday(bar.date)
        if week <= as_of_week:
            yfinance_weekly[week] = bar.close

    screener_weekly: dict[date, tuple[date, float]] = {}
    for point in sorted(screener_points, key=lambda item: item.date):
        week = week_stamp_friday(point.date)
        if week <= as_of_week:
            screener_weekly[week] = (point.date, point.price)

    relative_levels = [
        (week, screener_weekly[week][1] / close)
        for week, close in sorted(yfinance_weekly.items())
        if week in screener_weekly
    ]
    if not relative_levels:
        return SplitAdjustmentResult(
            ordered,
            (),
            (f"No overlapping completed Screener and YFinance weeks were available for {symbol}.",),
        )

    candidates: dict[date, tuple[date, float, float | None]] = {}
    for index in range(1, len(ordered)):
        previous = ordered[index - 1]
        current = ordered[index]
        if week_stamp_friday(current.date) > as_of_week:
            continue
        observed_ratio = previous.close / current.close
        if not _is_price_scale_ratio(observed_ratio):
            continue
        observed_adj_ratio = _adj_close_ratio(previous, current)
        week = week_stamp_friday(current.date)
        existing = candidates.get(week)
        if existing is None or _ratio_distance(observed_ratio, 1.0) > _ratio_distance(existing[1], 1.0):
            candidates[week] = (current.date, observed_ratio, observed_adj_ratio)

    bar_dates = [bar.date for bar in ordered]
    for event_date, _ in split_events:
        week = week_stamp_friday(event_date)
        if event_date > as_of_week or week in candidates:
            continue
        index = bisect_left(bar_dates, event_date)
        if index <= 0 or index >= len(ordered):
            continue
        previous = ordered[index - 1]
        current = ordered[index]
        candidates[week] = (
            event_date,
            previous.close / current.close,
            _adj_close_ratio(previous, current),
        )

    if not candidates:
        return SplitAdjustmentResult(
            ordered,
            (),
            (f"No candidate price-scale boundary was found for {symbol}; no adjustment was applied.",),
        )

    corroborated: list[dict[str, object]] = []
    warnings: list[str] = []
    overridden_dates = tuple(overridden_ex_dates)
    for week, (boundary_date, observed_ratio, observed_adj_ratio) in sorted(candidates.items()):
        before = [ratio for sample_week, ratio in relative_levels if sample_week < week][-_MIN_CORROBORATION_WEEKS:]
        after = [ratio for sample_week, ratio in relative_levels if sample_week >= week][:_MIN_CORROBORATION_WEEKS]
        before_weeks = [sample_week for sample_week, _ in relative_levels if sample_week < week][-_MIN_CORROBORATION_WEEKS:]
        after_weeks = [sample_week for sample_week, _ in relative_levels if sample_week >= week][:_MIN_CORROBORATION_WEEKS]
        if (
            len(before) != _MIN_CORROBORATION_WEEKS
            or len(after) != _MIN_CORROBORATION_WEEKS
            or not _consecutive_weeks((*before_weeks, *after_weeks))
        ):
            continue

        before_median = median(before)
        after_median = median(after)
        if not _stable_ratio_level(before, before_median) or not _stable_ratio_level(after, after_median):
            continue

        inferred_ratio = after_median / before_median
        if not _is_price_scale_ratio(inferred_ratio):
            continue
        if _ratio_distance(inferred_ratio, observed_ratio) > _PRICE_GAP_TOLERANCE:
            continue

        if any(
            abs((override_date - boundary_date).days) <= _CORROBORATION_EVENT_WINDOW_DAYS
            for override_date in overridden_dates
        ):
            warnings.append(
                f"Screener corroboration near {boundary_date.isoformat()} overlaps an explicit "
                f"corporate-action override for {symbol}; skipped to avoid double adjustment."
            )
            continue

        event_date = _nearest_reported_event(boundary_date, split_events)
        applied_ratio = _snap_to_reported_event_factor(inferred_ratio, boundary_date, split_events)
        corroborated.append(
            {
                "eventDate": (event_date or boundary_date).isoformat(),
                "boundaryDate": boundary_date.isoformat(),
                "splitRatio": applied_ratio,
                "observedCloseRatio": observed_ratio,
                "observedAdjCloseRatio": observed_adj_ratio,
                "symbol": symbol,
                "source": "Screener weekly close correlation",
                "affectedBars": bisect_left(bar_dates, boundary_date),
                "firstAffectedDate": ordered[0].date.isoformat(),
                "lastAffectedDate": ordered[bisect_left(bar_dates, boundary_date) - 1].date.isoformat(),
                "adjustment": "divide_pre_event_ohlc_and_volume",
                "screenerEvidence": {
                    "weeks": [day.isoformat() for day in (*before_weeks, *after_weeks)],
                    "preScreenerToYfinanceMedian": before_median,
                    "postScreenerToYfinanceMedian": after_median,
                },
            }
        )

    if not corroborated:
        return SplitAdjustmentResult(
            ordered,
            (),
            tuple(warnings)
            or (
                f"Screener weekly closes did not confirm a stable price-scale change for {symbol}; "
                "no automatic adjustment was applied.",
            ),
        )

    corroborated.sort(key=lambda item: str(item["boundaryDate"]))
    for left, right in zip(corroborated, corroborated[1:]):
        left_date = date.fromisoformat(str(left["boundaryDate"]))
        right_date = date.fromisoformat(str(right["boundaryDate"]))
        if (right_date - left_date).days < 2 * _MIN_CORROBORATION_WEEKS * 7:
            return SplitAdjustmentResult(
                ordered,
                (),
                (
                    f"Multiple nearby Screener-corroborated price-scale boundaries were found for {symbol}; "
                    "left unchanged as ambiguous.",
                ),
            )

    adjustments_by_index: dict[int, float] = {}
    for item in corroborated:
        boundary_index = int(item["affectedBars"])
        ratio = float(item["splitRatio"])
        for index in range(boundary_index):
            adjustments_by_index[index] = adjustments_by_index.get(index, 1.0) * ratio

    adjusted_bars = tuple(
        replace(
            bar,
            open=bar.open / adjustments_by_index[index],
            high=bar.high / adjustments_by_index[index],
            low=bar.low / adjustments_by_index[index],
            close=bar.close / adjustments_by_index[index],
            volume=bar.volume * adjustments_by_index[index],
        )
        if index in adjustments_by_index
        else bar
        for index, bar in enumerate(ordered)
    )
    return SplitAdjustmentResult(adjusted_bars, tuple(corroborated), tuple(warnings))


def _is_price_scale_ratio(ratio: float) -> bool:
    return ratio >= _MIN_PRICE_SCALE_RATIO or ratio <= 1 / _MIN_PRICE_SCALE_RATIO


def _ratio_distance(left: float, right: float) -> float:
    if left <= 0 or right <= 0:
        return math.inf
    return max(left / right, right / left) - 1


def _adj_close_ratio(previous: DailyBar, current: DailyBar) -> float | None:
    if previous.adj_close is None or current.adj_close is None:
        return None
    return previous.adj_close / current.adj_close


def _consecutive_weeks(weeks: Sequence[date]) -> bool:
    return all((right - left).days == 7 for left, right in zip(weeks, weeks[1:]))


def _stable_ratio_level(values: Sequence[float], center: float) -> bool:
    return center > 0 and all(
        _ratio_distance(value, center) <= _PRICE_GAP_TOLERANCE
        for value in values
    )


def _nearest_reported_event(
    boundary_date: date,
    split_events: Sequence[tuple[date, float]],
) -> date | None:
    nearby = [
        event_date
        for event_date, _ in split_events
        if abs((event_date - boundary_date).days) <= _CORROBORATION_EVENT_WINDOW_DAYS
    ]
    return min(nearby, key=lambda day: abs((day - boundary_date).days)) if nearby else None


def _snap_to_reported_event_factor(
    inferred_ratio: float,
    boundary_date: date,
    split_events: Sequence[tuple[date, float]],
) -> float:
    event_factors = [
        ratio
        for event_date, ratio in split_events
        if abs((event_date - boundary_date).days) <= _CORROBORATION_EVENT_WINDOW_DAYS
    ]
    if not event_factors:
        return inferred_ratio
    reported_factor = math.prod(event_factors)
    multiplier = round(inferred_ratio / reported_factor)
    if multiplier < 1:
        return inferred_ratio
    combined_factor = reported_factor * multiplier
    return (
        combined_factor
        if _ratio_distance(inferred_ratio, combined_factor) <= _PRICE_GAP_TOLERANCE
        else inferred_ratio
    )
