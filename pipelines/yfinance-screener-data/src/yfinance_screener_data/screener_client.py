"""Screener.in universe, fundamentals, and index chart client/parsers."""

from __future__ import annotations

import json
import math
import re
import threading
import time
import urllib.error
import urllib.request
from contextlib import nullcontext
from dataclasses import dataclass
from datetime import date, datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from typing import Any, Mapping, Sequence
from urllib.parse import parse_qs, urlsplit

from bs4 import BeautifulSoup

from .models import (
    CompanyAttributes,
    IndexData,
    IndexDefinition,
    IndexWeeklyPoint,
    QuarterlyResult,
    ScreenerEntityRef,
    WeeklyPricePoint,
)

MIN_WEEKLY_GAP_DAYS = 5
MAX_ABSOLUTE_IRREGULAR_OBSERVATIONS = 2
MAX_IRREGULAR_OBSERVATION_RATIO = 0.05
_DEFAULT_REQUEST_SCOPE = "default"
_COMPANY_PROFILE_SCOPE = "company-profile"
_RESULTS_PATTERN = re.compile(r"([\d,]+)\s+results found: Showing page\s+(\d+)\s+of\s+(\d+)")
_COMPANY_CODE_PATTERN = re.compile(r"/company/([^/?#]+)")
_COMPANY_ID_PATTERN = re.compile(r"/api/company/([^/?#]+)/chart")


class ScreenerParseError(ValueError):
    """Raised when Screener HTML/JSON does not match the expected shape."""


@dataclass(frozen=True)
class TotalResults:
    total_companies: int
    total_pages: int

    def __post_init__(self) -> None:
        if self.total_companies < 0 or self.total_pages < 1:
            raise ValueError("Invalid total results metadata")

    @classmethod
    def empty(cls) -> "TotalResults":
        return cls(0, 1)


@dataclass(frozen=True)
class QueryResults:
    total_results: TotalResults
    entities: tuple[ScreenerEntityRef, ...]

    def entities_by_code(self) -> dict[str, ScreenerEntityRef]:
        by_code: dict[str, ScreenerEntityRef] = {}
        for entity in self.entities:
            by_code.setdefault(entity.company_code, entity)
        return by_code


def _read_json_object(json_text: str, response_label: str) -> dict[str, Any]:
    if json_text is None or not str(json_text).strip():
        raise ScreenerParseError(f"Empty Screener {response_label} response")
    try:
        root = json.loads(json_text)
    except json.JSONDecodeError as exc:
        raise ScreenerParseError(f"Invalid Screener {response_label} JSON") from exc
    if not isinstance(root, dict):
        raise ScreenerParseError(f"Screener {response_label} response is not a JSON object")
    return root


def looks_like_date(value: Any) -> bool:
    return isinstance(value, str) and len(value) >= 10 and value[4] == "-" and value[7] == "-"


def parse_screener_date(value: Any, context: str) -> date:
    if not isinstance(value, str):
        raise ScreenerParseError(f"Invalid date in Screener {context}: {value}")
    try:
        return date.fromisoformat(value.strip())
    except ValueError as exc:
        raise ScreenerParseError(f"Invalid date in Screener {context}: {value}") from exc


def parse_nullable_number(node: Any, context: str) -> float | None:
    if node is None:
        return None
    if isinstance(node, bool):
        raise ScreenerParseError(f"Unsupported numeric value in Screener {context}: {node!r}")
    if isinstance(node, (int, float)):
        value = float(node)
        if not math.isfinite(value):
            raise ScreenerParseError(f"Non-finite numeric value in Screener {context}")
        return value
    if isinstance(node, str):
        text = node.strip().replace(",", "")
        if not text:
            return None
        try:
            value = float(text)
        except ValueError as exc:
            raise ScreenerParseError(f"Invalid numeric value in Screener {context}: {node}") from exc
        if not math.isfinite(value):
            raise ScreenerParseError(f"Non-finite numeric value in Screener {context}")
        return value
    raise ScreenerParseError(f"Unsupported numeric value in Screener {context}: {node!r}")


def _date_value_row(row: Any, context: str) -> tuple[date, float | None, int]:
    if not isinstance(row, list) or len(row) < 2:
        raise ScreenerParseError(f"Invalid Screener {context} row: {row!r}")
    first, second = row[0], row[1]
    if looks_like_date(first):
        return parse_screener_date(first, context), parse_nullable_number(second, f"{context} for {first}"), 1
    if looks_like_date(second):
        return parse_screener_date(second, context), parse_nullable_number(first, f"{context} for {second}"), 0
    raise ScreenerParseError(f"Invalid Screener {context} row date: {row!r}")


