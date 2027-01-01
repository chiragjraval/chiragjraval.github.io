"""Analytics ported from the Java Long-Term Breakout pipeline.

The calculations intentionally mirror the Java implementation (EMA50, dual
momentum percentile scores, quarterly TTM durability) while the YFinance
enhancement detects peaks from weekly highs, confirms weekly breakouts from
closes above the prior peak high and weekly Supertrend, and trails trades
using weekly Supertrend.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, replace
from datetime import date
from typing import Callable, Iterable, Sequence

from .models import QuarterlyResult

EMA_PERIOD = 50
SUPERTREND_ATR_PERIOD = 10
SUPERTREND_MULTIPLIER = 3.0
BREAKOUT_MIN_PCT = 2.0
PEAK_NEIGHBOR_WEEKS = 5
LONG_TERM_MIN_WEEKS = 50
MOMENTUM_WINDOWS = (13, 26, 52)
RELATIVE_MOMENTUM_WINDOW = 26
TTM_QUARTERS = 4
THRESHOLD_EPSILON = 1e-9

TREND_UP = "UP"
TREND_DOWN = "DOWN"


@dataclass(frozen=True)
class IndicatorRow:
    date: date
    price: float
    ema50: float | None
    volume: float | None
    volume_ema50: float | None
    roc13: float | None
    roc26: float | None
    roc52: float | None
    benchmark_roc26: float | None
    relative_return: float | None
    absolute_score: float | None
    relative_score: float | None
    momentum_score: float | None
    ema50_high: float | None = None
    ema50_low: float | None = None
    supertrend: float | None = None
    supertrend_direction: str | None = None
    high: float | None = None
    low: float | None = None
    open: float | None = None


def indicator_metadata() -> dict[str, object]:
    """Return the persisted indicator period and direction contract metadata."""
    return {
        "emaPeriod": EMA_PERIOD,
        "supertrendAtrPeriod": SUPERTREND_ATR_PERIOD,
        "supertrendMultiplier": SUPERTREND_MULTIPLIER,
        "supertrendDirectionValues": [TREND_UP, TREND_DOWN],
    }


@dataclass(frozen=True)
class HlcIndicatorRow:
    ema50_high: float | None
    ema50_low: float | None
    ema50: float | None
    supertrend: float | None
    supertrend_direction: str | None


@dataclass(frozen=True)
class SupertrendPoint:
    value: float | None
    direction: str | None


@dataclass(frozen=True)
class IndicatorIssue:
    indicator: str
    index: int
    reason: str
    date: date | None = None


@dataclass(frozen=True)
class IndicatorSeries:
    rows: tuple[IndicatorRow, ...]

    def __post_init__(self) -> None:
        object.__setattr__(self, "rows", tuple(self.rows))

    def __len__(self) -> int:
        return len(self.rows)

    def row(self, index: int) -> IndicatorRow:
        return self.rows[index]


@dataclass(frozen=True)
class QuarterlyDurabilityRow:
    date: date
    sales: float | None
    gpm: float | None
    opm: float | None
    npm: float | None
    gross_profit: float | None
    operating_profit: float | None
    net_profit: float | None
    sales_ttm: float | None
    gross_profit_ttm: float | None
    operating_profit_ttm: float | None
    net_profit_ttm: float | None
    sales_durability: float | None
    gross_profit_durability: float | None
    operating_profit_durability: float | None
    net_profit_durability: float | None
    fundamentals_score: float | None
    prior_quarter_count: int


@dataclass(frozen=True)
class DetectedPeak:
    index: int
    date: date
    price: float
    status: str
    breakout_date: date | None


@dataclass(frozen=True)
class AnalyzedBreakout:
    event_id: str
    peak_index: int
    peak_date: date
    peak_price: float
    breakout_index: int
    breakout_date: date
    entry_date: date | None
    entry_price: float | None
    weeks_to_break: int
    is_long_term: bool
    is_ath: bool
    status: str
    exit_date: date | None
    exit_price: float | None
    hold_weeks: int | None
    return_pct: float | None
    momentum_score: float | None
    fundamentals_score: float | None
    fundamentals_quarter: date | None
    sales_durability: float | None
    net_profit_durability: float | None
    breakout_body_pct: float | None = None
    breakout_candle_strength: str | None = None
    breakout_volume_pct: float | None = None
    breakout_volume_strength: str | None = None
    follow_up_date: date | None = None
    follow_up_type: str | None = None
    follow_up_body_pct: float | None = None
    follow_up_candle_strength: str | None = None
    follow_up_volume_pct: float | None = None
    follow_up_volume_strength: str | None = None
    follow_up_case1_date: date | None = None
    follow_up_case1_body_pct: float | None = None
    follow_up_case1_candle_strength: str | None = None
    follow_up_case1_volume_pct: float | None = None
    follow_up_case1_volume_strength: str | None = None
    follow_up_case2_date: date | None = None
    follow_up_case2_body_pct: float | None = None
    follow_up_case2_candle_strength: str | None = None
    follow_up_case2_volume_pct: float | None = None
    follow_up_case2_volume_strength: str | None = None


@dataclass(frozen=True)
class AnalysisResult:
    peaks: tuple[DetectedPeak, ...]
    breakouts: tuple[AnalyzedBreakout, ...]


def _finite_or_none(value: float | None) -> float | None:
    if value is None:
        return None
    numeric = float(value)
    return numeric if math.isfinite(numeric) else None


def _describe_value(value: object) -> str:
    if value is None:
        return "null"
    if isinstance(value, float):
        if math.isnan(value):
            return "NaN"
        if math.isinf(value):
            return "Infinity" if value > 0 else "-Infinity"
    return repr(value)


def _record_issue(
    issue_sink: list[IndicatorIssue] | None,
    indicator: str | None,
    index: int,
    reason: str,
) -> None:
    if issue_sink is not None and indicator:
        issue_sink.append(IndicatorIssue(indicator=indicator, index=index, reason=reason))


def _positive_finite(value: float) -> bool:
    return math.isfinite(value) and value > 0


def format_indicator_warnings(
    issues: Sequence[IndicatorIssue],
    *,
    timeframe: str,
) -> tuple[str, ...]:
    """Summarize derived-indicator validation issues into concise entity warnings."""
    grouped: dict[tuple[str, str], dict[str, object]] = {}
    for issue in issues:
        if issue.date is None:
            continue
        base_reason = issue.reason.split(" (received ", 1)[0]
        key = (issue.indicator, base_reason)
        entry = grouped.setdefault(key, {"reason": issue.reason, "dates": []})
        entry["dates"].append(issue.date)
    warnings: list[str] = []
    for (indicator, _base_reason), entry in grouped.items():
        reason = str(entry["reason"])
        unique_dates = sorted(set(entry["dates"]))
        if len(unique_dates) <= 3:
            date_text = ", ".join(day.isoformat() for day in unique_dates)
        else:
            date_text = (
                ", ".join(day.isoformat() for day in unique_dates[:3])
                + f", and {len(unique_dates) - 3} more"
            )
        paired_note = ""
        if indicator == "supertrend":
            paired_note = "; supertrendDirection cleared where present"
        elif indicator == "supertrendDirection":
            paired_note = "; supertrend also cleared"
        warnings.append(
            f"{timeframe} {indicator} set to null on {len(unique_dates)} date(s) "
            f"({date_text}): {reason}{paired_note}."
        )
    return tuple(warnings)


def calculate_ema(
    values: Sequence[float | None],
    period: int,
    *,
    issue_sink: list[IndicatorIssue] | None = None,
    indicator: str | None = None,
    require_positive: bool = True,
) -> list[float | None]:
    if period < 1:
        raise ValueError("period must be positive")
    result: list[float | None] = []
    multiplier = 2.0 / (period + 1)
    warmup_sum = 0.0
    warmup_count = 0
    ema: float | None = None

    def invalid_reason(candidate: float, index: int) -> str | None:
        if not math.isfinite(candidate):
            return f"calculated value is not finite (received {_describe_value(candidate)})"
        if require_positive and candidate <= 0:
            return f"calculated value must be positive (received {_describe_value(candidate)})"
        return None

    for index, raw in enumerate(values):
        value = _finite_or_none(raw)
        if value is None:
            warmup_sum = 0.0
            warmup_count = 0
            ema = None
            result.append(None)
            continue
        if ema is None:
            warmup_sum += value
            warmup_count += 1
            if warmup_count == period:
                candidate = warmup_sum / period
                reason = invalid_reason(candidate, index)
                if reason is not None:
                    _record_issue(issue_sink, indicator, index, reason)
                    warmup_sum = 0.0
                    warmup_count = 0
                    ema = None
                    result.append(None)
                else:
                    ema = candidate
                    result.append(ema)
            else:
                result.append(None)
        else:
            candidate = value * multiplier + ema * (1.0 - multiplier)
            reason = invalid_reason(candidate, index)
            if reason is not None:
                _record_issue(issue_sink, indicator, index, reason)
                warmup_sum = 0.0
                warmup_count = 0
                ema = None
                result.append(None)
            else:
                ema = candidate
                result.append(ema)
    return result


def calculate_atr(
    highs: Sequence[float | None],
    lows: Sequence[float | None],
    closes: Sequence[float | None],
    period: int,
    *,
    issue_sink: list[IndicatorIssue] | None = None,
    indicator: str | None = None,
) -> list[float | None]:
    """Wilder's Average True Range with explicit warm-up resets."""
    if period < 1:
        raise ValueError("period must be positive")
    if not (len(highs) == len(lows) == len(closes)):
        raise ValueError("highs, lows, and closes must have the same length")
    result: list[float | None] = []
    true_ranges: list[float] = []
    previous_close: float | None = None
    atr: float | None = None
    for index in range(len(closes)):
        high = _finite_or_none(highs[index])
        low = _finite_or_none(lows[index])
        close = _finite_or_none(closes[index])
        if high is None or low is None or close is None:
            true_ranges = []
            previous_close = None
            atr = None
            result.append(None)
            continue
        if previous_close is None:
            true_range = high - low
        else:
            true_range = max(
                high - low,
                abs(high - previous_close),
                abs(low - previous_close),
            )
        if not math.isfinite(true_range):
            _record_issue(
                issue_sink,
                indicator,
                index,
                f"true range calculation is not finite (received {_describe_value(true_range)})",
            )
            true_ranges = []
            previous_close = None
            atr = None
            result.append(None)
            continue
        previous_close = close
        if atr is None:
            true_ranges.append(true_range)
            if len(true_ranges) == period:
                candidate = sum(true_ranges) / period
                if not math.isfinite(candidate):
                    _record_issue(
                        issue_sink,
                        indicator,
                        index,
                        f"ATR calculation is not finite (received {_describe_value(candidate)})",
                    )
                    true_ranges = []
                    previous_close = None
                    atr = None
                    result.append(None)
                else:
                    atr = candidate
                    result.append(atr)
            else:
                result.append(None)
        else:
            candidate = ((atr * (period - 1)) + true_range) / period
            if not math.isfinite(candidate):
                _record_issue(
                    issue_sink,
                    indicator,
                    index,
                    f"ATR calculation is not finite (received {_describe_value(candidate)})",
                )
                true_ranges = []
                previous_close = None
                atr = None
                result.append(None)
            else:
                atr = candidate
                result.append(atr)
    return result


