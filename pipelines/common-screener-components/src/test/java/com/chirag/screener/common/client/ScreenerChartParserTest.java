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
}