def normalize_weekly_cadence(values: Mapping[date, float], response_label: str) -> dict[date, float]:
    normalized: dict[date, float] = {}
    previous_kept: date | None = None
    dropped = 0
    for current_date in sorted(values):
        if previous_kept is not None and (current_date - previous_kept).days < MIN_WEEKLY_GAP_DAYS:
            dropped += 1
            continue
        normalized[current_date] = values[current_date]
        previous_kept = current_date
    max_dropped = max(
        MAX_ABSOLUTE_IRREGULAR_OBSERVATIONS,
        int(math.ceil(len(values) * MAX_IRREGULAR_OBSERVATION_RATIO)),
    )
    if len(normalized) < 2:
        raise ScreenerParseError(f"Screener {response_label} observations are not weekly")
    if dropped > max_dropped:
        raise ScreenerParseError(
            f"Screener {response_label} observations are not weekly: dropped "
            f"{dropped} of {len(values)} irregular observations"
        )
    return normalized


def parse_weekly_stock_response(json_text: str) -> list[WeeklyPricePoint]:
    root = _read_json_object(json_text, "stock price")
    meta = root.get("meta") if isinstance(root.get("meta"), dict) else {}
    has_weekly_metadata = "is_weekly" in meta and meta.get("is_weekly") is not None
    if has_weekly_metadata and not bool(meta.get("is_weekly", False)):
        raise ScreenerParseError("Screener stock price response is not weekly")

    datasets = root.get("datasets")
    if not isinstance(datasets, list):
        raise ScreenerParseError("Unexpected Screener stock price response shape: missing datasets")
    price_dataset: dict[str, Any] | None = None
    volume_dataset: dict[str, Any] | None = None
    for dataset in datasets:
        if not isinstance(dataset, dict):
            continue
        metric = str(dataset.get("metric", "")).strip()
        if metric.lower() == "price":
            price_dataset = dataset
        elif metric.lower() == "volume":
            volume_dataset = dataset
    if price_dataset is None or not isinstance(price_dataset.get("values"), list):
        raise ScreenerParseError("Screener response is missing the Price dataset")

    prices: dict[date, float] = {}
    for row in price_dataset["values"]:
        row_date, value, _ = _date_value_row(row, "Price")
        if value is None or value <= 0:
            raise ScreenerParseError(f"Screener Price must be positive for {row_date}")
        previous = prices.get(row_date)
        if previous is not None and previous != value:
            raise ScreenerParseError(f"Conflicting Screener Price values for {row_date}")
        prices.setdefault(row_date, value)
    if not prices:
        raise ScreenerParseError("Screener returned no weekly Price values")
    if not has_weekly_metadata and len(prices) < 2:
        raise ScreenerParseError("Screener returned too few dated values to verify weekly cadence")

    volumes: dict[date, float | None] = {}
    if volume_dataset is not None and isinstance(volume_dataset.get("values"), list):
        for row in volume_dataset["values"]:
            row_date, value, _ = _date_value_row(row, "Volume")
            if value is not None and value < 0:
                raise ScreenerParseError(f"Screener Volume must be non-negative for {row_date}")
            if row_date in volumes:
                if volumes[row_date] != value:
                    raise ScreenerParseError(f"Conflicting Screener Volume values for {row_date}")
            else:
                volumes[row_date] = value

    normalized = normalize_weekly_cadence(prices, "stock")
    return [WeeklyPricePoint(current_date, price, volumes.get(current_date)) for current_date, price in normalized.items()]