def calculate_supertrend(
    highs: Sequence[float | None],
    lows: Sequence[float | None],
    closes: Sequence[float | None],
    *,
    period: int = SUPERTREND_ATR_PERIOD,
    multiplier: float = SUPERTREND_MULTIPLIER,
    issue_sink: list[IndicatorIssue] | None = None,
) -> list[SupertrendPoint]:
    """Calculate the classic Supertrend line and direction for each bar."""
    if period < 1:
        raise ValueError("period must be positive")
    if not math.isfinite(multiplier) or multiplier <= 0:
        raise ValueError("multiplier must be finite and positive")
    if not (len(highs) == len(lows) == len(closes)):
        raise ValueError("highs, lows, and closes must have the same length")
    atr_values = calculate_atr(
        highs,
        lows,
        closes,
        period,
        issue_sink=issue_sink,
        indicator="supertrend",
    )
    points: list[SupertrendPoint] = []
    final_upper: float | None = None
    final_lower: float | None = None
    direction: str | None = None
    previous_close: float | None = None
    for index in range(len(closes)):
        high = _finite_or_none(highs[index])
        low = _finite_or_none(lows[index])
        close = _finite_or_none(closes[index])
        atr = _finite_or_none(atr_values[index])
        if high is None or low is None or close is None or atr is None:
            final_upper = None
            final_lower = None
            direction = None
            previous_close = None
            points.append(SupertrendPoint(value=None, direction=None))
            continue
        midpoint = (high + low) / 2.0
        basic_upper = midpoint + multiplier * atr
        basic_lower = midpoint - multiplier * atr
        if final_upper is None or final_lower is None or previous_close is None:
            final_upper = basic_upper
            final_lower = basic_lower
            direction = TREND_UP if close >= midpoint else TREND_DOWN
        else:
            if basic_upper < final_upper or previous_close > final_upper:
                final_upper = basic_upper
            if basic_lower > final_lower or previous_close < final_lower:
                final_lower = basic_lower
            if direction == TREND_UP:
                if close < final_lower:
                    direction = TREND_DOWN
            elif close > final_upper:
                direction = TREND_UP
        previous_close = close
        value = final_lower if direction == TREND_UP else final_upper
        if direction not in (TREND_UP, TREND_DOWN):
            _record_issue(
                issue_sink,
                "supertrendDirection",
                index,
                f"expected UP or DOWN (received {_describe_value(direction)})",
            )
            points.append(SupertrendPoint(value=None, direction=None))
            continue
        if not math.isfinite(value):
            _record_issue(
                issue_sink,
                "supertrend",
                index,
                f"calculated value is not finite (received {_describe_value(value)})",
            )
            points.append(SupertrendPoint(value=None, direction=None))
            continue
        if value <= 0:
            _record_issue(
                issue_sink,
                "supertrend",
                index,
                f"calculated value must be positive (received {_describe_value(value)})",
            )
            points.append(SupertrendPoint(value=None, direction=None))
            continue
        points.append(SupertrendPoint(value=value, direction=direction))
    return points


