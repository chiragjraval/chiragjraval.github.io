"""IST market-week cutoff and formatting helpers matching the Java pipeline."""

from __future__ import annotations

import sys
import time as _time
from contextlib import contextmanager
from datetime import date, datetime, time, timedelta, timezone
from typing import Any, Callable, Iterable, Iterator, TextIO, TypeVar

try:
    from zoneinfo import ZoneInfo

    IST = ZoneInfo("Asia/Kolkata")
except Exception:  # pragma: no cover - Windows without tzdata fallback
    IST = timezone(timedelta(hours=5, minutes=30), name="IST")

MARKET_CLOSE = time(15, 30)
T = TypeVar("T")


def ensure_aware_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def completed_week_cutoff(now: datetime) -> date:
    """Latest Friday whose 15:30 IST close has passed."""
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    ist_now = now.astimezone(IST)
    local_date = ist_now.date()
    friday = local_date - timedelta(days=(local_date.weekday() - 4) % 7)
    if local_date.weekday() == 4 and ist_now.time().replace(tzinfo=None) < MARKET_CLOSE:
        return friday - timedelta(days=7)
    return friday


def week_stamp_friday(day: date) -> date:
    """Return the Friday of the Monday-Sunday week containing ``day``."""
    monday = day - timedelta(days=day.weekday())
    return monday + timedelta(days=4)


def up_to_date(points: Iterable[T], date_getter: Callable[[T], date | None], cutoff: date) -> list[T]:
    result: list[T] = []
    for point in points:
        point_date = date_getter(point)
        if point_date is not None and point_date <= cutoff:
            result.append(point)
    return result


def format_generated_at(now: datetime) -> str:
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    ist_now = now.astimezone(IST).replace(microsecond=0)
    return ist_now.strftime("%Y-%m-%dT%H:%M:%S")


def now_iso_timestamp(now: datetime | None = None) -> str:
    moment = now if now is not None else datetime.now(timezone.utc)
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return moment.isoformat()


def log_message(message: Any, *, file: TextIO | None = None, flush: bool = True) -> None:
    timestamp = datetime.now(timezone.utc).isoformat(timespec="milliseconds")
    destination = file if file is not None else sys.stdout
    for line in str(message).splitlines() or [""]:
        print(f"{timestamp} {line}", file=destination, flush=flush)


@contextmanager
def logged_stage(name: str) -> Iterator[None]:
    started = _time.monotonic()
    log_message(f"Stage started: {name}")
    try:
        yield
    except Exception:
        log_message(f"Stage failed after {_time.monotonic() - started:.2f}s: {name}")
        raise
    else:
        log_message(f"Stage completed in {_time.monotonic() - started:.2f}s: {name}")