def parse_quarterly_response(json_text: str) -> list[QuarterlyResult]:
    root = _read_json_object(json_text, "quarterly results")
    datasets = root.get("datasets")
    if not isinstance(datasets, list):
        raise ScreenerParseError("Unexpected Screener quarterly response shape: missing datasets")
    known = {"quarter sales", "gpm", "opm", "npm"}
    metrics_by_date: dict[date, dict[str, float | None]] = {}
    for dataset in datasets:
        if not isinstance(dataset, dict):
            continue
        metric = str(dataset.get("metric", "")).strip()
        if not metric:
            metric = str(dataset.get("label", "")).strip()
        key = metric.lower()
        if key not in known:
            continue
        values = dataset.get("values")
        if not isinstance(values, list):
            raise ScreenerParseError(f"Screener quarterly dataset is missing values for {metric}")
        for row in values:
            if not isinstance(row, list) or len(row) < 2:
                raise ScreenerParseError(f"Invalid Screener quarterly row: {row!r}")
            first, second = row[0], row[1]
            if looks_like_date(first):
                row_date = parse_screener_date(first, "quarterly results")
                value_node = second
            elif looks_like_date(second):
                row_date = parse_screener_date(second, "quarterly results")
                value_node = first
            else:
                raise ScreenerParseError(f"Invalid Screener quarterly row date: {row!r}")
            value = parse_nullable_number(value_node, f"quarterly {metric} for {row_date}")
            metrics = metrics_by_date.setdefault(row_date, {})
            if key in metrics:
                if metrics[key] != value:
                    raise ScreenerParseError(f"Conflicting Screener quarterly {metric} values for {row_date}")
            else:
                metrics[key] = value

    return [
        QuarterlyResult.from_metrics(
            current_date,
            metrics.get("quarter sales"),
            metrics.get("gpm"),
            metrics.get("opm"),
            metrics.get("npm"),
        )
        for current_date, metrics in sorted(metrics_by_date.items())
    ]


def parse_index_chart_response(json_text: str) -> list[IndexWeeklyPoint]:
    root = _read_json_object(json_text, "index price")
    meta = root.get("meta") if isinstance(root.get("meta"), dict) else {}
    has_weekly_metadata = "is_weekly" in meta and meta.get("is_weekly") is not None
    if has_weekly_metadata and not bool(meta.get("is_weekly", False)):
        raise ScreenerParseError("Screener index price response is not weekly")
    datasets = root.get("datasets")
    if not isinstance(datasets, list):
        raise ScreenerParseError("Unexpected Screener index response shape: missing datasets")
    price_dataset: dict[str, Any] | None = None
    for dataset in datasets:
        if not isinstance(dataset, dict):
            continue
        metric = str(dataset.get("metric", "")).strip()
        label = str(dataset.get("label", "")).strip()
        if metric.lower() == "index price" or (not metric and label.lower() == "index price"):
            price_dataset = dataset
            break
    if price_dataset is None or not isinstance(price_dataset.get("values"), list):
        raise ScreenerParseError("Screener response is missing the Index Price dataset")

    by_date: dict[date, float] = {}
    for pair in price_dataset["values"]:
        if not isinstance(pair, list) or len(pair) != 2:
            raise ScreenerParseError(f"Invalid Screener Index Price row: {pair!r}")
        first, second = pair[0], pair[1]
        if looks_like_date(first):
            row_date = parse_screener_date(first, "index price")
            value_node = second
        elif looks_like_date(second):
            row_date = parse_screener_date(second, "index price")
            value_node = first
        else:
            raise ScreenerParseError(f"Invalid Screener Index Price row: {pair!r}")
        value = parse_nullable_number(value_node, f"Index Price for {row_date}")
        if value is None or value <= 0:
            raise ScreenerParseError(f"Screener index value must be positive for {row_date}")
        previous = by_date.get(row_date)
        if previous is not None and previous != value:
            raise ScreenerParseError(f"Conflicting Screener index values for {row_date}")
        by_date.setdefault(row_date, value)
    if not by_date:
        raise ScreenerParseError("Screener returned no weekly Index Price values")
    if not has_weekly_metadata and len(by_date) < 2:
        raise ScreenerParseError("Screener returned too few dated values to verify weekly cadence")
    normalized = normalize_weekly_cadence(by_date, "index")
    return [IndexWeeklyPoint(date=current_date, price=price, week_start_date=current_date) for current_date, price in normalized.items()]


def parse_total_results(html: str) -> TotalResults:
    soup = BeautifulSoup(html, "html.parser")
    for element in soup.find_all(True):
        text = element.get_text(" ", strip=True)
        match = _RESULTS_PATTERN.search(text)
        if match:
            return TotalResults(
                total_companies=int(match.group(1).replace(",", "")),
                total_pages=int(match.group(3)),
            )
    return TotalResults.empty()


