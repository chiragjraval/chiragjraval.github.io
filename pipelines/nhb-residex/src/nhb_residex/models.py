"""Models for the NHB Residex Python pipeline."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from typing import Any


@dataclass(frozen=True)
class BenchmarkDefinition:
    id: str
    name: str


@dataclass(frozen=True)
class IndexObservation:
    date: date
    value: Decimal


@dataclass(frozen=True)
class BenchmarkSeries:
    definition: BenchmarkDefinition
    observations: tuple[IndexObservation, ...]


@dataclass(frozen=True)
class CityRef:
    state_id: str
    state_name: str
    city_id: str
    city_name: str

    @property
    def file_id(self) -> str:
        return f"{self.state_id}-{self.city_id}"

    def to_json(self) -> dict[str, Any]:
        return {
            "stateId": self.state_id,
            "stateName": self.state_name,
            "cityId": self.city_id,
            "cityName": self.city_name,
        }


@dataclass(frozen=True)
class QuarterObservation:
    quarter_end: date
    base_year: str
    weighted_average_composite: Decimal | None
    weighted_average_less_than_60: Decimal | None
    weighted_average_60_to_110: Decimal | None
    weighted_average_greater_than_110: Decimal | None
    hfc_index: Decimal | None
    source_endpoint: str