def compute_hlc_indicators(
    highs: Sequence[float | None] | None,
    lows: Sequence[float | None] | None,
    closes: Sequence[float | None],
    *,
    ema_period: int = EMA_PERIOD,
    atr_period: int = SUPERTREND_ATR_PERIOD,
    multiplier: float = SUPERTREND_MULTIPLIER,
    issue_sink: list[IndicatorIssue] | None = None,
) -> list[HlcIndicatorRow]:
    """Compute close EMA plus optional HLC EMAs and Supertrend."""
    if ema_period < 1:
        raise ValueError("ema_period must be positive")
    if highs is not None and not (len(highs) == len(closes)):
        raise ValueError("highs, lows, and closes must have the same length")
    if lows is not None and not (len(lows) == len(closes)):
        raise ValueError("highs, lows, and closes must have the same length")
    ema50 = calculate_ema(
        closes,
        ema_period,
        issue_sink=issue_sink,
        indicator="ema50",
        require_positive=True,
    )
    if highs is None and lows is None:
        return [
            HlcIndicatorRow(
                ema50_high=None,
                ema50_low=None,
                ema50=ema_value,
                supertrend=None,
                supertrend_direction=None,
            )
            for ema_value in ema50
        ]
    if highs is None or lows is None:
        raise ValueError("highs and lows must be provided together")
    ema50_high = calculate_ema(
        highs,
        ema_period,
        issue_sink=issue_sink,
        indicator="ema50High",
        require_positive=True,
    )
    ema50_low = calculate_ema(
        lows,
        ema_period,
        issue_sink=issue_sink,
        indicator="ema50Low",
        require_positive=True,
    )
    supertrend_points = calculate_supertrend(
        highs,
        lows,
        closes,
        period=atr_period,
        multiplier=multiplier,
        issue_sink=issue_sink,
    )
    return [
        HlcIndicatorRow(
            ema50_high=ema50_high[index],
            ema50_low=ema50_low[index],
            ema50=ema50[index],
            supertrend=supertrend_points[index].value,
            supertrend_direction=supertrend_points[index].direction,
        )
        for index in range(len(closes))
    ]