def parse_query_page(html: str) -> tuple[TotalResults, list[ScreenerEntityRef]]:
    soup = BeautifulSoup(html, "html.parser")
    total_results = parse_total_results(html)
    entities: list[ScreenerEntityRef] = []
    for row in soup.select("table tbody tr"):
        link = row.select_one("a[href*='/company/']")
        if link is None:
            # BeautifulSoup's selector engine accepts the unquoted Java form too.
            link = row.select_one("a[href*='/company/']")
        if link is None:
            continue
        href = str(link.get("href", "")).strip()
        match = _COMPANY_CODE_PATTERN.search(href)
        if not match:
            continue
        company_code = match.group(1).strip()
        if not company_code:
            continue
        company_name = link.get_text(" ", strip=True).strip()
        data_id = str(row.get("data-row-company-id", "")).strip()
        screener_id = data_id if data_id else company_code
        entities.append(
            ScreenerEntityRef(
                screener_company_id=screener_id,
                company_code=company_code,
                company_name=company_name,
                company_link=href,
            )
        )
    return total_results, entities


def _clean_numeric_text(raw: str) -> str:
    return re.sub(r"[^0-9.\-]", "", raw)


def extract_company_numeric(html_or_soup: str | BeautifulSoup, attribute_name: str) -> float | None:
    soup = BeautifulSoup(html_or_soup, "html.parser") if isinstance(html_or_soup, str) else html_or_soup
    raw_value: str | None = None
    for span in soup.find_all("span"):
        span_text = span.get_text(" ", strip=True)
        if attribute_name not in span_text:
            continue
        next_element = span.find_next_sibling()
        if next_element is not None and next_element.name == "span":
            nested = next_element.select_one("span.number")
            value = (nested or next_element).get_text(" ", strip=True) if nested is not None else next_element.get_text(" ", strip=True)
            if value:
                raw_value = value
                break
        parent = span.parent
        if parent is not None:
            sibling_spans = parent.find_all("span")
            for index, sibling in enumerate(sibling_spans):
                if sibling is span and index + 1 < len(sibling_spans):
                    value = sibling_spans[index + 1].get_text(" ", strip=True)
                    if value:
                        raw_value = value
                        break
            if raw_value:
                break
            parent_next = parent.find_next_sibling()
            if parent_next is not None:
                first_span = parent_next.find("span")
                if first_span is not None:
                    value = first_span.get_text(" ", strip=True)
                    if value:
                        raw_value = value
                        break
    if raw_value is None:
        return None
    cleaned = _clean_numeric_text(raw_value)
    if not cleaned or cleaned in {"-", "."}:
        return None
    try:
        parsed = float(cleaned)
    except ValueError:
        return None
    return parsed if math.isfinite(parsed) else None


def parse_company_attributes(entity: ScreenerEntityRef, html: str) -> CompanyAttributes:
    soup = BeautifulSoup(html, "html.parser")
    market_cap = extract_company_numeric(soup, "Market Cap")
    pe_ratio = extract_company_numeric(soup, "Stock P/E")

    description = ""
    description_element = soup.select_one(
        "div[class*='description'], div[class*='about'], div[class*='overview']"
    )
    if description_element is not None:
        description = description_element.get_text(" ", strip=True).strip()
    if not description:
        for paragraph in soup.find_all("p"):
            text = paragraph.get_text(" ", strip=True).strip()
            if len(text) > 50:
                description = text
                break
    return CompanyAttributes(
        company_code=entity.company_code,
        company_name=entity.company_name,
        market_cap=market_cap,
        pe_ratio=pe_ratio,
        description=description,
    )


def page_url(base_url: str, page: int) -> str:
    if page <= 1:
        return base_url
    return base_url + ("&page=" if "?" in base_url else "?page=") + str(page)


class ScreenerTransport:
    def fetch(self, url: str, headers: Mapping[str, str] | None = None) -> str:  # pragma: no cover - interface
        raise NotImplementedError


