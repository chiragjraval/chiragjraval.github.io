from __future__ import annotations

from pathlib import Path


def test_no_screener_index_fetch_path_in_python_package() -> None:
    src = Path(__file__).resolve().parents[1] / "src" / "nhb_residex"
    forbidden = [
        "screener.in/api/company",
        "ScreenerIndexClient",
        "fetchAllBenchmarksFromScreener",
    ]
    for path in src.rglob("*.py"):
        text = path.read_text(encoding="utf-8")
        for token in forbidden:
            assert token not in text, f"Forbidden Screener index fetch token {token!r} found in {path}"
