"""Shared data models for the yfinance Long-Term Breakout pipeline."""

from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import date
from typing import Any

SCREENER_BASE_URL = "https://www.screener.in"


def _require_non_blank(value: str | None, name: str) -> str:
    if value is None or not str(value).strip():
        raise ValueError(f"{name} must not be blank")
    return str(value).strip()


def _finite_or_none(value: float | None) -> float | None:
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError("numeric value must be a number or null")
    numeric = float(value)
    if not math.isfinite(numeric):
        raise ValueError("numeric value must be finite")
    return numeric


@dataclass(frozen=True)
class ScreenerEntityRef:
    screener_company_id: str
    company_code: str
    company_name: str = ""
    company_link: str = ""

    def __post_init__(self) -> None:
        object.__setattr__(
            self,
            "screener_company_id",
            _require_non_blank(self.screener_company_id, "screenerCompanyId"),
        )
        object.__setattr__(self, "company_code", _require_non_blank(self.company_code, "companyCode"))
        object.__setattr__(self, "company_name", (self.company_name or "").strip())
        object.__setattr__(
            self,
            "company_link",
            normalize_company_link(self.company_link, self.company_code),
        )

    @property
    def weekly_price_url(self) -> str:
        return (
            f"{SCREENER_BASE_URL}/api/company/{self.screener_company_id}/chart/"
            "?q=Price-DMA50-DMA200-Volume&days=10000&consolidated=true"
        )

    @property
    def quarterly_results_url(self) -> str:
        return (
            f"{SCREENER_BASE_URL}/api/company/{self.screener_company_id}/chart/"
            "?q=GPM-OPM-NPM-Quarter+Sales&days=10000&consolidated=true"
        )


def normalize_company_link(link: str | None, company_code: str) -> str:
    if link is None or not link.strip():
        return f"{SCREENER_BASE_URL}/company/{company_code}/"
    trimmed = link.strip()
    if trimmed.startswith("http://") or trimmed.startswith("https://"):
        return trimmed
    return SCREENER_BASE_URL + (trimmed if trimmed.startswith("/") else "/" + trimmed)


@dataclass(frozen=True)
class CompanyAttributes:
    company_code: str
    company_name: str
    market_cap: float | None
    pe_ratio: float | None
    description: str

    def __post_init__(self) -> None:
        object.__setattr__(self, "company_code", (self.company_code or "").strip())
        object.__setattr__(self, "company_name", (self.company_name or "").strip())
        object.__setattr__(self, "market_cap", _finite_or_none(self.market_cap))
        object.__setattr__(self, "pe_ratio", _finite_or_none(self.pe_ratio))
        object.__setattr__(self, "description", self.description or "")


@dataclass(frozen=True)
class QuarterlyResult:
    date: date
    sales: float | None
    gpm: float | None
    opm: float | None
    npm: float | None
    gross_profit: float | None
    operating_profit: float | None
    net_profit: float | None

    def __post_init__(self) -> None:
        if not isinstance(self.date, date):
            raise ValueError("date must be a date")
        for field_name in (
            "sales",
            "gpm",
            "opm",
            "npm",
            "gross_profit",
            "operating_profit",
            "net_profit",
        ):
            object.__setattr__(self, field_name, _finite_or_none(getattr(self, field_name)))

    @classmethod
    def from_metrics(
        cls,
        date_value: date,
        sales: float | None,
        gpm: float | None,
        opm: float | None,
        npm: float | None,
    ) -> "QuarterlyResult":
        return cls(
            date=date_value,
            sales=sales,
            gpm=gpm,
            opm=opm,
            npm=npm,
            gross_profit=absolute_value(sales, gpm),
            operating_profit=absolute_value(sales, opm),
            net_profit=absolute_value(sales, npm),
        )


def absolute_value(sales: float | None, margin_percent: float | None) -> float | None:
    if sales is None or margin_percent is None:
        return None
    return sales * margin_percent / 100.0


@dataclass(frozen=True)
class WeeklyPricePoint:
    date: date
    price: float
    volume: float | None = None