class FixtureScreenerTransport(ScreenerTransport):
    """Reads Screener HTML/JSON from a Java-compatible fixture directory."""

    def __init__(self, root: str | Path):
        self.root = Path(root)

    def _query_page_path(self, url: str) -> Path:
        parsed = urlsplit(url)
        params = parse_qs(parsed.query)
        page_values = params.get("page")
        page = int(page_values[0]) if page_values else 1
        return self.root / "query" / f"page-{page}.html"

    def _api_path(self, url: str) -> Path:
        parsed = urlsplit(url)
        match = _COMPANY_ID_PATTERN.search(parsed.path)
        if not match:
            raise FileNotFoundError(f"Unsupported Screener API fixture URL: {url}")
        company_id = match.group(1)
        params = parse_qs(parsed.query)
        query_value = " ".join(params.get("q", [""])).lower()
        if "index" in query_value:
            return self.root / "indices" / f"{company_id}.json"
        if "gpm" in query_value or "quarter" in query_value:
            return self.root / "companies" / company_id / "quarterly.json"
        return self.root / "companies" / company_id / "weekly.json"

    def _company_path(self, url: str) -> Path:
        parsed = urlsplit(url)
        match = re.search(r"/company/([^/?#]+)", parsed.path)
        if not match:
            raise FileNotFoundError(f"Unsupported Screener company fixture URL: {url}")
        slug = match.group(1)
        return self.root / "company" / f"{slug}.html"

    def resolve_path(self, url: str) -> Path:
        parsed = urlsplit(url)
        if "/api/company/" in parsed.path and "/chart" in parsed.path:
            return self._api_path(url)
        if "/company/" in parsed.path:
            return self._company_path(url)
        return self._query_page_path(url)

    def fetch(self, url: str, headers: Mapping[str, str] | None = None) -> str:
        path = self.resolve_path(url)
        if not path.is_file():
            raise FileNotFoundError(f"Fixture not found for {url}: {path}")
        return path.read_text(encoding="utf-8")


class LiveScreenerTransport(ScreenerTransport):
    """HTTP transport with separate pacing for company pages and Screener APIs."""

    DEFAULT_HEADERS = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/125.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
    }

    def __init__(
        self,
        *,
        max_attempts: int = 3,
        initial_backoff_seconds: float = 0.75,
        max_backoff_seconds: float = 8.0,
        request_delay_seconds: float = 1.0,
        profile_request_delay_seconds: float = 2.0,
        timeout_seconds: float = 30.0,
        sleep: Any = time.sleep,
        monotonic: Any = time.monotonic,
    ):
        if max_attempts < 1:
            raise ValueError("max_attempts must be positive")
        self.max_attempts = max_attempts
        self.initial_backoff_seconds = max(0.0, initial_backoff_seconds)
        self.max_backoff_seconds = max(0.0, max_backoff_seconds)
        self.request_delay_seconds = max(0.0, request_delay_seconds)
        self.profile_request_delay_seconds = max(0.0, profile_request_delay_seconds)
        self.timeout_seconds = timeout_seconds
        self._sleep = sleep
        self._monotonic = monotonic
        self._pacing_lock = threading.Lock()
        self._company_profile_lock = threading.Lock()
        self._next_request_at = {
            _DEFAULT_REQUEST_SCOPE: 0.0,
            _COMPANY_PROFILE_SCOPE: 0.0,
        }
        self._rate_limit_until = {
            _DEFAULT_REQUEST_SCOPE: 0.0,
            _COMPANY_PROFILE_SCOPE: 0.0,
        }

    def _pace_request_start(self, scope: str) -> None:
        delay = (
            self.profile_request_delay_seconds
            if scope == _COMPANY_PROFILE_SCOPE
            else self.request_delay_seconds
        )
        while True:
            with self._pacing_lock:
                now = self._monotonic()
                start_at = max(
                    now,
                    self._next_request_at[scope],
                    self._rate_limit_until[scope],
                )
                wait_seconds = start_at - now
                if wait_seconds <= 0:
                    self._next_request_at[scope] = now + delay
                    return
            self._sleep(wait_seconds)

    def _defer_after_rate_limit(
        self,
        scope: str,
        retry_after: str | None,
        fallback: float,
    ) -> None:
        delay = fallback
        if retry_after:
            try:
                parsed_delay = float(retry_after)
                delay = max(0.0, parsed_delay) if math.isfinite(parsed_delay) else fallback
            except ValueError:
                try:
                    retry_at = parsedate_to_datetime(retry_after)
                    if retry_at.tzinfo is None:
                        retry_at = retry_at.replace(tzinfo=timezone.utc)
                    delay = max(0.0, (retry_at - datetime.now(timezone.utc)).total_seconds())
                except (TypeError, ValueError, OverflowError):
                    delay = fallback
        with self._pacing_lock:
            self._rate_limit_until[scope] = max(
                self._rate_limit_until[scope],
                self._monotonic() + delay,
            )

    def fetch(self, url: str, headers: Mapping[str, str] | None = None) -> str:
        merged_headers = dict(self.DEFAULT_HEADERS)
        if headers:
            merged_headers.update(headers)
        scope = (
            _COMPANY_PROFILE_SCOPE
            if urlsplit(url).path.startswith("/company/")
            else _DEFAULT_REQUEST_SCOPE
        )
        request_lock = (
            self._company_profile_lock
            if scope == _COMPANY_PROFILE_SCOPE
            else nullcontext()
        )
        with request_lock:
            return self._fetch_with_retries(url, merged_headers, scope)

    def _fetch_with_retries(
        self,
        url: str,
        headers: Mapping[str, str],
        scope: str,
    ) -> str:
        last_error: Exception | None = None
        for attempt in range(1, self.max_attempts + 1):
            try:
                self._pace_request_start(scope)
                request = urllib.request.Request(url, headers=headers)
                with urllib.request.urlopen(request, timeout=self.timeout_seconds) as response:
                    charset = response.headers.get_content_charset() or "utf-8"
                    text = response.read().decode(charset, errors="replace")
                return text
            except urllib.error.HTTPError as exc:
                last_error = exc
                retryable = exc.code == 429 or 500 <= exc.code <= 599
                backoff = min(
                    self.max_backoff_seconds,
                    self.initial_backoff_seconds * (2 ** (attempt - 1)),
                )
                if exc.code == 429:
                    retry_after = exc.headers.get("Retry-After") if exc.headers else None
                    backoff = min(
                        self.max_backoff_seconds,
                        max(2.0, self.initial_backoff_seconds * (2 ** (attempt - 1))),
                    )
                    self._defer_after_rate_limit(scope, retry_after, backoff)
                if not retryable or attempt >= self.max_attempts:
                    raise
            except (urllib.error.URLError, TimeoutError, OSError) as exc:
                last_error = exc
                if attempt >= self.max_attempts:
                    raise
                backoff = min(
                    self.max_backoff_seconds,
                    self.initial_backoff_seconds * (2 ** (attempt - 1)),
                )
            if backoff:
                self._sleep(backoff)
        assert last_error is not None
        raise last_error


