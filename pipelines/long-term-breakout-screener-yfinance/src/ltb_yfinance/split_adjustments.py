"""Conservative split-only correction for Yahoo histories with mixed price scales."""

from __future__ import annotations

import math
from dataclasses import dataclass, replace
from datetime import date
from typing import Sequence

from .models import DailyBar

_PRICE_GAP_TOLERANCE = 0.12
_EVENT_WINDOW_DAYS = 5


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
