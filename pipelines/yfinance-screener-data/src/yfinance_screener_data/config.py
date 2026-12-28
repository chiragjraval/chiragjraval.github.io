"""Configuration and path defaults for the shared YFinance screener data pipeline."""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

from .models import IndexDefinition, IndicesConfig
from .mapping_store import DEFAULT_MIN_BARS

REPO_ROOT = Path(__file__).resolve().parents[4]
PIPELINE_ROOT = REPO_ROOT / "pipelines" / "yfinance-screener-data"

DEFAULT_QUERY_LINK = "https://www.screener.in/screens/4162096/all-companies/"
# Reuse the canonical indices config from the LTB pipeline until it is moved.
DEFAULT_INDICES_FILE = REPO_ROOT / "pipelines" / "long-term-breakout-screener" / "config" / "indices.json"
DEFAULT_MAPPING_FILE = PIPELINE_ROOT / "config" / "yfinance-symbol-map.json"
DEFAULT_OVERRIDES_FILE = PIPELINE_ROOT / "config" / "corporate-action-overrides.json"
# Reuse existing Screener fixtures for source parsing compatibility.
DEFAULT_SCREENER_FIXTURE_DIR = (
    REPO_ROOT / "pipelines" / "long-term-breakout-screener-archive" / "src" / "test" / "resources" / "fixtures"
)
DEFAULT_YFINANCE_FIXTURE_DIR = PIPELINE_ROOT / "tests" / "fixtures" / "pipeline" / "yfinance"
DEFAULT_FIXTURE_MAPPING_FILE = PIPELINE_ROOT / "tests" / "fixtures" / "pipeline" / "yfinance-symbol-map.json"
DEFAULT_OUTPUT_ROOT = REPO_ROOT / "data" / "yfinance-screener-data"
DEFAULT_REQUEST_DELAY_MS = 1000


@dataclass
class PipelineConfig:
    mode: str = "fixtures"  # "live" or "fixtures"
    environment: str = "TEST"
    confirm_prod: bool = False
    help: bool = False
    query_link: str = DEFAULT_QUERY_LINK
    indices_file: Path = DEFAULT_INDICES_FILE
    mapping_file: Path | None = None
    overrides_file: Path = DEFAULT_OVERRIDES_FILE
    output_dir: Path = DEFAULT_OUTPUT_ROOT / "test"
    max_pages: int = 1
    max_entities: int | None = None
    request_delay_ms: int = DEFAULT_REQUEST_DELAY_MS
    fixture_dir: Path = DEFAULT_SCREENER_FIXTURE_DIR
    yfinance_fixture_dir: Path = DEFAULT_YFINANCE_FIXTURE_DIR
    retry_failed: bool = False
    cache_dir: Path | None = None
    save_mapping: bool | None = None
    fixed_now: datetime | None = None
    min_bars: int = DEFAULT_MIN_BARS
    yfinance_max_attempts: int = 3
    yfinance_backoff_seconds: float = 1.0

    @property
    def is_live(self) -> bool:
        return self.mode == "live"

    @property
    def is_fixtures(self) -> bool:
        return self.mode == "fixtures"

    @property
    def effective_mapping_file(self) -> Path:
        if self.mapping_file is not None:
            return self.mapping_file
        return DEFAULT_MAPPING_FILE if self.is_live else DEFAULT_FIXTURE_MAPPING_FILE

    @property
    def effective_save_mapping(self) -> bool:
        if self.save_mapping is not None:
            return self.save_mapping
        return self.is_live


def default_output_dir(environment: str) -> Path:
    return DEFAULT_OUTPUT_ROOT / environment.lower()


def load_indices_config(path: str | Path) -> IndicesConfig:
    source = Path(path)
    if not source.is_file():
        raise ValueError(f"Indices config file not found: {source}")
    try:
        root = json.loads(source.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise ValueError(f"Invalid JSON in indices config: {source}") from exc
    if not isinstance(root, dict):
        raise ValueError(f"Indices config root must be a JSON object: {source}")
    benchmark_id = root.get("momentumBenchmarkId")
    if not isinstance(benchmark_id, str) or not benchmark_id.strip():
        raise ValueError("root.momentumBenchmarkId must be a non-blank string")
    raw_indices = root.get("indices")
    if not isinstance(raw_indices, list) or not raw_indices:
        raise ValueError("Indices config 'indices' must be a non-empty array")
    definitions: list[IndexDefinition] = []
    for position, entry in enumerate(raw_indices):
        context = f"indices[{position}]"
        if not isinstance(entry, dict):
            raise ValueError(f"{context} must be a JSON object")
        for field in ("id", "name", "companyPageSlug"):
            value = entry.get(field)
            if not isinstance(value, str) or not value.strip():
                raise ValueError(f"{context}.{field} must be a non-blank string")
        screener_id = entry.get("screenerCompanyId")
        if isinstance(screener_id, bool) or not isinstance(screener_id, (str, int, float)):
            raise ValueError(f"{context}.screenerCompanyId must be a non-blank string or number")
        screener_text = str(screener_id).strip()
        if not screener_text:
            raise ValueError(f"{context}.screenerCompanyId must be a non-blank string or number")
        definitions.append(
            IndexDefinition(
                id=entry["id"].strip(),
                name=entry["name"].strip(),
                screener_company_id=screener_text,
                company_page_slug=entry["companyPageSlug"].strip(),
            )
        )
    return IndicesConfig(momentum_benchmark_id=benchmark_id.strip(), indices=tuple(definitions))