@dataclass(frozen=True)
class IndexWeeklyPoint:
    date: date
    price: float
    week_start_date: date | None = None

    def __post_init__(self) -> None:
        if not isinstance(self.date, date):
            raise ValueError("index weekly point date must be a date")
        if self.week_start_date is not None and not isinstance(self.week_start_date, date):
            raise ValueError("index weekly point week_start_date must be a date")
        if self.week_start_date is not None and self.week_start_date > self.date:
            raise ValueError("index weekly point week_start_date must not be after date")


@dataclass(frozen=True)
class DailyBar:
    date: date
    open: float
    high: float
    low: float
    close: float
    volume: float
    adj_close: float | None = None
    stock_splits: float | None = None
    dividends: float | None = None

    def __post_init__(self) -> None:
        if not isinstance(self.date, date):
            raise ValueError("daily bar date must be a date")
        for field_name in ("open", "high", "low", "close", "volume"):
            value = getattr(self, field_name)
            if isinstance(value, bool) or not isinstance(value, (int, float)):
                raise ValueError(f"daily bar {field_name} must be a number")
            numeric = float(value)
            if not math.isfinite(numeric):
                raise ValueError(f"daily bar {field_name} must be finite")
            object.__setattr__(self, field_name, numeric)
        if min(self.open, self.high, self.low, self.close) <= 0:
            raise ValueError("daily OHLC values must be positive")
        if self.volume < 0:
            raise ValueError("daily volume must be non-negative")
        for field_name in ("adj_close", "stock_splits", "dividends"):
            value = getattr(self, field_name)
            if value is None:
                continue
            if isinstance(value, bool) or not isinstance(value, (int, float)):
                raise ValueError(f"daily bar {field_name} must be a number or null")
            numeric = float(value)
            if not math.isfinite(numeric):
                raise ValueError(f"daily bar {field_name} must be finite")
            if field_name != "dividends" and numeric <= 0:
                raise ValueError(f"daily bar {field_name} must be positive")
            if field_name == "dividends" and numeric < 0:
                raise ValueError("daily bar dividends must be non-negative")
            object.__setattr__(self, field_name, numeric)


@dataclass(frozen=True)
class WeeklyBar:
    date: date
    open: float
    high: float
    low: float
    close: float
    volume: float
    week_start_date: date | None = None

    @property
    def price(self) -> float:
        return self.close

    def __post_init__(self) -> None:
        if not isinstance(self.date, date):
            raise ValueError("weekly bar date must be a date")
        for field_name in ("open", "high", "low", "close", "volume"):
            value = getattr(self, field_name)
            if isinstance(value, bool) or not isinstance(value, (int, float)):
                raise ValueError(f"weekly bar {field_name} must be a number")
            numeric = float(value)
            if not math.isfinite(numeric):
                raise ValueError(f"weekly bar {field_name} must be finite")
            object.__setattr__(self, field_name, numeric)
        if min(self.open, self.high, self.low, self.close) <= 0:
            raise ValueError("weekly OHLC values must be positive")
        if self.volume < 0:
            raise ValueError("weekly volume must be non-negative")
        if self.high < max(self.open, self.low, self.close) - 1e-9:
            raise ValueError("weekly high is below open/close/low")
        if self.low > min(self.open, self.high, self.close) + 1e-9:
            raise ValueError("weekly low is above open/close/high")
        if self.week_start_date is not None and not isinstance(self.week_start_date, date):
            raise ValueError("weekly bar week_start_date must be a date")
        if self.week_start_date is not None and self.week_start_date > self.date:
            raise ValueError("weekly bar week_start_date must not be after date")


@dataclass(frozen=True)
class IndexDefinition:
    id: str
    name: str
    screener_company_id: str
    company_page_slug: str

    def __post_init__(self) -> None:
        object.__setattr__(self, "id", _require_non_blank(self.id, "id"))
        object.__setattr__(self, "name", _require_non_blank(self.name, "name"))
        object.__setattr__(
            self,
            "screener_company_id",
            _require_non_blank(str(self.screener_company_id), "screenerCompanyId"),
        )
        object.__setattr__(
            self,
            "company_page_slug",
            _require_non_blank(self.company_page_slug, "companyPageSlug"),
        )

    @property
    def index_price_url(self) -> str:
        return (
            f"{SCREENER_BASE_URL}/api/company/{self.screener_company_id}/chart/"
            "?q=Index+Price-Index+DMA50-Index+DMA200&days=10000&consolidated=true"
        )

    @property
    def referer_url(self) -> str:
        return f"{SCREENER_BASE_URL}/company/{self.company_page_slug}/"


