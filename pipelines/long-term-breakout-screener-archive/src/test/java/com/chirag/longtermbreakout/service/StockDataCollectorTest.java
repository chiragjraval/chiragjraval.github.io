package com.chirag.longtermbreakout.service;

import com.chirag.longtermbreakout.fixture.FixtureHttpTransport;
import com.chirag.longtermbreakout.model.DataQuality;
import com.chirag.longtermbreakout.model.StockData;
import com.chirag.longtermbreakout.testsupport.TestPaths;
import com.chirag.screener.common.http.HttpTransport;
import com.chirag.screener.common.model.ScreenerEntityRef;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class StockDataCollectorTest {

    private static final ScreenerEntityRef XYZ = new ScreenerEntityRef(
            "2726", "XYZ", "XYZ Ltd", "/company/XYZ/");
    private static final ScreenerEntityRef ABC = new ScreenerEntityRef(
            "100", "ABC", "ABC & Co", "/company/ABC/");

    @Test
    void collectsAttributesWeeklyPricesAndQuarterlies() {
        DataQuality dataQuality = new DataQuality();
        StockDataCollector collector = new StockDataCollector(new FixtureHttpTransport(TestPaths.fixtureRoot()));

        Optional<StockData> collected = collector.collect(XYZ, dataQuality);

        assertTrue(collected.isPresent());
        StockData data = collected.orElseThrow();
        assertEquals("XYZ", data.entity().companyCode());
        assertNotNull(data.attributes());
        assertEquals(1000.0, data.attributes().marketCap(), 0.001);
        assertEquals(25.5, data.attributes().peRatio(), 0.001);
        assertTrue(data.attributes().description().contains("XYZ Ltd manufactures widgets"));
        assertEquals(140, data.weeklyPrices().size());
        assertEquals("2024-04-12", data.weeklyPrices().get(0).date().toString());
        assertEquals("2026-12-11", data.weeklyPrices().get(139).date().toString());
        assertEquals(160.0, data.weeklyPrices().get(139).price(), 0.001);
        assertEquals(12, data.quarterlyResults().size());
        assertEquals("2023-12-31", data.quarterlyResults().get(0).date().toString());
        assertEquals("2026-09-30", data.quarterlyResults().get(11).date().toString());
        assertFalse(data.hasMissingFundamentals());
        assertTrue(dataQuality.skippedStocks().isEmpty());
        assertEquals(0, dataQuality.stocksWithMissingFundamentals());
    }

    @Test
    void attributesFailureLeavesFieldsNullButKeepsStock() {
        ScreenerEntityRef missingCompanyPage = new ScreenerEntityRef(
                "2726", "XYZ", "XYZ Ltd", "/company/MISSING/");
        DataQuality dataQuality = new DataQuality();
        StockDataCollector collector = new StockDataCollector(new FixtureHttpTransport(TestPaths.fixtureRoot()));

        Optional<StockData> collected = collector.collect(missingCompanyPage, dataQuality);

        assertTrue(collected.isPresent());
        StockData data = collected.orElseThrow();
        assertNull(data.attributes());
        assertEquals(140, data.weeklyPrices().size());
        assertEquals(12, data.quarterlyResults().size());
        assertTrue(dataQuality.skippedStocks().isEmpty());
        assertEquals(0, dataQuality.stocksWithMissingFundamentals());
    }

    @Test
    void weeklyFailureSkipsStockAndIsRecordedInDataQuality() {
        ScreenerEntityRef missing = new ScreenerEntityRef(
                "9999", "MISSING", "Missing Ltd", "/company/MISSING/");
        DataQuality dataQuality = new DataQuality();
        StockDataCollector collector = new StockDataCollector(new FixtureHttpTransport(TestPaths.fixtureRoot()));

        Optional<StockData> collected = collector.collect(missing, dataQuality);

        assertTrue(collected.isEmpty());
        assertEquals(1, dataQuality.skippedStocks().size());
        var skipped = dataQuality.skippedStocks().get(0);
        assertEquals("9999", skipped.screenerCompanyId());
        assertEquals("MISSING", skipped.companyCode());
        assertTrue(skipped.reason().contains("weekly price fetch/parse failed"));
        assertEquals(0, dataQuality.stocksWithMissingFundamentals());
    }

    @Test
    void invalidWeeklyResponseIsTreatedAsSkippedStock() {
        try (FixtureHttpTransport fixture = new FixtureHttpTransport(TestPaths.fixtureRoot())) {
            HttpTransport invalidWeekly = (url, headers) -> {
                if (url.contains("Price-DMA")) {
                    return "{\"meta\":{\"is_weekly\":false},\"datasets\":[]}";
                }
                return fixture.fetch(url, headers);
            };
            DataQuality dataQuality = new DataQuality();

            Optional<StockData> collected = new StockDataCollector(invalidWeekly).collect(XYZ, dataQuality);

            assertTrue(collected.isEmpty());
            assertEquals(1, dataQuality.skippedStocks().size());
            assertTrue(dataQuality.skippedStocks().get(0).reason().contains("not weekly"));
        }
    }

    @Test
    void quarterlyFailureKeepsTechnicalDataAndMarksMissingFundamentals() {
        FixtureHttpTransport fixture = new FixtureHttpTransport(TestPaths.fixtureRoot());
        HttpTransport failingQuarterly = failingFor(fixture, "GPM-OPM-NPM");
        DataQuality dataQuality = new DataQuality();

        Optional<StockData> collected = new StockDataCollector(failingQuarterly).collect(XYZ, dataQuality);

        assertTrue(collected.isPresent());
        StockData data = collected.orElseThrow();
        assertEquals(140, data.weeklyPrices().size());
        assertTrue(data.quarterlyResults().isEmpty());
        assertTrue(data.hasMissingFundamentals());
        assertTrue(dataQuality.skippedStocks().isEmpty());
        assertEquals(1, dataQuality.stocksWithMissingFundamentals());
    }

    @Test
    void collectsAllEntitiesInOrder() {
        DataQuality dataQuality = new DataQuality();
        StockDataCollector collector = new StockDataCollector(new FixtureHttpTransport(TestPaths.fixtureRoot()));

        List<StockData> stocks = collector.collectAll(List.of(ABC, XYZ), dataQuality);

        assertEquals(2, stocks.size());
        assertEquals("ABC", stocks.get(0).entity().companyCode());
        assertEquals("XYZ", stocks.get(1).entity().companyCode());
        assertTrue(dataQuality.skippedStocks().isEmpty());
    }

    private static HttpTransport failingFor(HttpTransport delegate, String fragment) {
        return (url, headers) -> {
            if (url.contains(fragment)) {
                throw new IOException("simulated failure for " + url);
            }
            return delegate.fetch(url, headers);
        };
    }
}
