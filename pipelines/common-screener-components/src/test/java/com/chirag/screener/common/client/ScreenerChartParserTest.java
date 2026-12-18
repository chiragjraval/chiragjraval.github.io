package com.chirag.screener.common.client;

import com.chirag.screener.common.exception.ScreenerParseException;
import com.chirag.screener.common.model.WeeklyPricePoint;
import com.chirag.screener.common.testsupport.TestFixtures;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

class ScreenerChartParserTest {

    @Test
    void parsesWeeklyStockResponseWithVolumeTriples() throws Exception {
        List<WeeklyPricePoint> points = ScreenerChartParser.parseWeeklyStockResponse(
                TestFixtures.read("fixtures/weekly-stock.json"));

        assertEquals(4, points.size());
        assertEquals("2026-11-20", points.get(0).date().toString());
        assertEquals(100.5, points.get(0).price(), 0.001);
        assertEquals(1000.0, points.get(0).volume(), 0.001);

        assertEquals("2026-11-27", points.get(1).date().toString());
        assertEquals(101.0, points.get(1).price(), 0.001);
        assertEquals(2500.0, points.get(1).volume(), 0.001);

        assertEquals("2026-12-04", points.get(2).date().toString());
        assertEquals(102.25, points.get(2).price(), 0.001);
        assertNull(points.get(2).volume());

        assertEquals("2026-12-11", points.get(3).date().toString());
        assertEquals(3000.0, points.get(3).volume(), 0.001);
    }

    @Test
    void acceptsWeeklyDataWithoutMetaWhenCadenceIsVerifiable() {
        List<WeeklyPricePoint> points = ScreenerChartParser.parseWeeklyStockResponse("""
                {"datasets":[{"metric":"Price","values":[["2026-11-20",100],["2026-11-27",101]]}]}
                """);
        assertEquals(2, points.size());
        assertEquals(101.0, points.get(1).price(), 0.001);
    }

    @Test
    void rejectsDailyMissingMetaAndConflictingResponses() {
        assertThrows(ScreenerParseException.class, () -> ScreenerChartParser.parseWeeklyStockResponse("""
                {"meta":{"is_weekly":false},"datasets":[{"metric":"Price","values":[["2026-11-20",100]]}]}
                """));
        assertThrows(ScreenerParseException.class, () -> ScreenerChartParser.parseWeeklyStockResponse("""
                {"datasets":[{"metric":"Price","values":[["2026-11-20",100]]}]}
                """));
        assertThrows(ScreenerParseException.class, () -> ScreenerChartParser.parseWeeklyStockResponse("""
                {"meta":{"is_weekly":true},"datasets":[
                  {"metric":"Price","values":[["2026-11-20",100],["2026-11-20",101]]}
                ]}
                """));
        assertThrows(ScreenerParseException.class, () -> ScreenerChartParser.parseWeeklyStockResponse("""
                {"meta":{"is_weekly":true},"datasets":[
                  {"metric":"Price","values":[["2026-11-12",100],["2026-11-13",101]]}
                ]}
                """));
        assertThrows(ScreenerParseException.class, () -> ScreenerChartParser.parseWeeklyStockResponse("""
                {"meta":{"is_weekly":true},"datasets":[]}
                """));
    }

    @Test
    void normalizesOccasionalShortGapsInMostlyWeeklySeries() {
        List<WeeklyPricePoint> points = ScreenerChartParser.parseWeeklyStockResponse("""
                {"meta":{"is_weekly":true},"datasets":[
                  {"metric":"Price","values":[
                    ["2026-11-06",100],
                    ["2026-11-09",101],
                    ["2026-11-13",102],
                    ["2026-11-20",103],
                    ["2026-11-21",104],
                    ["2026-11-27",105],
                    ["2026-12-04",106]
                  ]},
                  {"metric":"Volume","values":[
                    ["2026-11-06",1000],
                    ["2026-11-09",1100],
                    ["2026-11-13",1200],
                    ["2026-11-20",1300],
                    ["2026-11-21",1400],
                    ["2026-11-27",1500],
                    ["2026-12-04",1600]
                  ]}
                ]}
                """);

        assertEquals(5, points.size());
        assertEquals(List.of(
                "2026-11-06",
                "2026-11-13",
                "2026-11-20",
                "2026-11-27",
                "2026-12-04"), points.stream().map(point -> point.date().toString()).toList());
        assertEquals(1000.0, points.get(0).volume(), 0.001);
        assertEquals(1500.0, points.get(3).volume(), 0.001);
    }

    @Test
    void rejectsBroadlyDailySeries() {
        assertThrows(ScreenerParseException.class, () -> ScreenerChartParser.parseWeeklyStockResponse("""
                {"meta":{"is_weekly":true},"datasets":[{"metric":"Price","values":[
                  ["2026-11-02",100],
                  ["2026-11-03",101],
                  ["2026-11-04",102],
                  ["2026-11-05",103],
                  ["2026-11-06",104],
                  ["2026-11-07",105],
                  ["2026-11-08",106],
                  ["2026-11-09",107],
                  ["2026-11-10",108],
                  ["2026-11-11",109]
                ]}]}
                """));
    }
}
