from __future__ import annotations

import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"
if str(SRC) not in sys.path:
    sys.path.insert(0, str(SRC))

from ltb_yfinance.mapping import MappingStore, load_mapping  # noqa: E402


@pytest.fixture
def mapping_path() -> Path:
    return ROOT / "config" / "yfinance-symbol-map.json"


@pytest.fixture
def store(mapping_path: Path) -> MappingStore:
    return load_mapping(mapping_path)