@dataclass(frozen=True)
class IndicesConfig:
    momentum_benchmark_id: str
    indices: tuple[IndexDefinition, ...]

    def __post_init__(self) -> None:
        benchmark_id = _require_non_blank(self.momentum_benchmark_id, "momentumBenchmarkId")
        object.__setattr__(self, "momentum_benchmark_id", benchmark_id)
        indices = tuple(self.indices)
        object.__setattr__(self, "indices", indices)
        if not indices:
            raise ValueError("indices must contain at least one index")
        ids = [item.id for item in indices]
        if len(ids) != len(set(ids)):
            raise ValueError("indices must have unique ids")
        if benchmark_id not in ids:
            raise ValueError(f"momentumBenchmarkId {benchmark_id!r} is not present in indices")

    @property
    def benchmark(self) -> IndexDefinition:
        for item in self.indices:
            if item.id == self.momentum_benchmark_id:
                return item
        raise ValueError(f"momentumBenchmarkId {self.momentum_benchmark_id!r} not found")


@dataclass(frozen=True)
class IndexData:
    definition: IndexDefinition
    weekly_points: tuple[IndexWeeklyPoint, ...]

    def __post_init__(self) -> None:
        points = tuple(self.weekly_points)
        if not points:
            raise ValueError("weekly_points must not be empty for collected index")
        object.__setattr__(self, "weekly_points", points)


@dataclass
class DataQuality:
    skipped_stocks: list[dict[str, str]]
    stocks_with_missing_fundamentals: int = 0

    def __init__(self) -> None:
        self.skipped_stocks = []
        self.stocks_with_missing_fundamentals = 0

    def record_skipped_stock(self, entity: ScreenerEntityRef | str, company_code: str | None, reason: str) -> None:
        if isinstance(entity, ScreenerEntityRef):
            company_id = entity.screener_company_id
            code = entity.company_code
        else:
            company_id = str(entity).strip()
            code = (company_code or "").strip()
        reason = (reason or "").strip()
        if not company_id:
            raise ValueError("screenerCompanyId must not be blank")
        if not code:
            raise ValueError("companyCode must not be blank")
        if not reason:
            raise ValueError("reason must not be blank")
        self.skipped_stocks.append(
            {
                "screenerCompanyId": company_id,
                "companyCode": code,
                "reason": reason,
            }
        )

    def record_missing_fundamentals(self) -> None:
        self.stocks_with_missing_fundamentals += 1

    def to_dict(self, mapping: dict[str, Any] | None = None) -> dict[str, Any]:
        result: dict[str, Any] = {
            "skippedStocks": [dict(item) for item in self.skipped_stocks],
            "stocksWithMissingFundamentals": self.stocks_with_missing_fundamentals,
        }
        if mapping is not None:
            result["mapping"] = mapping
        return result


@dataclass(frozen=True)
class CollectedStock:
    entity: ScreenerEntityRef
    attributes: CompanyAttributes | None
    weekly_bars: tuple[WeeklyBar, ...]
    quarterly_results: tuple[QuarterlyResult, ...]
    selected_symbol: str | None = None
    selected_exchange: str | None = None
    applied_overrides: tuple[dict[str, Any], ...] = ()
    applied_split_adjustments: tuple[dict[str, Any], ...] = ()
    daily_bars: tuple[DailyBar, ...] = ()
    data_quality_warnings: tuple[str, ...] = ()

    def __post_init__(self) -> None:
        bars = tuple(self.weekly_bars)
        if not bars:
            raise ValueError("weekly_bars must not be empty for a collected stock")
        object.__setattr__(self, "weekly_bars", bars)
        object.__setattr__(self, "quarterly_results", tuple(self.quarterly_results))
        object.__setattr__(self, "applied_overrides", tuple(self.applied_overrides))
        object.__setattr__(self, "applied_split_adjustments", tuple(self.applied_split_adjustments))
        object.__setattr__(self, "daily_bars", tuple(self.daily_bars))
        object.__setattr__(self, "data_quality_warnings", tuple(self.data_quality_warnings))

    @property
    def has_missing_fundamentals(self) -> bool:
        return len(self.quarterly_results) == 0