def percent_strictly_lower(current: float, history: Sequence[float | None]) -> float | None:
    if not math.isfinite(current):
        raise ValueError("current must be finite")
    count = 0
    lower = 0
    for value in history:
        if value is None or not math.isfinite(value):
            continue
        count += 1
        if value < current:
            lower += 1
    if count == 0:
        return None
    return 100.0 * lower / count


def _roc(closes: Sequence[float | None], index: int, window: int) -> float | None:
    prior = index - window
    if prior < 0:
        return None
    current = closes[index]
    previous = closes[prior]
    if current is None or previous is None or current <= 0 or previous <= 0:
        return None
    value = current / previous - 1.0
    return value if math.isfinite(value) else None


def _require_ascending(dates: Sequence[date], name: str) -> None:
    for index, value in enumerate(dates):
        if value is None:
            raise ValueError(f"{name} must not contain null dates")
        if index > 0 and not value > dates[index - 1]:
            raise ValueError(f"{name} must be strictly ascending")


def compute_indicator_series(
    dates: Sequence[date],
    closes: Sequence[float | None],
    volumes: Sequence[float | None] | None,
    benchmark_dates: Sequence[date],
    benchmark_closes: Sequence[float | None],
    *,
    opens: Sequence[float | None] | None = None,
    highs: Sequence[float | None] | None = None,
    lows: Sequence[float | None] | None = None,
    is_benchmark: bool = False,
    ema_period: int = EMA_PERIOD,
    atr_period: int = SUPERTREND_ATR_PERIOD,
    supertrend_multiplier: float = SUPERTREND_MULTIPLIER,
    issue_sink: list[IndicatorIssue] | None = None,
) -> IndicatorSeries:
    if not dates:
        raise ValueError("dates must not be empty")
    if len(closes) != len(dates):
        raise ValueError("closes size must match dates size")
    if opens is not None and len(opens) != len(dates):
        raise ValueError("opens size must match dates size")
    if volumes is not None and len(volumes) != len(dates):
        raise ValueError("volumes size must match dates size")
    if highs is not None and len(highs) != len(dates):
        raise ValueError("highs size must match dates size")
    if lows is not None and len(lows) != len(dates):
        raise ValueError("lows size must match dates size")
    if not benchmark_dates or len(benchmark_closes) != len(benchmark_dates):
        raise ValueError("benchmark series must be non-empty and aligned")
    _require_ascending(dates, "dates")
    _require_ascending(benchmark_dates, "benchmarkDates")

    local_issues: list[IndicatorIssue] = []
    hlc_rows = compute_hlc_indicators(
        highs,
        lows,
        closes,
        ema_period=ema_period,
        atr_period=atr_period,
        multiplier=supertrend_multiplier,
        issue_sink=local_issues,
    )
    volume_ema50: list[float | None] | None = None
    if volumes is not None:
        numeric_volumes = [0.0 if value is None or not math.isfinite(value) else value for value in volumes]
        volume_issues: list[IndicatorIssue] = []
        volume_ema50 = calculate_ema(
            numeric_volumes,
            ema_period,
            issue_sink=volume_issues,
            indicator="volumeEma50",
            require_positive=False,
        )
        local_issues.extend(volume_issues)
    if issue_sink is not None:
        for issue in local_issues:
            issue_date = dates[issue.index] if 0 <= issue.index < len(dates) else None
            issue_sink.append(replace(issue, date=issue_date))

    benchmark_roc26 = [_roc(benchmark_closes, index, RELATIVE_MOMENTUM_WINDOW) for index in range(len(benchmark_closes))]

    rows: list[IndicatorRow] = []
    prior_roc26: list[float | None] = []
    prior_relative_returns: list[float | None] = []
    benchmark_index = -1

    for index, current_date in enumerate(dates):
        close = closes[index]
        if close is None or not math.isfinite(close):
            raise ValueError("closes must be finite non-null values")
        while (
            benchmark_index + 1 < len(benchmark_dates)
            and not benchmark_dates[benchmark_index + 1] > current_date
        ):
            benchmark_index += 1

        roc13 = _roc(closes, index, 13)
        roc26 = _roc(closes, index, 26)
        roc52 = _roc(closes, index, 52)
        bench_roc = benchmark_roc26[benchmark_index] if benchmark_index >= 0 else None

        absolute_score: float | None = None
        if roc26 is not None:
            absolute_score = percent_strictly_lower(roc26, prior_roc26)
            prior_roc26.append(roc26)

        relative_return: float | None = None
        relative_score: float | None = None
        if is_benchmark:
            if roc26 is not None and bench_roc is not None:
                relative_return = 0.0
                relative_score = 50.0
        elif roc26 is not None and bench_roc is not None:
            denominator = 1.0 + bench_roc
            if denominator > 0:
                value = (1.0 + roc26) / denominator - 1.0
                relative_return = value
                relative_score = percent_strictly_lower(value, prior_relative_returns)
                prior_relative_returns.append(value)

        momentum_score: float | None = None
        if absolute_score is not None and relative_score is not None:
            momentum_score = (absolute_score + relative_score) / 2.0

        volume = volumes[index] if volumes is not None else None
        volume_ema = volume_ema50[index] if volume_ema50 is not None else None
        high = highs[index] if highs is not None else None
        low = lows[index] if lows is not None else None
        open_price = opens[index] if opens is not None else None
        hlc = hlc_rows[index]
        rows.append(
            IndicatorRow(
                date=current_date,
                price=float(close),
                ema50=hlc.ema50,
                volume=volume,
                volume_ema50=volume_ema,
                roc13=roc13,
                roc26=roc26,
                roc52=roc52,
                benchmark_roc26=bench_roc,
                relative_return=relative_return,
                absolute_score=absolute_score,
                relative_score=relative_score,
                momentum_score=momentum_score,
                ema50_high=hlc.ema50_high,
                ema50_low=hlc.ema50_low,
                supertrend=hlc.supertrend,
                supertrend_direction=hlc.supertrend_direction,
                high=high,
                low=low,
                open=open_price,
            )
        )

    return IndicatorSeries(tuple(rows))


