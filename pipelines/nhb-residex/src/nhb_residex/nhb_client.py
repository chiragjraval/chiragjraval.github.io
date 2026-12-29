"""NHB Residex API client."""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass
from datetime import date
from decimal import Decimal, InvalidOperation
from typing import Any
from urllib.parse import urlencode, urlsplit, urlunsplit, parse_qsl

from .http_transport import HttpTransport
from .merge import merge
from .models import CityRef, QuarterObservation

LOGGER = logging.getLogger(__name__)

BASE_URL = "https://residex.nhbonline.org.in"
USER_AGENT = "Mozilla/5.0 (compatible; FinancialDataLab/1.0)"

BASE_YEAR_ENDPOINTS = [
    ("2024-25", "/DashboardBY2024/Get_NHBResiCersai_PriceTrend", False),
    ("2017-18", "/DashboardBY2018/Get_NHBResiCersai_PriceTrend", True),
    ("2012-13", "/DashboardBY2013/Get_NHBResiCersai_PriceTrend", True),
]


@dataclass(frozen=True)
class CatalogEntry:
    id: str
    name: str


def _headers(referer: str) -> dict[str, str]:
    return {
        "Accept": "application/json, text/javascript, */*; q=0.01",
        "User-Agent": USER_AGENT,
        "X-Requested-With": "XMLHttpRequest",
        "Referer": referer,
    }


def _with_query(url: str, params: dict[str, str]) -> str:
    parts = urlsplit(url)
    query = dict(parse_qsl(parts.query))
    query.update(params)
    return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(query), parts.fragment))


def _text(node: dict[str, Any], field: str) -> str:
    if field not in node or node[field] is None:
        raise IOError(f"Missing NHB field: {field}")
    return str(node[field]).strip()


def _decimal(node: Any, field: str) -> Decimal:
    if node is None:
        raise IOError(f"Missing numeric NHB field: {field}")
    raw = str(node).replace(",", "").strip()
    try:
        return Decimal(raw)
    except (InvalidOperation, ValueError) as exc:
        raise IOError(f"Invalid numeric NHB field {field}: {node}") from exc


def _optional_decimal(node: Any, field: str) -> Decimal | None:
    if node is None:
        return None
    if isinstance(node, str) and node.strip() == "":
        return None
    return _decimal(node, field)


def _validate_positive(value: Decimal | None, field: str, quarter_end: date) -> None:
    if value is not None and value <= 0:
        raise IOError(f"NHB {field} must be greater than zero for {quarter_end.isoformat()}")


def _optional_area_price(node: Any, field: str, quarter_end: date, zero_area_prices: list[str]) -> Decimal | None:
    value = _optional_decimal(node, field)
    if value is None:
        return None
    if value < 0:
        raise IOError(f"NHB {field} must not be negative for {quarter_end.isoformat()}")
    if value == 0:
        zero_area_prices.append(f"{field} for {quarter_end.isoformat()}")
        return None
    return value


def _validate_quarter_end(d: date, source_value: str) -> date:
    if d.month not in (3, 6, 9, 12):
        raise IOError(f"NHB date is not a quarter end: {source_value}")
    # must be end of month
    import calendar
    if d.day != calendar.monthrange(d.year, d.month)[1]:
        raise IOError(f"NHB date is not a quarter end: {source_value}")
    return d


def parse_quarter_end(value: str) -> date:
    # ISO date
    try:
        d = date.fromisoformat(value)
        return _validate_quarter_end(d, value)
    except ValueError:
        pass
    # other formats
    import re
    from datetime import datetime
    for fmt in ("%b-%Y", "%b %Y", "%Y-%b", "%Y-%m"):
        try:
            dt = datetime.strptime(value, fmt)
            # YearMonth-like: use end of month
            import calendar
            last_day = calendar.monthrange(dt.year, dt.month)[1]
            return _validate_quarter_end(date(dt.year, dt.month, last_day), value)
        except ValueError:
            continue
    raise IOError(f"Unsupported NHB quarter value: {value}")


def is_successful(status: Any) -> bool:
    if isinstance(status, bool):
        return status
    if isinstance(status, (int, float)):
        return int(status) == 1
    if isinstance(status, str):
        return status == "1" or status.lower() == "success"
    return False


def parse_catalog(response: str) -> list[CatalogEntry]:
    root = json.loads(response.lstrip('\ufeff'))
    entries = root if isinstance(root, list) else root.get("data")
    if not isinstance(entries, list):
        raise IOError("Unexpected NHB catalog response shape")
    catalog: list[CatalogEntry] = []
    for entry in entries:
        if not isinstance(entry, dict):
            raise IOError("Unexpected NHB catalog entry shape")
        entry_id = _text(entry, "value")
        name = _text(entry, "text")
        if not entry_id or not name:
            raise IOError("NHB catalog entry is missing value or text")
        import re
        if not re.fullmatch(r"[A-Za-z0-9_-]+", entry_id):
            raise IOError(f"NHB catalog entry has an invalid identifier: {entry_id}")
        catalog.append(CatalogEntry(id=entry_id, name=name))
    return catalog


