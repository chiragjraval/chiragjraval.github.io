"""Models for the NHB Residex Python pipeline."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from decimal import Decimal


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