def _absolute(sales: float | None, margin_percent: float | None) -> float | None:
    if sales is None or margin_percent is None:
        return None
    return sales * margin_percent / 100.0


def _ttm(values: Sequence[float | None]) -> list[float | None]:
    size = len(values)
    result: list[float | None] = [None] * size
    for index in range(TTM_QUARTERS - 1, size):
        total = 0.0
        valid = True
        for inner in range(index - TTM_QUARTERS + 1, index + 1):
            value = values[inner]
            if value is None:
                valid = False
                break
            total += value
        if valid:
            result[index] = total
    return result


def compute_durability(quarterly_results: Iterable[QuarterlyResult]) -> list[QuarterlyDurabilityRow]:
    rows = sorted(list(quarterly_results), key=lambda row: row.date)
    size = len(rows)
    sales = [row.sales for row in rows]
    gpm = [row.gpm for row in rows]
    opm = [row.opm for row in rows]
    npm = [row.npm for row in rows]
    gross_profit = [_absolute(row.sales, row.gpm) for row in rows]
    operating_profit = [_absolute(row.sales, row.opm) for row in rows]
    net_profit = [_absolute(row.sales, row.npm) for row in rows]

    sales_ttm = _ttm(sales)
    gross_profit_ttm = _ttm(gross_profit)
    operating_profit_ttm = _ttm(operating_profit)
    net_profit_ttm = _ttm(net_profit)

    ttm_series = [sales_ttm, gross_profit_ttm, operating_profit_ttm, net_profit_ttm]
    durability_series: list[list[float | None]] = [[None] * size for _ in range(4)]
    prior_counts: list[list[int]] = [[0] * size for _ in range(4)]

    for series_index, series in enumerate(ttm_series):
        valid_pair_count = 0
        increasing_pair_count = 0
        prior_non_null_count = 0
        for index in range(size):
            current = series[index]
            if index > 0 and series[index - 1] is not None and current is not None:
                valid_pair_count += 1
                if current > series[index - 1]:
                    increasing_pair_count += 1
            if current is not None:
                prior_counts[series_index][index] = prior_non_null_count
                prior_non_null_count += 1
                if valid_pair_count > 0:
                    durability_series[series_index][index] = 100.0 * increasing_pair_count / valid_pair_count

    result: list[QuarterlyDurabilityRow] = []
    for index, row in enumerate(rows):
        sales_durability = durability_series[0][index]
        gross_durability = durability_series[1][index]
        operating_durability = durability_series[2][index]
        net_durability = durability_series[3][index]
        fundamentals_score: float | None = None
        if sales_durability is not None and net_durability is not None:
            fundamentals_score = (sales_durability + net_durability) / 2.0
        prior_quarter_count = 0
        if sales_ttm[index] is not None:
            prior_quarter_count = prior_counts[0][index]
        elif gross_profit_ttm[index] is not None:
            prior_quarter_count = prior_counts[1][index]
        elif operating_profit_ttm[index] is not None:
            prior_quarter_count = prior_counts[2][index]
        elif net_profit_ttm[index] is not None:
            prior_quarter_count = prior_counts[3][index]
        result.append(
            QuarterlyDurabilityRow(
                date=row.date,
                sales=sales[index],
                gpm=gpm[index],
                opm=opm[index],
                npm=npm[index],
                gross_profit=gross_profit[index],
                operating_profit=operating_profit[index],
                net_profit=net_profit[index],
                sales_ttm=sales_ttm[index],
                gross_profit_ttm=gross_profit_ttm[index],
                operating_profit_ttm=operating_profit_ttm[index],
                net_profit_ttm=net_profit_ttm[index],
                sales_durability=sales_durability,
                gross_profit_durability=gross_durability,
                operating_profit_durability=operating_durability,
                net_profit_durability=net_durability,
                fundamentals_score=fundamentals_score,
                prior_quarter_count=prior_quarter_count,
            )
        )
    return result


