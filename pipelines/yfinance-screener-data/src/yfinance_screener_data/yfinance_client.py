"""yfinance daily OHLCV client, normalization, caching, and weekly aggregation."""

from __future__ import annotations

import csv
import math
import os
import tempfile
import threading
import time
from collections import defaultdict
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from datetime import date, datetime
from pathlib import Path
from typing import Any

from .mapping_store import CandidateResult, DEFAULT_MIN_BARS
from .models import DailyBar, WeeklyBar
from .timeutils import week_stamp_friday

ADJUSTMENT_MODE = "yfinance_auto_adjust_false"
PRICE_COLUMN = "Close"
OHLC_RELATIONSHIP_EPSILON = 1e-7


class DailyDataError(ValueError):
    """Raised when daily OHLCV data is malformed or violates OHLC invariants."""


class SymbolNotFoundError(LookupError):
    """Raised when a symbol/file has no available history."""


class TransientFetchError(RuntimeError):
    """Raised after retrying transient provider errors."""


class RateLimitFetchError(TransientFetchError):
    """Raised when the provider explicitly rate limits a history request."""


class AdjustmentBaselineError(ValueError):
    """Raised when the yfinance adjustment baseline is not the approved policy."""


@dataclass(frozen=True)
class NormalizationResult:
    bars: tuple[DailyBar, ...]
    dropped_rows: int
    dropped_dates: tuple[str, ...] = ()
    invalid_rows: int = 0
    split_events: tuple[tuple[date, float], ...] = ()
    action_metadata_available: bool = False
    action_warnings: tuple[str, ...] = ()


def verify_adjustment_baseline(auto_adjust: bool, price_column: str) -> None:
    """Keep raw Close as input; split normalization is handled separately."""
    if auto_adjust is not False:
        raise AdjustmentBaselineError(
            "yfinance auto_adjust must be False to preserve raw OHLC for event-aware adjustment"
        )
    if price_column != PRICE_COLUMN:
        raise AdjustmentBaselineError(f"price column must be {PRICE_COLUMN!r}, got {price_column!r}")


def _is_rate_limit_error(error: Exception) -> bool:
    message = f"{type(error).__name__}: {error}".lower()
    return any(marker in message for marker in ("too many requests", "rate limit", "ratelimit", "429"))


def _parse_float(value: Any) -> float | None:
    if value is None:
        return None
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        numeric = float(value)
        return numeric if math.isfinite(numeric) else None
    text = str(value).strip()
    if not text or text.lower() in {"nan", "none", "null", "inf", "-inf", "+inf"}:
        return None
    try:
        numeric = float(text)
    except ValueError:
        return None
    return numeric if math.isfinite(numeric) else None


def _parse_date(value: Any) -> date | None:
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    if value is None:
        return None
    text = str(value).strip()
    if not text:
        return None
    try:
        return date.fromisoformat(text[:10])
    except ValueError:
        return None


def _row_to_bar(row: Mapping[str, Any] | DailyBar | Sequence[Any]) -> tuple[date, DailyBar | None, str | None]:
    if isinstance(row, DailyBar):
        return row.date, row, None
    if isinstance(row, Mapping):
        raw_date = row.get("Date", row.get("date", row.get("Datetime", row.get("datetime"))))
        open_value = row.get("Open", row.get("open"))
        high_value = row.get("High", row.get("high"))
        low_value = row.get("Low", row.get("low"))
        close_value = row.get("Close", row.get("close"))
        volume_value = row.get("Volume", row.get("volume", 0.0))
        adj_close_value = row.get("Adj Close", row.get("adj_close"))
        split_value = row.get("Stock Splits", row.get("stock_splits"))
        dividend_value = row.get("Dividends", row.get("dividends"))
    else:
        if len(row) < 5:
            raise DailyDataError(f"daily row has fewer than 5 columns: {row!r}")
        raw_date = row[0]
        open_value, high_value, low_value, close_value = row[1], row[2], row[3], row[4]
        volume_value = row[5] if len(row) > 5 else 0.0
        adj_close_value = row[6] if len(row) > 6 else None
        dividend_value = row[7] if len(row) > 7 else None
        split_value = row[8] if len(row) > 8 else None
    parsed_date = _parse_date(raw_date)
    if parsed_date is None:
        raise DailyDataError(f"invalid daily date: {raw_date!r}")
    open_value = _parse_float(open_value)
    high_value = _parse_float(high_value)
    low_value = _parse_float(low_value)
    close_value = _parse_float(close_value)
    volume_value = _parse_float(volume_value)
    adj_close_value = _parse_float(adj_close_value)
    split_value = _parse_float(split_value)
    dividend_value = _parse_float(dividend_value)
    if split_value in {0.0, 1.0}:
        split_value = None
    if adj_close_value is not None and adj_close_value <= 0:
        adj_close_value = None
    if split_value is not None and split_value <= 0:
        split_value = None
    if dividend_value is not None and dividend_value < 0:
        dividend_value = None
    if open_value is None or high_value is None or low_value is None or close_value is None:
        return parsed_date, None, parsed_date.isoformat()
    if volume_value is None:
        volume_value = 0.0
    if min(open_value, high_value, low_value, close_value) <= 0:
        raise DailyDataError(f"daily OHLC must be positive for {parsed_date}")
    if volume_value < 0:
        raise DailyDataError(f"daily volume must be non-negative for {parsed_date}")
    if high_value < max(open_value, low_value, close_value) - OHLC_RELATIONSHIP_EPSILON:
        raise DailyDataError(f"daily high is below open/close/low for {parsed_date}")
    if low_value > min(open_value, high_value, close_value) + OHLC_RELATIONSHIP_EPSILON:
        raise DailyDataError(f"daily low is above open/close/high for {parsed_date}")
    return parsed_date, DailyBar(
        date=parsed_date,
        open=open_value,
        high=high_value,
        low=low_value,
        close=close_value,
        volume=volume_value,
        adj_close=adj_close_value,
        stock_splits=split_value,
        dividends=dividend_value,
    ), None