def parse_trend_response(response: str, base_year: str, source_endpoint: str = "fixture", city: CityRef | None = None) -> list[QuarterObservation]:
    root = json.loads(response.lstrip('\ufeff'))
    if not isinstance(root, dict):
        raise IOError("Unexpected NHB trend response shape")
    status = root.get("status")
    if not is_successful(status):
        raise IOError(f"NHB trend request failed with status {status}")
    rows = root.get("data")
    if isinstance(rows, str):
        rows = json.loads(rows)
    if not isinstance(rows, list):
        raise IOError("Unexpected NHB trend response data shape")

    observations: list[QuarterObservation] = []
    missing_price_quarters: list[date] = []
    zero_area_prices: list[str] = []
    for row in rows:
        if not isinstance(row, dict):
            raise IOError("Unexpected NHB trend row shape")
        method_id = row.get("PRICE_METHOD_ID")
        if method_id is not None:
            method_decimal = _decimal(method_id, "PRICE_METHOD_ID")
            if method_decimal != Decimal("2"):
                raise IOError(f"Unexpected NHB price method: {method_id}")

        quarter_end = parse_quarter_end(_text(row, "QTR_YEAR"))
        composite = _optional_decimal(row.get("WTAVG_COMPOSITE"), "WTAVG_COMPOSITE")
        less_than_60 = _optional_area_price(row.get("WTAVG_LESSTHAN60"), "WTAVG_LESSTHAN60", quarter_end, zero_area_prices)
        from_60_to_110 = _optional_area_price(row.get("WTAVG_60TO110"), "WTAVG_60TO110", quarter_end, zero_area_prices)
        greater_than_110 = _optional_area_price(row.get("WTAVG_GREATER110"), "WTAVG_GREATER110", quarter_end, zero_area_prices)
        if composite is None and less_than_60 is None and from_60_to_110 is None and greater_than_110 is None:
            missing_price_quarters.append(quarter_end)
            continue
        _validate_positive(composite, "WTAVG_COMPOSITE", quarter_end)
        index = _optional_decimal(row.get("HFC_INDEX"), "HFC_INDEX")
        if index is not None and index <= 0:
            raise IOError(f"NHB index must be greater than zero for {quarter_end.isoformat()}")
        observations.append(
            QuarterObservation(
                quarter_end=quarter_end,
                base_year=base_year,
                weighted_average_composite=composite,
                weighted_average_less_than_60=less_than_60,
                weighted_average_60_to_110=from_60_to_110,
                weighted_average_greater_than_110=greater_than_110,
                hfc_index=index,
                source_endpoint=source_endpoint,
            )
        )

    if zero_area_prices:
        LOGGER.warning(
            "Ignored %s zero NHB carpet-area price value(s) for city %s base year %s from %s: %s",
            len(zero_area_prices),
            city.city_name if city else "unknown",
            base_year,
            source_endpoint,
            zero_area_prices,
        )
    if missing_price_quarters:
        LOGGER.warning(
            "Skipped %s NHB row(s) without carpet-area prices for city %s base year %s from %s: %s",
            len(missing_price_quarters),
            city.city_name if city else "unknown",
            base_year,
            source_endpoint,
            missing_price_quarters,
        )
    return observations


class NhbResidexClient:
    def __init__(self, transport: HttpTransport):
        self.transport = transport

    def fetch_all_cities(self, max_cities: int = 0) -> dict[CityRef, list[QuarterObservation]]:
        if max_cities < 0:
            raise ValueError("maxCities must not be negative")
        states = parse_catalog(self.transport.get(BASE_URL + "/ApplicationUtilities/GetState", _headers(BASE_URL + "/DashboardBY2024/DashboardBY2024")))
        if not states:
            raise IOError("NHB returned an empty state catalog")

        results: dict[CityRef, list[QuarterObservation]] = {}
        for state in states:
            city_url = _with_query(BASE_URL + "/ApplicationUtilities/GetCity", {"State": state.id})
            cities = parse_catalog(self.transport.get(city_url, _headers(BASE_URL + "/DashboardBY2024/DashboardBY2024")))
            for city in cities:
                if max_cities > 0 and len(results) >= max_cities:
                    break
                city_ref = CityRef(state_id=state.id, state_name=state.name, city_id=city.id, city_name=city.name)
                city_observations: list[QuarterObservation] = []
                for base_year, path, include_earlier_history in BASE_YEAR_ENDPOINTS:
                    form = {
                        "reporttype": "CITY",
                        "lookup": "HFC",
                        "cityid": city.id,
                        "pincode": "0",
                        "wardid": "0",
                        "pricemtdid": "2",
                        "locid": "0",
                    }
                    if include_earlier_history:
                        form["chkbefore1718"] = "1"
                    page_name = path.split("/")[1]
                    page_url = f"{BASE_URL}/{page_name}/{page_name}"
                    response = self.transport.post_form(BASE_URL + path, _headers(page_url), form)
                    try:
                        city_observations.extend(parse_trend_response(response, base_year, path, city_ref))
                    except Exception as exc:
                        raise IOError(
                            f"Failed to parse NHB data for {city_ref} base year {base_year} from {path}: {exc}"
                        ) from exc
                merged = merge(city_observations)
                if not merged:
                    raise IOError(f"NHB returned no observations for city {city_ref}")
                results[city_ref] = merged
            if max_cities > 0 and len(results) >= max_cities:
                break

        if not results:
            raise IOError("NHB returned no city observations")
        return results
