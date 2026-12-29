"""NHB Residex pipeline orchestration."""

from __future__ import annotations

import logging
from dataclasses import dataclass
from pathlib import Path

from .config import APPROVED_BENCHMARKS
from .http_transport import FixtureHttpTransport, PlaywrightHttpTransport
from .models import BenchmarkSeries
from .nhb_client import NhbResidexClient
from .output import write_all
from .shared_input import load_shared_index_dataset

LOGGER = logging.getLogger(__name__)


@dataclass
class PipelineOptions:
    environment: str = "TEST"
    fixtures: bool = True
    max_cities: int = 1
    confirm_prod: bool = False
    shared_data_dir: Path | None = None
    output_dir: Path | None = None
    fixture_root: Path = Path("pipelines/nhb-residex/sample-data")


def _default_output_dir(environment: str) -> Path:
    return Path("data") / "nhb-residex" / environment.lower()


def run(options: PipelineOptions) -> dict:
    env = options.environment.upper()
    if env not in {"TEST", "DEV", "PROD"}:
        raise ValueError("Environment must be TEST, DEV, or PROD")
    if env == "PROD" and not options.confirm_prod:
        raise ValueError("Production output requires --confirm-prod; this does not authorize publishing.")
    if env == "PROD" and options.fixtures:
        raise ValueError("PROD requires --live; fixture data cannot be written as production.")
    if options.fixtures and env != "TEST":
        raise ValueError("Fixtures can only be written to the TEST environment")
    if options.shared_data_dir is None:
        raise ValueError("--shared-data-dir is required")

    output_dir = options.output_dir or _default_output_dir(env)
    max_cities = options.max_cities
    # Preserve Java defaulting behavior: TEST/DEV default 1, PROD default all (0) unless specified.
    # Caller/CLI handles defaults; pipeline just uses what it receives.

    shared = load_shared_index_dataset(options.shared_data_dir)
    benchmarks: list[BenchmarkSeries] = list(shared.benchmarks)

    transport = FixtureHttpTransport(options.fixture_root) if options.fixtures else PlaywrightHttpTransport()
    try:
        client = NhbResidexClient(transport)
        cities = client.fetch_all_cities(max_cities)
    finally:
        transport.close()

    changed = write_all(cities, benchmarks, output_dir)
    return {
        "environment": env,
        "outputDir": str(output_dir),
        "sharedDataDir": str(shared.root),
        "cities": len(cities),
        "benchmarks": len(benchmarks),
        "changed": changed,
    }
