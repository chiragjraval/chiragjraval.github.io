"""City series merge/upsert logic, preserving Java pipeline semantics."""

from __future__ import annotations

from collections.abc import Collection

from .models import QuarterObservation

BASE_YEAR_PRIORITY: dict[str, int] = {
    "2012-13": 1,
    "2017-18": 2,
    "2024-25": 3,
}


def _priority(base_year: str) -> int:
    priority = BASE_YEAR_PRIORITY.get(base_year)
    if priority is None:
        raise ValueError(f"Unsupported NHB base year: {base_year}")
    return priority


def _first_non_null(preferred, fallback):
    return preferred if preferred is not None else fallback


def _coalesce(preferred: QuarterObservation, fallback: QuarterObservation) -> QuarterObservation:
    return QuarterObservation(
        quarter_end=preferred.quarter_end,
        base_year=preferred.base_year,
        weighted_average_composite=_first_non_null(preferred.weighted_average_composite, fallback.weighted_average_composite),
        weighted_average_less_than_60=_first_non_null(preferred.weighted_average_less_than_60, fallback.weighted_average_less_than_60),
        weighted_average_60_to_110=_first_non_null(preferred.weighted_average_60_to_110, fallback.weighted_average_60_to_110),
        weighted_average_greater_than_110=_first_non_null(preferred.weighted_average_greater_than_110, fallback.weighted_average_greater_than_110),
        hfc_index=_first_non_null(preferred.hfc_index, fallback.hfc_index),
        source_endpoint=preferred.source_endpoint,
    )


def merge(observations: Collection[QuarterObservation]) -> list[QuarterObservation]:
    by_quarter: dict = {}
    for candidate in observations:
        candidate_priority = _priority(candidate.base_year)
        current = by_quarter.get(candidate.quarter_end)
        if current is None:
            by_quarter[candidate.quarter_end] = candidate
            continue
        current_priority = _priority(current.base_year)
        if candidate_priority > current_priority:
            by_quarter[candidate.quarter_end] = _coalesce(candidate, current)
        elif candidate_priority < current_priority:
            by_quarter[candidate.quarter_end] = _coalesce(current, candidate)
        elif candidate != current:
            raise ValueError(
                f"Conflicting observations for {candidate.quarter_end.isoformat()} from base year {candidate.base_year}"
            )
    return [by_quarter[k] for k in sorted(by_quarter.keys())]


def upsert(existing: Collection[QuarterObservation], incoming: Collection[QuarterObservation]) -> list[QuarterObservation]:
    by_quarter: dict = {}
    for observation in merge(existing):
        by_quarter[observation.quarter_end] = observation
    for observation in merge(incoming):
        current = by_quarter.get(observation.quarter_end)
        if current is None or _priority(observation.base_year) >= _priority(current.base_year):
            by_quarter[observation.quarter_end] = observation
    return [by_quarter[k] for k in sorted(by_quarter.keys())]
