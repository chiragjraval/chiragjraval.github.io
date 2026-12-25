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
    store = load_mapping(mapping_path)
    seeded_stock_ids = ("2726", "1274695", "834")
    store.data["stocks"] = {
        company_id: store.stocks[company_id]
        for company_id in seeded_stock_ids
    }
    for entry in store.stocks.values():
        entry["status"] = "verified"
        entry["lastRunStatus"] = "ok"
        entry["lastError"] = None
        entry["failureCount"] = 0
    store.validate()
    return store