def normalize_daily_bars(rows: Iterable[Mapping[str, Any] | DailyBar | Sequence[Any]]) -> NormalizationResult:
    """Keep valid daily rows while recording incomplete, malformed, and conflicting rows."""
    by_date: dict[date, DailyBar] = {}
    dropped_dates: list[str] = []
    dropped_rows = 0
    invalid_rows = 0
    invalid_dates: set[date] = set()
    split_events_by_date: dict[date, float] = {}
    conflicted_split_dates: set[date] = set()
    action_metadata_available = False
    action_warnings: list[str] = []
    for row in rows:
        if isinstance(row, Mapping):
            lower_keys = {str(key).strip().lower() for key in row}
            action_metadata_available = action_metadata_available or bool(
                lower_keys.intersection({"stock splits", "stock_splits"})
            )
            raw_date = row.get("Date", row.get("date", row.get("Datetime", row.get("datetime"))))
            parsed_action_date = _parse_date(raw_date)
            raw_split = _parse_float(row.get("Stock Splits", row.get("stock_splits")))
            raw_adj_close = _parse_float(row.get("Adj Close", row.get("adj_close")))
            raw_dividend = _parse_float(row.get("Dividends", row.get("dividends")))
            if parsed_action_date is not None and raw_adj_close is not None and raw_adj_close <= 0:
                action_warnings.append(
                    f"Ignored invalid Yahoo adjusted close on {parsed_action_date.isoformat()}."
                )
            if parsed_action_date is not None and raw_dividend is not None and raw_dividend < 0:
                action_warnings.append(
                    f"Ignored invalid Yahoo dividend on {parsed_action_date.isoformat()}."
                )
            if parsed_action_date is not None and raw_split is not None and raw_split not in {0.0, 1.0}:
                if raw_split <= 0:
                    action_warnings.append(
                        f"Ignored invalid Yahoo split ratio {raw_split} on {parsed_action_date.isoformat()}."
                    )
                elif parsed_action_date in split_events_by_date and not math.isclose(
                    split_events_by_date[parsed_action_date], raw_split, rel_tol=1e-9, abs_tol=1e-9
                ):
                    conflicted_split_dates.add(parsed_action_date)
                    action_warnings.append(
                        f"Conflicting Yahoo split ratios on {parsed_action_date.isoformat()}."
                    )
                else:
                    split_events_by_date[parsed_action_date] = raw_split
        try:
            parsed_date, bar, dropped_date = _row_to_bar(row)
        except DailyDataError:
            invalid_rows += 1
            continue
        if parsed_date in invalid_dates:
            invalid_rows += 1
            continue
        if bar is None:
            dropped_rows += 1
            if dropped_date is not None:
                dropped_dates.append(dropped_date)
            continue
        existing = by_date.get(parsed_date)
        if existing is not None:
            if _bars_equal(existing, bar):
                continue
            del by_date[parsed_date]
            invalid_dates.add(parsed_date)
            invalid_rows += 2
            continue
        by_date[parsed_date] = bar
    ordered = tuple(by_date[current_date] for current_date in sorted(by_date))
    return NormalizationResult(
        bars=ordered,
        dropped_rows=dropped_rows,
        dropped_dates=tuple(dropped_dates),
        invalid_rows=invalid_rows,
        split_events=tuple(
            (action_date, ratio)
            for action_date, ratio in sorted(split_events_by_date.items())
            if action_date not in conflicted_split_dates
        ),
        action_metadata_available=action_metadata_available,
        action_warnings=tuple(action_warnings),
    )