def find_latest_on_or_before(
    rows: Sequence[QuarterlyDurabilityRow], target_date: date
) -> QuarterlyDurabilityRow | None:
    for row in reversed(rows):
        if not row.date > target_date:
            return row
    return None


def _peak_high(row: IndicatorRow) -> float:
    """Use the weekly candle high when available; close-only indices use close."""
    return row.high if row.high is not None else row.price


def _passes_breakout_entry_filter(row: IndicatorRow, *, allow_ema_fallback: bool) -> bool:
    """Require close above weekly Supertrend; close-only indices fall back to EMA50."""
    if row.supertrend is not None:
        return row.price > row.supertrend
    if not allow_ema_fallback:
        return False
    return row.ema50 is not None and row.price > row.ema50


def _prefer_oldest_peak(existing: AnalyzedBreakout, candidate: AnalyzedBreakout) -> AnalyzedBreakout:
    if candidate.weeks_to_break != existing.weeks_to_break:
        return candidate if candidate.weeks_to_break > existing.weeks_to_break else existing
    if candidate.peak_date != existing.peak_date:
        return candidate if candidate.peak_date < existing.peak_date else existing
    return candidate if candidate.event_id < existing.event_id else existing


def _body_pct(row: IndicatorRow) -> float | None:
    open_price = row.open
    high = row.high
    low = row.low
    close = row.price
    if open_price is None or high is None or low is None:
        return None
    candle_range = high - low
    if candle_range <= 0 or not math.isfinite(candle_range):
        return None
    body = close - open_price
    pct = (body / candle_range) * 100.0
    return pct if math.isfinite(pct) else None


def _candle_strength(row: IndicatorRow) -> tuple[float | None, str]:
    pct = _body_pct(row)
    if pct is None:
        return None, "Non-Strong"
    is_strong = row.open is not None and row.price > row.open and pct >= 80.0
    return pct, ("Strong" if is_strong else "Non-Strong")


def _volume_pct(row: IndicatorRow) -> float | None:
    volume = row.volume
    avg = row.volume_ema50
    if volume is None or avg is None:
        return None
    if not math.isfinite(volume) or not math.isfinite(avg) or avg <= 0:
        return None
    pct = (volume / avg) * 100.0
    return pct if math.isfinite(pct) else None


def _volume_strength(row: IndicatorRow) -> tuple[float | None, str]:
    pct = _volume_pct(row)
    if pct is None:
        return None, "Non-Strong"
    return pct, ("Strong" if pct >= 200.0 else "Non-Strong")