class ScreenerClient:
    def __init__(self, transport: ScreenerTransport):
        self.transport = transport

    def fetch_universe(self, query_url: str, max_pages: int) -> QueryResults:
        if max_pages < 1:
            raise ValueError("max_pages must be positive")
        first_html: str | None = None
        try:
            first_html = self.transport.fetch(page_url(query_url, 1))
        except Exception:
            first_html = None
        total_results = parse_total_results(first_html) if first_html is not None else TotalResults.empty()
        pages_to_scan = min(total_results.total_pages, max_pages) if first_html is not None else 0
        results: dict[str, ScreenerEntityRef] = {}

        def add_rows(html: str) -> None:
            _, entities = parse_query_page(html)
            for entity in entities:
                results.setdefault(entity.company_code, entity)

        if first_html is not None:
            add_rows(first_html)
        for page in range(2, pages_to_scan + 1):
            try:
                add_rows(self.transport.fetch(page_url(query_url, page)))
            except Exception:
                continue
        return QueryResults(total_results=total_results, entities=tuple(results.values()))

    def fetch_company_attributes(self, entity: ScreenerEntityRef) -> CompanyAttributes:
        html = self.transport.fetch(entity.company_link)
        return parse_company_attributes(entity, html)

    def fetch_quarterly_results(self, entity: ScreenerEntityRef) -> list[QuarterlyResult]:
        json_text = self.transport.fetch(
            entity.quarterly_results_url,
            headers={"Referer": entity.company_link},
        )
        return parse_quarterly_response(json_text)

    def fetch_weekly_stock_prices(self, entity: ScreenerEntityRef) -> list[WeeklyPricePoint]:
        json_text = self.transport.fetch(
            entity.weekly_price_url,
            headers={"Referer": entity.company_link},
        )
        return parse_weekly_stock_response(json_text)

    def fetch_index_data(self, definition: IndexDefinition) -> IndexData:
        try:
            json_text = self.transport.fetch(
                definition.index_price_url,
                headers={"Referer": definition.referer_url},
            )
            points = parse_index_chart_response(json_text)
        except FileNotFoundError:
            raise
        return IndexData(definition=definition, weekly_points=tuple(points))


def fetch_universe(
    transport: ScreenerTransport,
    query_url: str,
    max_pages: int,
) -> QueryResults:
    return ScreenerClient(transport).fetch_universe(query_url, max_pages)