def _bars_equal(left: DailyBar, right: DailyBar) -> bool:
    return (
        left.date == right.date
        and math.isclose(left.open, right.open, rel_tol=1e-12, abs_tol=1e-9)
        and math.isclose(left.high, right.high, rel_tol=1e-12, abs_tol=1e-9)
        and math.isclose(left.low, right.low, rel_tol=1e-12, abs_tol=1e-9)
        and math.isclose(left.close, right.close, rel_tol=1e-12, abs_tol=1e-9)
        and math.isclose(left.volume, right.volume, rel_tol=1e-12, abs_tol=1e-9)
        and left.adj_close == right.adj_close
        and left.stock_splits == right.stock_splits
        and left.dividends == right.dividends
    )


def load_daily_csv(path: str | Path) -> list[dict[str, Any]]:
    with Path(path).open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        return list(reader)


def read_normalized_csv(path: str | Path) -> NormalizationResult:
    return normalize_daily_bars(load_daily_csv(path))


def aggregate_weekly_bars(
    daily_bars: Iterable[DailyBar],
    *,
    cutoff: date | None = None,
) -> list[WeeklyBar]:
    """Aggregate normalized daily bars into Friday-stamped weekly OHLCV bars."""
    buckets: dict[date, list[DailyBar]] = defaultdict(list)
    for bar in daily_bars:
        if cutoff is not None and bar.date > cutoff:
            continue
        buckets[week_stamp_friday(bar.date)].append(bar)
    result: list[WeeklyBar] = []
    for week_date in sorted(buckets):
        bars = sorted(buckets[week_date], key=lambda item: item.date)
        week_start = min(bars[0].date, week_date)
        result.append(
            WeeklyBar(
                date=week_date,
                open=bars[0].open,
                high=max(item.high for item in bars),
                low=min(item.low for item in bars),
                close=bars[-1].close,
                volume=sum(item.volume for item in bars),
                week_start_date=week_start,
            )
        )
    return result