def analyze_breakouts(
    series: IndicatorSeries,
    as_of_week: date,
    entity_id_prefix: str,
    quarterly_rows: Sequence[QuarterlyDurabilityRow] | None = None,
) -> AnalysisResult:
    if not entity_id_prefix or not entity_id_prefix.strip():
        raise ValueError("entity_id_prefix must not be blank")
    quarterly = list(quarterly_rows or [])
    allow_ema_fallback = entity_id_prefix.startswith("index:")
    size = len(series)
    peaks: list[DetectedPeak] = []
    breakouts: list[AnalyzedBreakout] = []

    for index in range(PEAK_NEIGHBOR_WEEKS, size - PEAK_NEIGHBOR_WEEKS):
        peak_price = _peak_high(series.row(index))
        is_peak = True
        for offset in range(1, PEAK_NEIGHBOR_WEEKS + 1):
            if (
                peak_price <= _peak_high(series.row(index - offset))
                or peak_price <= _peak_high(series.row(index + offset))
            ):
                is_peak = False
                break
        if not is_peak:
            continue

        prior_ath = -math.inf
        for ath_index in range(0, index + 1):
            prior_ath = max(prior_ath, _peak_high(series.row(ath_index)))
        is_ath = peak_price >= prior_ath - THRESHOLD_EPSILON

        breakout_threshold = peak_price * (1.0 + BREAKOUT_MIN_PCT / 100.0)
        breakout_index = -1
        for candidate_index in range(index + 1, size):
            candidate = series.row(candidate_index)
            cleared_peak_buffer = candidate.price - breakout_threshold >= -THRESHOLD_EPSILON
            if cleared_peak_buffer and _passes_breakout_entry_filter(
                candidate,
                allow_ema_fallback=allow_ema_fallback,
            ):
                breakout_index = candidate_index
                break
        if breakout_index < 0:
            peaks.append(
                DetectedPeak(
                    index=index,
                    date=series.row(index).date,
                    price=peak_price,
                    status="UNBROKEN",
                    breakout_date=None,
                )
            )
            continue

        peak_date = series.row(index).date
        breakout_date = series.row(breakout_index).date
        peaks.append(
            DetectedPeak(
                index=index,
                date=peak_date,
                price=peak_price,
                status="BROKEN",
                breakout_date=breakout_date,
            )
        )

        # Entry executes at next week's open after breakout signal candle.
        entry_index = breakout_index + 1
        entry_date = None
        entry_price = None
        pending_entry = False
        if entry_index >= size:
            pending_entry = True
        else:
            entry_row = series.row(entry_index)
            if entry_row.open is None or not math.isfinite(entry_row.open) or entry_row.open <= 0:
                # Missing/invalid next open: cannot execute this signal.
                continue
            entry_date = entry_row.date
            entry_price = float(entry_row.open)
        weeks_to_break = breakout_index - index
        is_long_term = weeks_to_break >= LONG_TERM_MIN_WEEKS

        # Exit executes at next week's open after close-below-supertrend signal.
        exit_signal_index = -1
        if not pending_entry:
            for candidate_index in range(entry_index, size):
                candidate = series.row(candidate_index)
                if candidate.supertrend is not None and candidate.price < candidate.supertrend:
                    exit_signal_index = candidate_index
                    break

        exit_date: date | None = None
        exit_price: float | None = None
        hold_weeks: int | None = None
        status = "OPEN"
        if pending_entry:
            status = "PENDING_ENTRY"
        elif exit_signal_index >= 0:
            exit_execution_index = exit_signal_index + 1
            if exit_execution_index < size:
                exit_row = series.row(exit_execution_index)
                if exit_row.open is not None and math.isfinite(exit_row.open) and exit_row.open > 0:
                    status = "CLOSED"
                    exit_date = exit_row.date
                    exit_price = float(exit_row.open)
                    hold_weeks = exit_execution_index - entry_index
            # If exit signal exists but next open is unavailable, keep OPEN/pending.

        if status == "OPEN":
            latest_index = size - 1
            exit_date = as_of_week
            exit_price = float(series.row(latest_index).price)
            hold_weeks = latest_index - entry_index

        return_pct = (
            (exit_price / entry_price - 1.0) * 100.0
            if (exit_price is not None and entry_price is not None and entry_price > 0)
            else None
        )

        fundamentals_score: float | None = None
        fundamentals_quarter: date | None = None
        sales_durability: float | None = None
        net_profit_durability: float | None = None
        joined = find_latest_on_or_before(quarterly, breakout_date)
        if joined is not None:
            fundamentals_score = joined.fundamentals_score
            fundamentals_quarter = joined.date
            sales_durability = joined.sales_durability
            net_profit_durability = joined.net_profit_durability

        breakout_row = series.row(breakout_index)
        breakout_body_pct, breakout_candle_strength = _candle_strength(breakout_row)
        breakout_volume_pct, breakout_volume_strength = _volume_strength(breakout_row)

        follow_up_date = None
        follow_up_type = None
        follow_up_body_pct = None
        follow_up_candle_strength = None
        follow_up_volume_pct = None
        follow_up_volume_strength = None
        follow_up_case1_date = None
        follow_up_case1_body_pct = None
        follow_up_case1_candle_strength = None
        follow_up_case1_volume_pct = None
        follow_up_case1_volume_strength = None
        follow_up_case2_date = None
        follow_up_case2_body_pct = None
        follow_up_case2_candle_strength = None
        follow_up_case2_volume_pct = None
        follow_up_case2_volume_strength = None
        follow_up_end = exit_signal_index + 1 if exit_signal_index >= 0 else size
        for candidate_index in range(breakout_index + 1, follow_up_end):
            candidate = series.row(candidate_index)
            is_case1 = candidate.price > _peak_high(breakout_row)
            candidate_body_pct, candidate_strength = _candle_strength(candidate)
            is_case2 = (
                candidate.low is not None
                and candidate.low <= peak_price + THRESHOLD_EPSILON
                and candidate.open is not None
                and candidate.price > candidate.open
                and candidate_body_pct is not None
                and candidate_body_pct >= 80.0
            )
            if is_case1 and follow_up_case1_date is None:
                follow_up_case1_date = candidate.date
                follow_up_case1_body_pct, follow_up_case1_candle_strength = candidate_body_pct, candidate_strength
                follow_up_case1_volume_pct, follow_up_case1_volume_strength = _volume_strength(candidate)
            if is_case2 and follow_up_case2_date is None:
                follow_up_case2_date = candidate.date
                follow_up_case2_body_pct, follow_up_case2_candle_strength = candidate_body_pct, candidate_strength
                follow_up_case2_volume_pct, follow_up_case2_volume_strength = _volume_strength(candidate)
            if follow_up_case1_date is not None and follow_up_case2_date is not None:
                break

        # Primary follow-up fields: prefer case1 then case2 (backward-compatible summary).
        if follow_up_case1_date is not None:
            follow_up_date = follow_up_case1_date
            follow_up_type = "case1"
            follow_up_body_pct = follow_up_case1_body_pct
            follow_up_candle_strength = follow_up_case1_candle_strength
            follow_up_volume_pct = follow_up_case1_volume_pct
            follow_up_volume_strength = follow_up_case1_volume_strength
        elif follow_up_case2_date is not None:
            follow_up_date = follow_up_case2_date
            follow_up_type = "case2"
            follow_up_body_pct = follow_up_case2_body_pct
            follow_up_candle_strength = follow_up_case2_candle_strength
            follow_up_volume_pct = follow_up_case2_volume_pct
            follow_up_volume_strength = follow_up_case2_volume_strength

        event_id = f"{entity_id_prefix}:{peak_date.isoformat()}:{breakout_date.isoformat()}"
        breakouts.append(
            AnalyzedBreakout(
                event_id=event_id,
                peak_index=index,
                peak_date=peak_date,
                peak_price=peak_price,
                breakout_index=breakout_index,
                breakout_date=breakout_date,
                entry_date=entry_date,
                entry_price=entry_price,
                weeks_to_break=weeks_to_break,
                is_long_term=is_long_term,
                is_ath=is_ath,
                status=status,
                exit_date=exit_date,
                exit_price=exit_price,
                hold_weeks=hold_weeks,
                return_pct=return_pct,
                momentum_score=series.row(breakout_index).momentum_score,
                fundamentals_score=fundamentals_score,
                fundamentals_quarter=fundamentals_quarter,
                sales_durability=sales_durability,
                net_profit_durability=net_profit_durability,
                breakout_body_pct=breakout_body_pct,
                breakout_candle_strength=breakout_candle_strength,
                breakout_volume_pct=breakout_volume_pct,
                breakout_volume_strength=breakout_volume_strength,
                follow_up_date=follow_up_date,
                follow_up_type=follow_up_type,
                follow_up_body_pct=follow_up_body_pct,
                follow_up_candle_strength=follow_up_candle_strength,
                follow_up_volume_pct=follow_up_volume_pct,
                follow_up_volume_strength=follow_up_volume_strength,
                follow_up_case1_date=follow_up_case1_date,
                follow_up_case1_body_pct=follow_up_case1_body_pct,
                follow_up_case1_candle_strength=follow_up_case1_candle_strength,
                follow_up_case1_volume_pct=follow_up_case1_volume_pct,
                follow_up_case1_volume_strength=follow_up_case1_volume_strength,
                follow_up_case2_date=follow_up_case2_date,
                follow_up_case2_body_pct=follow_up_case2_body_pct,
                follow_up_case2_candle_strength=follow_up_case2_candle_strength,
                follow_up_case2_volume_pct=follow_up_case2_volume_pct,
                follow_up_case2_volume_strength=follow_up_case2_volume_strength,
            )
        )

    unique_breakouts: dict[tuple[date, float], AnalyzedBreakout] = {}
    for breakout in breakouts:
        key = (breakout.breakout_date, breakout.entry_price)
        existing = unique_breakouts.get(key)
        if existing is None:
            unique_breakouts[key] = breakout
        else:
            unique_breakouts[key] = _prefer_oldest_peak(existing, breakout)
    return AnalysisResult(tuple(peaks), tuple(unique_breakouts.values()))

