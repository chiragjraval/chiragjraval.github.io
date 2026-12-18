package com.chirag.longtermbreakout;

import com.chirag.longtermbreakout.testsupport.FixtureDatasetSupport;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class FixturePipelineEndToEndTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    @TempDir
    Path tempDirectory;

    @Test
    void fixturePipelineWritesSummaryBreakoutsAndDetailContracts() throws Exception {
        Path outputDirectory = tempDirectory.resolve("out");

        assertEquals(0, FixtureDatasetSupport.runFixtureApplication(outputDirectory));

        JsonNode summary = read(outputDirectory.resolve("summary.json"));
        JsonNode breakouts = read(outputDirectory.resolve("breakouts.json"));
        JsonNode stockXyz = read(outputDirectory.resolve("details/stocks/2726.json"));
        JsonNode stockAbc = read(outputDirectory.resolve("details/stocks/100.json"));
        JsonNode indexNifty50 = read(outputDirectory.resolve("details/indices/nifty-50.json"));
        JsonNode indexNifty500 = read(outputDirectory.resolve("details/indices/nifty-500.json"));
        JsonNode indexMidcap = read(outputDirectory.resolve("details/indices/nifty-midcap-150.json"));
        JsonNode indexSmallcap = read(outputDirectory.resolve("details/indices/nifty-smallcap-250.json"));

        assertFilesNoTemporaryLeftovers(outputDirectory);

        assertEquals(3, summary.get("schemaVersion").asInt());
        assertEquals(FixtureDatasetSupport.GENERATED_AT, summary.get("generatedAt").asText());
        assertEquals(FixtureDatasetSupport.AS_OF_WEEK, summary.get("asOfWeek").asText());
        assertTrue(summary.get("weeklyDates").isArray());
        assertEquals(140, summary.get("weeklyDates").size());
        assertEquals(FixtureDatasetSupport.AS_OF_WEEK,
                summary.get("weeklyDates").get(summary.get("weeklyDates").size() - 1).asText());
        assertEquals("nifty-500", summary.get("benchmark").get("id").asText());
        assertEquals("NIFTY 500", summary.get("benchmark").get("name").asText());
        assertEquals("1272615", summary.get("benchmark").get("screenerCompanyId").asText());
        assertEquals(2, summary.get("totalStocks").asInt());
        assertEquals(4, summary.get("totalIndices").asInt());
        assertEquals(0, summary.get("dataQuality").get("skippedStocks").size());
        assertEquals(0, summary.get("dataQuality").get("stocksWithMissingFundamentals").asInt());
        assertEquals(2, summary.get("stocks").size());
        assertEquals(4, summary.get("indices").size());

        JsonNode xyzSummary = findSummaryStock(summary, "2726");
        assertNotNull(xyzSummary);
        assertEquals("stock:2726", xyzSummary.get("id").asText());
        assertEquals("stock", xyzSummary.get("type").asText());
        assertEquals("XYZ", xyzSummary.get("companyCode").asText());
        assertEquals("details/stocks/2726.json", xyzSummary.get("detailFile").asText());
        assertEquals("2026-12-11", xyzSummary.get("latestDate").asText());
        assertEquals(160.0, xyzSummary.get("latestPrice").asDouble(), 1e-9);
        assertTrue(xyzSummary.get("isLongTermBreakoutThisWeek").asBoolean());
        assertEquals(1, xyzSummary.get("thisWeekBreakouts").size());
        assertEquals(2, xyzSummary.get("longTermBreakoutCount").asInt());
        assertEquals(2, xyzSummary.get("openTradeCount").asInt());
        assertTrue(xyzSummary.get("latestFundamentalsScore").isNumber());
        JsonNode xyzThisWeek = xyzSummary.get("thisWeekBreakouts").get(0);
        assertEquals("stock:2726:2025-09-19:2026-12-11", xyzThisWeek.get("eventId").asText());
        assertEquals(64, xyzThisWeek.get("weeksToBreak").asInt());
        assertTrue(xyzThisWeek.get("isLongTerm").asBoolean());
        assertTrue(xyzThisWeek.get("isAth").isBoolean());
        assertEquals("OPEN", xyzThisWeek.get("status").asText());
        assertEquals(160.0, xyzThisWeek.get("entryPrice").asDouble(), 1e-9);
        assertEquals("2026-12-11", xyzThisWeek.get("exitDate").asText());
        assertEquals(160.0, xyzThisWeek.get("exitPrice").asDouble(), 1e-9);
        assertEquals(0, xyzThisWeek.get("holdWeeks").asInt());
        assertEquals(0.0, xyzThisWeek.get("returnPct").asDouble(), 1e-9);
        assertFalse(xyzThisWeek.has("cagrPct"));
        assertTrue(xyzThisWeek.get("fundamentalsScore").isNumber());

        JsonNode abcSummary = findSummaryStock(summary, "100");
        assertNotNull(abcSummary);
        assertFalse(abcSummary.get("isLongTermBreakoutThisWeek").asBoolean());
        assertEquals(1, abcSummary.get("thisWeekBreakouts").size());
        assertEquals(0, abcSummary.get("longTermBreakoutCount").asInt());
        assertEquals(0, abcSummary.get("openTradeCount").asInt());
        JsonNode abcThisWeek = abcSummary.get("thisWeekBreakouts").get(0);
        assertEquals(10, abcThisWeek.get("weeksToBreak").asInt());
        assertFalse(abcThisWeek.get("isLongTerm").asBoolean());
        assertTrue(abcThisWeek.get("isAth").asBoolean());
        assertEquals("OPEN", abcThisWeek.get("status").asText());
        assertEquals("2026-12-11", abcThisWeek.get("exitDate").asText());
        assertEquals(103.0, abcThisWeek.get("exitPrice").asDouble(), 1e-9);
        assertEquals(0, abcThisWeek.get("holdWeeks").asInt());
        assertEquals(0.0, abcThisWeek.get("returnPct").asDouble(), 1e-9);
        assertFalse(abcThisWeek.has("cagrPct"));

        assertEquals(3, breakouts.get("schemaVersion").asInt());
        assertEquals(FixtureDatasetSupport.GENERATED_AT, breakouts.get("generatedAt").asText());
        assertEquals(FixtureDatasetSupport.AS_OF_WEEK, breakouts.get("asOfWeek").asText());
        JsonNode flat = breakouts.get("breakouts");
        assertEquals(3, flat.size());
        int xyzFlatCount = 0;
        int abcFlatCount = 0;
        for (JsonNode event : flat) {
            assertTrue(event.get("isLongTerm").isBoolean());
            assertTrue(event.get("isAth").isBoolean());
            assertTrue(event.get("returnPct").isNumber());
            assertTrue(event.get("holdWeeks").isNumber());
            assertTrue(event.get("exitDate").isTextual());
            assertTrue(event.get("exitPrice").isNumber());
            String companyId = event.get("screenerCompanyId").asText();
            if ("2726".equals(companyId)) {
                xyzFlatCount++;
                assertTrue(event.get("weeksToBreak").asInt() >= 50);
                assertTrue(event.get("isLongTerm").asBoolean());
                assertTrue(event.get("fundamentalsQuarter").isTextual());
                assertTrue(event.get("salesDurability").isNumber());
                assertTrue(event.get("netProfitDurability").isNumber());
            } else {
                assertEquals("100", companyId);
                abcFlatCount++;
                assertEquals(10, event.get("weeksToBreak").asInt());
                assertFalse(event.get("isLongTerm").asBoolean());
            }
        }
        assertEquals(2, xyzFlatCount);
        assertEquals(1, abcFlatCount);
        JsonNode openXyzFlat = findFlatBreakoutByEventId(flat, "stock:2726:2025-09-19:2026-12-11");
        assertNotNull(openXyzFlat);
        assertEquals("OPEN", openXyzFlat.get("status").asText());
        assertEquals("2026-12-11", openXyzFlat.get("breakoutDate").asText());
        assertEquals(2026, openXyzFlat.get("breakoutYear").asInt());
        assertEquals(0, openXyzFlat.get("holdWeeks").asInt());
        JsonNode earlierXyzFlat = findFlatBreakoutByEventId(flat, "stock:2726:2024-06-21:2025-08-15");
        assertNotNull(earlierXyzFlat);
        assertEquals("OPEN", earlierXyzFlat.get("status").asText());
        assertEquals(2025, earlierXyzFlat.get("breakoutYear").asInt());
        assertEquals(69, earlierXyzFlat.get("holdWeeks").asInt());
        assertEquals("2026-12-11", earlierXyzFlat.get("exitDate").asText());
        assertEquals(160.0, earlierXyzFlat.get("exitPrice").asDouble(), 1e-9);
        assertTrue(earlierXyzFlat.get("returnPct").asDouble() > 0);
        assertFalse(earlierXyzFlat.has("cagrPct"));
        JsonNode abcFlat = findFlatBreakoutByEventId(flat, "stock:100:2026-10-02:2026-12-11");
        assertNotNull(abcFlat);
        assertEquals("OPEN", abcFlat.get("status").asText());
        assertEquals("2026-12-11", abcFlat.get("breakoutDate").asText());

        assertEquals(3, stockXyz.get("schemaVersion").asInt());
        assertEquals(FixtureDatasetSupport.GENERATED_AT, stockXyz.get("generatedAt").asText());
        assertEquals("stock:2726", stockXyz.get("entity").get("id").asText());
        assertEquals("stock", stockXyz.get("entity").get("type").asText());
        assertTrue(stockXyz.get("entity").get("description").asText().contains("XYZ Ltd manufactures widgets"));
        assertEquals(FixtureDatasetSupport.AS_OF_WEEK, stockXyz.get("asOfWeek").asText());
        assertEquals(List.of(
                "date", "price", "ema50", "volume", "volumeEma50", "momentumScore"),
                textList(stockXyz.get("weekly").get("columns")));
        assertEquals(140, stockXyz.get("weekly").get("rows").size());
        assertEquals(6, stockXyz.get("weekly").get("rows").get(0).size());
        assertEquals(List.of(
                "date", "sales", "gpm", "opm", "npm",
                "grossProfit", "operatingProfit", "netProfit",
                "salesTtm", "grossProfitTtm", "operatingProfitTtm", "netProfitTtm",
                "salesDurability", "grossProfitDurability", "operatingProfitDurability", "netProfitDurability",
                "fundamentalsScore", "priorQuarterCount"),
                textList(stockXyz.get("quarterly").get("columns")));
        assertEquals(12, stockXyz.get("quarterly").get("rows").size());
        assertEquals(18, stockXyz.get("quarterly").get("rows").get(0).size());
        assertEquals(2, stockXyz.get("peaks").size());
        assertEquals(2, stockXyz.get("breakouts").size());
        for (JsonNode peak : stockXyz.get("peaks")) {
            assertEquals("BROKEN", peak.get("status").asText());
            assertTrue(peak.get("breakoutDate").isTextual());
        }
        for (JsonNode event : stockXyz.get("breakouts")) {
            assertTrue(event.get("isLongTerm").asBoolean());
            assertTrue(event.get("isAth").isBoolean());
            assertTrue(event.get("exitDate").isTextual());
            assertTrue(event.get("exitPrice").isNumber());
            assertTrue(event.get("holdWeeks").isNumber());
            assertTrue(event.get("returnPct").isNumber());
            assertTrue(event.get("fundamentalsQuarter").isTextual());
        }

        assertEquals(1, stockAbc.get("breakouts").size());
        JsonNode abcDetailEvent = stockAbc.get("breakouts").get(0);
        assertFalse(abcDetailEvent.get("isLongTerm").asBoolean());
        assertTrue(abcDetailEvent.get("isAth").asBoolean());
        assertEquals("OPEN", abcDetailEvent.get("status").asText());
        assertEquals("2026-12-11", abcDetailEvent.get("exitDate").asText());
        assertEquals(103.0, abcDetailEvent.get("exitPrice").asDouble(), 1e-9);
        assertEquals(0, abcDetailEvent.get("holdWeeks").asInt());
        assertEquals(0.0, abcDetailEvent.get("returnPct").asDouble(), 1e-9);
        assertFalse(abcDetailEvent.has("cagrPct"));
        assertEquals("2026-09-30", abcDetailEvent.get("fundamentalsQuarter").asText());

        assertEquals(List.of("date", "price", "ema50", "momentumScore"),
                textList(indexNifty50.get("weekly").get("columns")));
        assertEquals(140, indexNifty50.get("weekly").get("rows").size());
        assertEquals(4, indexNifty50.get("weekly").get("rows").get(0).size());
        assertEquals("index:nifty-50", indexNifty50.get("entity").get("id").asText());
        assertEquals("nifty-50", indexNifty50.get("entity").get("indexId").asText());
        assertEquals("https://www.screener.in/company/NIFTY/",
                indexNifty50.get("entity").get("screenerCompanyLink").asText());
        assertEquals(2, indexNifty50.get("peaks").size());
        assertEquals(2, indexNifty50.get("breakouts").size());
        assertFalse(indexNifty50.has("quarterly"));

        assertEquals(List.of("date", "price", "ema50", "momentumScore"),
                textList(indexNifty500.get("weekly").get("columns")));
        assertEquals("index:nifty-500", indexNifty500.get("entity").get("id").asText());
        assertEquals(0, indexNifty500.get("peaks").size());
        assertEquals(0, indexNifty500.get("breakouts").size());
        assertNotNull(indexMidcap.get("weekly"));
        assertNotNull(indexSmallcap.get("weekly"));

        JsonNode nifty50Summary = findSummaryIndex(summary, "nifty-50");
        assertNotNull(nifty50Summary);
        assertEquals("https://www.screener.in/company/NIFTY/",
                nifty50Summary.get("screenerCompanyLink").asText());
        assertTrue(nifty50Summary.get("isBreakoutThisWeek").asBoolean());
        assertEquals(2, nifty50Summary.get("breakoutCount").asInt());
        JsonNode nifty500Summary = findSummaryIndex(summary, "nifty-500");
        assertNotNull(nifty500Summary);
        assertEquals("https://www.screener.in/company/CNX500/",
                nifty500Summary.get("screenerCompanyLink").asText());
        assertFalse(nifty500Summary.get("isBreakoutThisWeek").asBoolean());
        assertEquals(0, nifty500Summary.get("breakoutCount").asInt());
    }

    @Test
    void rerunRemovesStaleDetailFilesAndProducesSameSummaryCounts() throws Exception {
        Path outputDirectory = tempDirectory.resolve("rerun");
        assertEquals(0, FixtureDatasetSupport.runFixtureApplication(outputDirectory));

        Path staleStock = outputDirectory.resolve("details/stocks/9999.json");
        Path staleIndex = outputDirectory.resolve("details/indices/removed-index.json");
        Files.writeString(staleStock, "{}");
        Files.writeString(staleIndex, "{}");

        assertEquals(0, FixtureDatasetSupport.runFixtureApplication(outputDirectory));

        assertFalse(Files.exists(staleStock));
        assertFalse(Files.exists(staleIndex));
        assertTrue(Files.isRegularFile(outputDirectory.resolve("details/stocks/2726.json")));
        assertTrue(Files.isRegularFile(outputDirectory.resolve("details/stocks/100.json")));
        assertFilesNoTemporaryLeftovers(outputDirectory);
        JsonNode summary = read(outputDirectory.resolve("summary.json"));
        assertEquals(2, summary.get("totalStocks").asInt());
        assertEquals(4, summary.get("totalIndices").asInt());
    }

    private static JsonNode read(Path path) throws Exception {
        return MAPPER.readTree(path.toFile());
    }

    private static JsonNode findFlatBreakoutByEventId(JsonNode breakouts, String eventId) {
        for (JsonNode event : breakouts) {
            if (eventId.equals(event.get("eventId").asText())) {
                return event;
            }
        }
        return null;
    }

    private static JsonNode findSummaryStock(JsonNode summary, String screenerCompanyId) {
        for (JsonNode stock : summary.get("stocks")) {
            if (screenerCompanyId.equals(stock.get("screenerCompanyId").asText())) {
                return stock;
            }
        }
        return null;
    }

    private static JsonNode findSummaryIndex(JsonNode summary, String indexId) {
        for (JsonNode index : summary.get("indices")) {
            if (indexId.equals(index.get("indexId").asText())) {
                return index;
            }
        }
        return null;
    }

    private static List<String> textList(JsonNode array) {
        List<String> values = new ArrayList<>();
        for (JsonNode node : array) {
            values.add(node.asText());
        }
        return values;
    }

    private static void assertFilesNoTemporaryLeftovers(Path root) throws Exception {
        try (var stream = Files.walk(root)) {
            List<Path> tempFiles = stream
                    .filter(Files::isRegularFile)
                    .filter(path -> path.getFileName().toString().contains(".tmp-"))
                    .toList();
            assertTrue(tempFiles.isEmpty(), "Found temporary files: " + tempFiles);
        }
    }
}