def write_daily_csv(
    path: str | Path,
    bars: Sequence[DailyBar],
    split_events: Sequence[tuple[date, float]] = (),
    *,
    action_metadata_available: bool | None = None,
) -> None:
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, temp_name = tempfile.mkstemp(prefix=f".{target.name}.", suffix=".tmp", dir=str(target.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="") as handle:
            writer = csv.writer(handle, lineterminator="\n")
            has_action_metadata = action_metadata_available
            if has_action_metadata is None:
                has_action_metadata = bool(split_events) or any(
                    bar.adj_close is not None or bar.stock_splits is not None or bar.dividends is not None
                    for bar in bars
                )
            if has_action_metadata:
                writer.writerow(
                    ["Date", "Open", "High", "Low", "Close", "Adj Close", "Volume", "Dividends", "Stock Splits"]
                )
            else:
                writer.writerow(["Date", "Open", "High", "Low", "Close", "Volume"])
            split_by_date = dict(split_events)
            for bar in bars:
                values = [
                    bar.date.isoformat(),
                    repr(bar.open),
                    repr(bar.high),
                    repr(bar.low),
                    repr(bar.close),
                    repr(bar.volume),
                ]
                if has_action_metadata:
                    values.insert(5, "" if bar.adj_close is None else repr(bar.adj_close))
                    values.extend(
                        [
                            "" if bar.dividends is None else repr(bar.dividends),
                            "" if bar.stock_splits is None else repr(bar.stock_splits),
                        ]
                    )
                writer.writerow(values)
            bar_dates = {bar.date for bar in bars}
            for event_date, ratio in sorted(split_by_date.items()):
                if has_action_metadata and event_date not in bar_dates:
                    writer.writerow([event_date.isoformat(), "", "", "", "", "", "", "", repr(ratio)])
        os.replace(temp_name, target)
    except Exception:
        try:
            os.unlink(temp_name)
        except OSError:
            pass
        raise


class DailyProvider:
    def fetch_raw(self, symbol: str) -> Iterable[Mapping[str, Any] | Sequence[Any]]:  # pragma: no cover
        raise NotImplementedError


class FixtureYFinanceProvider(DailyProvider):
    """Reads daily CSVs from a fixture directory."""

    def __init__(self, root: str | Path, *, symbol_files: Mapping[str, str | Path] | None = None):
        self.root = Path(root)
        self.symbol_files = dict(symbol_files or {})

    def _candidate_paths(self, symbol: str) -> list[Path]:
        if symbol in self.symbol_files:
            return [Path(self.symbol_files[symbol])]
        roots = [self.root]
        nested = self.root / "yfinance"
        if nested.is_dir():
            roots.append(nested)
        stripped = symbol.lstrip("^")
        patterns = [
            f"{symbol}.csv",
            f"{symbol}_daily_*.csv",
            f"{stripped}.csv",
            f"{stripped}_daily_*.csv",
        ]
        matches: list[Path] = []
        seen: set[Path] = set()
        for root in roots:
            if not root.is_dir():
                continue
            for pattern in patterns:
                for path in sorted(root.glob(pattern)):
                    resolved = path.resolve()
                    if resolved not in seen:
                        seen.add(resolved)
                        matches.append(path)
        return matches

    def resolve_symbol_path(self, symbol: str) -> Path | None:
        candidates = self._candidate_paths(symbol)
        return candidates[0] if candidates else None

    def fetch_raw(self, symbol: str) -> Iterable[Mapping[str, Any] | Sequence[Any]]:
        path = self.resolve_symbol_path(symbol)
        if path is None or not path.is_file():
            raise SymbolNotFoundError(f"no yfinance fixture CSV for {symbol}")
        return load_daily_csv(path)


class LiveYFinanceProvider(DailyProvider):
    """Fetches max daily history from yfinance using the approved baseline."""

    def __init__(self, *, auto_adjust: bool = False, price_column: str = PRICE_COLUMN):
        verify_adjustment_baseline(auto_adjust=auto_adjust, price_column=price_column)
        self.auto_adjust = auto_adjust
        self.price_column = price_column

    def fetch_raw(self, symbol: str) -> Iterable[Mapping[str, Any] | Sequence[Any]]:
        verify_adjustment_baseline(auto_adjust=self.auto_adjust, price_column=self.price_column)
        try:
            import yfinance as yf
        except ImportError as exc:  # pragma: no cover - runtime dependency
            raise RuntimeError("yfinance is not installed; install pipeline dependencies") from exc

        ticker = yf.Ticker(symbol)
        frame = ticker.history(period="max", interval="1d", auto_adjust=False, actions=True)
        if frame is None or getattr(frame, "empty", True):
            raise SymbolNotFoundError(f"no daily history returned for {symbol}")
        if getattr(frame.columns, "nlevels", 1) > 1:
            frame.columns = [column[0] if isinstance(column, tuple) else column for column in frame.columns]
        reset = frame.reset_index()
        date_column = None
        for candidate in ("Date", "Datetime", "index"):
            if candidate in reset.columns:
                date_column = candidate
                break
        if date_column is None:
            date_column = reset.columns[0]
        action_columns = {
            "Adj Close": "Adj Close",
            "Dividends": "Dividends",
            "Stock Splits": "Stock Splits",
        }
        records: list[dict[str, Any]] = []
        for row in reset.to_dict("records"):
            record = {
                "Date": row.get(date_column),
                "Open": row.get("Open"),
                "High": row.get("High"),
                "Low": row.get("Low"),
                "Close": row.get("Close"),
                "Volume": row.get("Volume"),
            }
            for output_name, frame_name in action_columns.items():
                if frame_name in reset.columns:
                    record[output_name] = row.get(frame_name)
            records.append(record)
        return records


class YFinanceClient:
    """Symbol fetch coordinator with retries, pacing, cache, and per-symbol isolation."""

    def __init__(
        self,
        provider: DailyProvider,
        *,
        max_attempts: int = 3,
        retry_backoff_seconds: float = 1.0,
        request_delay_seconds: float = 0.15,
        cache_dir: str | Path | None = None,
        sleep: Any = time.sleep,
        monotonic: Any = time.monotonic,
    ):
        if max_attempts < 1:
            raise ValueError("max_attempts must be positive")
        self.provider = provider
        self.max_attempts = max_attempts
        self.retry_backoff_seconds = max(0.0, retry_backoff_seconds)
        self.request_delay_seconds = max(0.0, request_delay_seconds)
        self.cache_dir = Path(cache_dir) if cache_dir is not None else None
        self._sleep = sleep
        self._monotonic = monotonic
        self._request_lock = threading.Lock()
        self._next_request_at = 0.0

    def _fetch_raw_paced(self, symbol: str) -> Iterable[Mapping[str, Any] | Sequence[Any]]:
        with self._request_lock:
            now = self._monotonic()
            wait_seconds = self._next_request_at - now
            if wait_seconds > 0:
                self._sleep(wait_seconds)
            self._next_request_at = self._monotonic() + self.request_delay_seconds
            return self.provider.fetch_raw(symbol)

    def _cache_path(self, symbol: str) -> Path | None:
        if self.cache_dir is None:
            return None
        safe = "".join(ch if ch.isalnum() or ch in "._-" else "_" for ch in symbol)
        return self.cache_dir / f"{safe}.csv"

    def fetch_symbol(self, symbol: str) -> tuple[list[DailyBar], NormalizationResult]:
        cache_path = self._cache_path(symbol)
        if cache_path is not None and cache_path.is_file():
            cached = read_normalized_csv(cache_path)
            if cached.action_metadata_available or not isinstance(self.provider, LiveYFinanceProvider):
                return list(cached.bars), cached

        last_error: Exception | None = None
        for attempt in range(1, self.max_attempts + 1):
            try:
                raw_rows = self._fetch_raw_paced(symbol)
                normalized = normalize_daily_bars(raw_rows)
                bars = list(normalized.bars)
                if (
                    cache_path is not None
                    and bars
                    and normalized.dropped_rows == 0
                    and normalized.invalid_rows == 0
                ):
                    write_daily_csv(
                        cache_path,
                        bars,
                        normalized.split_events,
                        action_metadata_available=normalized.action_metadata_available,
                    )
                return bars, normalized
            except SymbolNotFoundError:
                return [], NormalizationResult(bars=(), dropped_rows=0)
            except DailyDataError:
                raise
            except Exception as exc:  # provider/network failure
                if _is_rate_limit_error(exc):
                    raise RateLimitFetchError(f"{symbol}: {exc}") from exc
                last_error = exc
                if attempt >= self.max_attempts:
                    break
                backoff = self.retry_backoff_seconds * (2 ** (attempt - 1))
                if backoff:
                    self._sleep(backoff)
        assert last_error is not None
        raise TransientFetchError(f"{symbol}: {last_error}") from last_error

    def fetch_exchange_candidate(
        self,
        exchange: str,
        symbol: str,
        *,
        min_bars: int = DEFAULT_MIN_BARS,
    ) -> tuple[CandidateResult, list[DailyBar]]:
        try:
            bars, normalization = self.fetch_symbol(symbol)
        except DailyDataError as exc:
            return (
                CandidateResult(
                    exchange=exchange,
                    bars=0,
                    error=f"invalid daily history: {exc}",
                    error_kind="invalid_data",
                    data_quality_warnings=(f"Malformed daily history: {exc}",),
                ),
                [],
            )
        except RateLimitFetchError as exc:
            return (
                CandidateResult(
                    exchange=exchange,
                    bars=0,
                    error=str(exc),
                    error_kind="rate_limited",
                ),
                [],
            )
        except TransientFetchError as exc:
            return (
                CandidateResult(
                    exchange=exchange,
                    bars=0,
                    error=str(exc),
                    error_kind="transient",
                ),
                [],
            )

        quality_warnings = []
        if normalization.dropped_rows:
            quality_warnings.append(
                f"Dropped {normalization.dropped_rows} incomplete daily row(s)."
            )
        if normalization.invalid_rows:
            quality_warnings.append(
                f"Dropped {normalization.invalid_rows} malformed or conflicting daily row(s)."
            )
        quality_warnings.extend(normalization.action_warnings)
        if isinstance(self.provider, LiveYFinanceProvider) and not normalization.action_metadata_available:
            quality_warnings.append(
                "Yahoo split-action metadata was unavailable; historical price-scale changes could not be audited."
            )

        if not bars:
            invalid_only = normalization.invalid_rows > 0
            return (
                CandidateResult(
                    exchange=exchange,
                    bars=0,
                    error=(
                        "no valid daily rows remained after validation"
                        if invalid_only
                        else "symbol/history not found"
                    ),
                    error_kind="invalid_data" if invalid_only else "not_found",
                    data_quality_warnings=tuple(quality_warnings),
                    split_events=normalization.split_events,
                ),
                [],
            )
        candidate = CandidateResult(
            exchange=exchange,
            bars=len(bars),
            start=bars[0].date,
            end=bars[-1].date,
            error=None,
            error_kind=None if len(bars) >= min_bars else "too_short",
            data_quality_warnings=tuple(quality_warnings),
            split_events=normalization.split_events,
        )
        return candidate, bars

