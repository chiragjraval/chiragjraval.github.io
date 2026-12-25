from __future__ import annotations

import csv
import json
from datetime import date, timedelta
from pathlib import Path

import pytest

from ltb_yfinance.analytics import compute_indicator_series
from ltb_yfinance.mapping import MappingStore, apply_stock_fetch_result
from ltb_yfinance.models import DailyBar
from ltb_yfinance.screener import (
    FixtureScreenerTransport,
    ScreenerClient,
    ScreenerParseError,
    parse_company_attributes,
    parse_index_chart_response,
    parse_quarterly_response,
    parse_query_page,
    parse_weekly_stock_response,
)
from ltb_yfinance.yfinance_client import (
    AdjustmentBaselineError,
    FixtureYFinanceProvider,
    LiveYFinanceProvider,
    SymbolNotFoundError,
    TransientFetchError,
    YFinanceClient,
    aggregate_weekly_bars,
    normalize_daily_bars,
    verify_adjustment_baseline,
)

ROOT = Path(__file__).resolve().parents[1]
REPO = ROOT.parents[1]
JAVA_FIXTURES = REPO / "pipelines" / "long-term-breakout-screener" / "src" / "test" / "resources" / "fixtures"


def _write_csv(path: Path, rows: list[tuple[str, float, float, float, float, float]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(["Date", "Open", "High", "Low", "Close", "Volume"])
        for row in rows:
            writer.writerow(row)


def test_fixture_screener_universe_and_company_attributes() -> None:
    client = ScreenerClient(FixtureScreenerTransport(JAVA_FIXTURES))
    universe = client.fetch_universe(
        "https://www.screener.in/screens/4162096/all-companies/",
        max_pages=1,
    )
    assert universe.total_results.total_companies == 3
    assert universe.total_results.total_pages == 2
    assert [entity.screener_company_id for entity in universe.entities] == ["2726", "100"]
    xyz = universe.entities_by_code()["XYZ"]
    assert xyz.company_name == "XYZ Ltd"
    assert xyz.company_link == "https://www.screener.in/company/XYZ/"

    all_pages = client.fetch_universe(
        "https://www.screener.in/screens/4162096/all-companies/",
        max_pages=2,
    )
    assert [entity.screener_company_id for entity in all_pages.entities] == ["2726", "100", "300"]
    assert all_pages.entities[2].company_code == "DEF"

    attributes = client.fetch_company_attributes(xyz)
    assert attributes.market_cap == pytest.approx(1000.0)
    assert attributes.pe_ratio == pytest.approx(25.5)
    assert "XYZ Ltd manufactures widgets" in attributes.description
    abc = universe.entities_by_code()["ABC"]
    abc_attributes = client.fetch_company_attributes(abc)
    assert abc_attributes.market_cap == pytest.approx(2500.0)
    assert abc_attributes.pe_ratio == pytest.approx(31.2)
    assert "ABC & Co provides engineering services" in abc_attributes.description


def test_query_and_company_parsers_handle_relative_links_and_empty_values() -> None:
    html = """
    <html><body>
      <div>1,234 results found: Showing page 1 of 3</div>
      <table><tbody>
        <tr data-row-company-id="42"><td><a href="/company/FOO/">Foo Ltd</a></td></tr>
        <tr><td>No link</td></tr>
      </tbody></table>
    </body></html>
    """
    total, entities = parse_query_page(html)
    assert total.total_companies == 1234
    assert total.total_pages == 3
    assert len(entities) == 1
    assert entities[0].company_link == "https://www.screener.in/company/FOO/"
    framework_html = """
    <ul>
      <li><span class="name">Market Cap</span><span><span class="number">-</span></span></li>
      <li><span class="name">Stock P/E</span><span><span class="number">12.5</span></span></li>
    </ul>
    <div class="overview">Example overview text.</div>
    """
    parsed = parse_company_attributes(entities[0], framework_html)
    assert parsed.market_cap is None
    assert parsed.pe_ratio == pytest.approx(12.5)
    assert parsed.description == "Example overview text."


def test_screener_weekly_stock_quarterly_and_index_parsers() -> None:
    transport = FixtureScreenerTransport(JAVA_FIXTURES)
    weekly_json = transport.fetch(
        "https://www.screener.in/api/company/2726/chart/?q=Price-DMA50-DMA200-Volume&days=10000&consolidated=true"
    )
    points = parse_weekly_stock_response(weekly_json)
    assert len(points) == 140
    assert points[0].date == date(2024, 4, 12)
    assert points[0].price == pytest.approx(60.0)
    assert points[-1].date == date(2026, 12, 11)
    assert points[-1].price == pytest.approx(160.0)
    assert points[0].volume is not None

    quarterly = parse_quarterly_response(
        transport.fetch(
            "https://www.screener.in/api/company/2726/chart/?q=GPM-OPM-NPM-Quarter+Sales&days=10000&consolidated=true"
        )
    )
    assert len(quarterly) == 12
    assert quarterly[0].date == date(2023, 12, 31)
    assert quarterly[0].sales == pytest.approx(100.0)
    assert quarterly[0].gpm == pytest.approx(20.0)
    assert quarterly[0].net_profit == pytest.approx(10.0)
    assert quarterly[-1].date == date(2026, 9, 30)

    index_json = transport.fetch(
        "https://www.screener.in/api/company/1272615/chart/?q=Index+Price-Index+DMA50-Index+DMA200&days=10000&consolidated=true"
    )
    index_points = parse_index_chart_response(index_json)
    assert len(index_points) == 140
    assert index_points[0].date == date(2024, 4, 12)
    assert index_points[-1].date == date(2026, 12, 11)
    assert index_points[-1].price == pytest.approx(1704.72)

    nonweekly = json.dumps(
        {
            "meta": {"is_weekly": False},
            "datasets": [{"metric": "Price", "values": [["2026-01-02", "10"]]}],
        }
    )
    with pytest.raises(ScreenerParseError, match="not weekly"):
        parse_weekly_stock_response(nonweekly)

    cadence = json.dumps(
        {
            "meta": {"is_weekly": True},
            "datasets": [
                {
                    "metric": "Price",
                    "values": [
                        ["2026-01-02", "10"],
                        ["2026-01-03", "11"],  # <5 day gap: dropped
                        ["2026-01-09", "12"],
                        ["2026-01-16", "13"],
                    ],
                },
                {
                    "metric": "Volume",
                    "values": [
                        ["2026-01-02", "100"],
                        ["2026-01-09", "200"],
                        ["2026-01-16", None],
                    ],
                },
            ],
        }
    )
    parsed_cadence = parse_weekly_stock_response(cadence)
    assert [point.date for point in parsed_cadence] == [
        date(2026, 1, 2),
        date(2026, 1, 9),
        date(2026, 1, 16),
    ]
    assert [point.volume for point in parsed_cadence] == [100.0, 200.0, None]

    irregular = json.dumps(
        {
            "meta": {"is_weekly": True},
            "datasets": [
                {
                    "metric": "Price",
                    "values": [[f"2026-01-{day:02d}", str(100 + day)] for day in range(1, 13)],
                }
            ],
        }
    )
    with pytest.raises(ScreenerParseError, match="not weekly"):
        parse_weekly_stock_response(irregular)


def test_daily_normalization_validation_deduping_and_weekly_aggregation() -> None:
    rows = [
        {"Date": "2026-01-07", "Open": 12, "High": 14, "Low": 11, "Close": 13, "Volume": 300},
        {"Date": "2026-01-05", "Open": 10, "High": 13, "Low": 9, "Close": 12, "Volume": 100},
        {"Date": "2026-01-06", "Open": 11, "High": 12, "Low": 10, "Close": None, "Volume": 50},
        {"Date": "2026-01-05", "Open": 10, "High": 13, "Low": 9, "Close": 12, "Volume": 100},
        {"Date": "2026-01-12", "Open": 13, "High": 15, "Low": 12, "Close": 14, "Volume": 250},
    ]
    normalized = normalize_daily_bars(rows)
    assert normalized.dropped_rows == 1
    assert normalized.invalid_rows == 0
    assert normalized.dropped_dates == ("2026-01-06",)
    assert [bar.date for bar in normalized.bars] == [
        date(2026, 1, 5),
        date(2026, 1, 7),
        date(2026, 1, 12),
    ]

    good = DailyBar(date(2026, 1, 5), 10, 13, 9, 12, 100)
    across_week = normalize_daily_bars(
        [
            good,
            DailyBar(date(2026, 1, 7), 12, 14, 11, 13, 300),
            DailyBar(date(2026, 1, 12), 13, 16, 12, 14, 250),
            DailyBar(date(2026, 1, 16), 15, 17, 14, 16, 450),
        ]
    ).bars
    weekly = aggregate_weekly_bars(across_week)
    assert len(weekly) == 2
    assert weekly[0].date == date(2026, 1, 9)
    assert weekly[0].open == pytest.approx(10)
    assert weekly[0].high == pytest.approx(14)
    assert weekly[0].low == pytest.approx(9)
    assert weekly[0].close == pytest.approx(13)
    assert weekly[0].volume == pytest.approx(400)
    assert weekly[1].date == date(2026, 1, 16)
    assert weekly[1].open == pytest.approx(13)
    assert weekly[1].high == pytest.approx(17)
    assert weekly[1].low == pytest.approx(12)
    assert weekly[1].close == pytest.approx(16)
    assert weekly[1].volume == pytest.approx(700)

    cutoff_weekly = aggregate_weekly_bars(across_week, cutoff=date(2026, 1, 9))
    assert [bar.date for bar in cutoff_weekly] == [date(2026, 1, 9)]

    invalid_row_result = normalize_daily_bars(
        [
            {"Date": "2026-01-05", "Open": 10, "High": 9, "Low": 8, "Close": 9, "Volume": 1},
            good,
        ]
    )
    assert invalid_row_result.invalid_rows == 1
    assert invalid_row_result.bars == (good,)

    conflict_result = normalize_daily_bars(
        [
            good,
            {"Date": "2026-01-05", "Open": 10, "High": 12, "Low": 9, "Close": 11.5, "Volume": 1},
        ]
    )
    assert conflict_result.invalid_rows == 2
    assert conflict_result.bars == ()


def test_fixture_provider_patterns_and_cache_writes(tmp_path: Path) -> None:
    _write_csv(
        tmp_path / "ABC.NS_daily_test.csv",
        [
            ("2026-01-02", 10, 11, 9, 10.5, 1000),
            ("2026-01-05", 10.5, 12, 10, 11.5, 1500),
        ],
    )
    provider = FixtureYFinanceProvider(tmp_path)
    assert provider.resolve_symbol_path("ABC.NS") == tmp_path / "ABC.NS_daily_test.csv"
    cache_dir = tmp_path / "cache"
    client = YFinanceClient(provider, request_delay_seconds=0, cache_dir=cache_dir)
    bars, normalization = client.fetch_symbol("ABC.NS")
    assert len(bars) == 2
    assert normalization.dropped_rows == 0
    cache_file = cache_dir / "ABC.NS.csv"
    assert cache_file.is_file()
    assert not list(cache_dir.glob("*.tmp"))

    with pytest.raises(SymbolNotFoundError):
        provider.fetch_raw("MISSING.NS")


def test_yfinance_retries_pacing_cache_and_isolated_failures(tmp_path: Path) -> None:
    rows = [
        {"Date": "2026-01-02", "Open": 10, "High": 11, "Low": 9, "Close": 10.5, "Volume": 1000},
        {"Date": "2026-01-05", "Open": 10.5, "High": 12, "Low": 10, "Close": 11.5, "Volume": 1500},
    ]

    class FlakyProvider:
        def __init__(self) -> None:
            self.calls = 0

        def fetch_raw(self, symbol: str):
            self.calls += 1
            if self.calls < 3:
                raise TimeoutError("temporary network failure")
            return rows

    sleeps: list[float] = []
    clock = [0.0]

    def fake_sleep(seconds: float) -> None:
        sleeps.append(seconds)
        clock[0] += seconds

    provider = FlakyProvider()
    cache_dir = tmp_path / "cache"
    client = YFinanceClient(
        provider,
        max_attempts=3,
        retry_backoff_seconds=0.5,
        request_delay_seconds=0.25,
        cache_dir=cache_dir,
        sleep=fake_sleep,
        monotonic=lambda: clock[0],
    )
    bars, _ = client.fetch_symbol("ABC.NS")
    assert len(bars) == 2
    assert provider.calls == 3
    assert sleeps == [0.5, 1.0]
    assert (cache_dir / "ABC.NS.csv").is_file()

    # Cached reads must not call the provider or sleep again.
    cached_bars, _ = client.fetch_symbol("ABC.NS")
    assert [bar.close for bar in cached_bars] == [10.5, 11.5]
    assert provider.calls == 3
    assert sleeps == [0.5, 1.0]

    class AlwaysFailProvider:
        def __init__(self) -> None:
            self.calls = 0

        def fetch_raw(self, symbol: str):
            self.calls += 1
            raise ConnectionError("network down")

    failing_sleeps: list[float] = []
    failing_provider = AlwaysFailProvider()
    failing_client = YFinanceClient(
        failing_provider,
        max_attempts=3,
        retry_backoff_seconds=0.5,
        request_delay_seconds=0,
        sleep=failing_sleeps.append,
    )
    with pytest.raises(TransientFetchError, match="network down"):
        failing_client.fetch_symbol("ABC.NS")
    assert failing_provider.calls == 3
    assert failing_sleeps == [0.5, 1.0]

    class InvalidDataProvider:
        def __init__(self) -> None:
            self.calls = 0

        def fetch_raw(self, symbol: str):
            self.calls += 1
            return [{"Date": "2026-01-02", "Open": 10, "High": 8, "Low": 7, "Close": 9, "Volume": 1}]

    invalid_provider = InvalidDataProvider()
    invalid_client = YFinanceClient(invalid_provider, request_delay_seconds=0)
    invalid_bars, invalid_normalization = invalid_client.fetch_symbol("BAD.NS")
    assert invalid_bars == []
    assert invalid_normalization.invalid_rows == 1
    assert invalid_provider.calls == 1

    candidate, candidate_bars = invalid_client.fetch_exchange_candidate("NSE", "BAD.NS")
    assert candidate_bars == []
    assert candidate.bars == 0
    assert candidate.error_kind == "invalid_data"
    assert "no valid daily rows remained" in (candidate.error or "")
    assert candidate.data_quality_warnings == (
        "Dropped 1 malformed or conflicting daily row(s).",
    )


def test_yfinance_rate_limit_is_not_retried_immediately() -> None:
    class RateLimitedProvider:
        def __init__(self) -> None:
            self.calls = 0

        def fetch_raw(self, symbol: str):
            self.calls += 1
            raise RuntimeError("Too Many Requests. Rate limited. Try after a while.")

    provider = RateLimitedProvider()
    sleeps: list[float] = []
    client = YFinanceClient(
        provider,
        max_attempts=3,
        retry_backoff_seconds=0.5,
        request_delay_seconds=0,
        sleep=sleeps.append,
    )

    candidate, bars = client.fetch_exchange_candidate("NSE", "ABC.NS")

    assert bars == []
    assert provider.calls == 1
    assert sleeps == []
    assert candidate.error_kind == "rate_limited"


def test_yfinance_request_pacing_is_shared_across_symbols() -> None:
    rows = [
        {"Date": "2026-01-02", "Open": 10, "High": 11, "Low": 9, "Close": 10.5, "Volume": 1000},
        {"Date": "2026-01-05", "Open": 10.5, "High": 12, "Low": 10, "Close": 11.5, "Volume": 1500},
    ]

    class Provider:
        def fetch_raw(self, symbol: str):
            return rows

    clock = [10.0]
    sleeps: list[float] = []

    def fake_sleep(seconds: float) -> None:
        sleeps.append(seconds)
        clock[0] += seconds

    client = YFinanceClient(
        Provider(),
        request_delay_seconds=0.75,
        sleep=fake_sleep,
        monotonic=lambda: clock[0],
    )
    client.fetch_symbol("ABC.NS")
    client.fetch_symbol("XYZ.NS")

    assert sleeps == [0.75]
    assert clock[0] == 10.75


def test_dual_exchange_fetch_selects_longer_history_without_mixing(tmp_path: Path) -> None:
    nse_rows = [
        (date(2026, 1, 1) + timedelta(days=index)).isoformat() + ",100,101,99,100.5,1000"
        for index in range(5)
    ]
    bse_rows = [
        (date(2025, 12, 1) + timedelta(days=index)).isoformat() + ",200,201,199,200.5,2000"
        for index in range(10)
    ]
    (tmp_path / "ABC.NS.csv").write_text("Date,Open,High,Low,Close,Volume\n" + "\n".join(nse_rows) + "\n", encoding="utf-8")
    (tmp_path / "ABC.BO.csv").write_text("Date,Open,High,Low,Close,Volume\n" + "\n".join(bse_rows) + "\n", encoding="utf-8")
    provider = FixtureYFinanceProvider(tmp_path)
    client = YFinanceClient(provider, request_delay_seconds=0)

    store = MappingStore.from_dict(
        {
            "schemaVersion": 1,
            "stocks": {
                "1": {
                    "companyCode": "ABC",
                    "companyName": "ABC Ltd",
                    "yfinanceSymbols": {"NSE": "ABC.NS", "BSE": "ABC.BO"},
                    "status": "candidate",
                    "lastRunStatus": "not_run",
                    "lastError": None,
                    "failureCount": 0,
                }
            },
            "indices": {},
        }
    )
    nse_candidate, nse_bars = client.fetch_exchange_candidate("NSE", "ABC.NS")
    bse_candidate, bse_bars = client.fetch_exchange_candidate("BSE", "ABC.BO")
    assert len(nse_bars) == 5
    assert len(bse_bars) == 10
    outcome = apply_stock_fetch_result(store, "1", [nse_candidate, bse_candidate])
    assert outcome.selected is not None
    assert outcome.selected.exchange == "BSE"
    assert outcome.selected.symbol == "ABC.BO"
    assert store.stocks["1"]["selectedExchange"] == "BSE"
    assert store.stocks["1"]["candidateHistory"]["NSE"]["bars"] == 5
    assert store.stocks["1"]["candidateHistory"]["BSE"]["bars"] == 10
    # The chosen series is exclusively the BSE bars, not merged with NSE.
    assert bse_bars[0].close == pytest.approx(200.5)
    assert all(bar.close != pytest.approx(100.5) for bar in bse_bars)


def test_dual_exchange_tie_prefers_nse_and_adjustment_baseline_is_enforced(tmp_path: Path) -> None:
    rows = [("2026-01-02", 10, 11, 9, 10.5, 1000), ("2026-01-05", 10.5, 12, 10, 11.5, 1500)]
    _write_csv(tmp_path / "DEF.NS.csv", rows)
    _write_csv(tmp_path / "DEF.BO.csv", rows)
    client = YFinanceClient(FixtureYFinanceProvider(tmp_path), request_delay_seconds=0)
    store = MappingStore.from_dict(
        {
            "schemaVersion": 1,
            "stocks": {
                "2": {
                    "companyCode": "DEF",
                    "companyName": "DEF Ltd",
                    "yfinanceSymbols": {"NSE": "DEF.NS", "BSE": "DEF.BO"},
                    "status": "candidate",
                    "lastRunStatus": "not_run",
                    "lastError": None,
                    "failureCount": 0,
                }
            },
            "indices": {},
        }
    )
    nse_candidate, _ = client.fetch_exchange_candidate("NSE", "DEF.NS")
    bse_candidate, _ = client.fetch_exchange_candidate("BSE", "DEF.BO")
    outcome = apply_stock_fetch_result(store, "2", [nse_candidate, bse_candidate])
    assert outcome.selected is not None
    assert outcome.selected.exchange == "NSE"

    verify_adjustment_baseline(False, "Close")
    with pytest.raises(AdjustmentBaselineError, match="auto_adjust"):
        verify_adjustment_baseline(True, "Close")
    with pytest.raises(AdjustmentBaselineError, match="price column"):
        verify_adjustment_baseline(False, "Adj Close")
    with pytest.raises(AdjustmentBaselineError, match="auto_adjust"):
        LiveYFinanceProvider(auto_adjust=True)
