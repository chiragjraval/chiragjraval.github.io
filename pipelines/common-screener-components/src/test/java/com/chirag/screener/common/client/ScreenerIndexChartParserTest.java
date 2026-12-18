package com.chirag.screener.common.client;

import com.chirag.screener.common.exception.ScreenerParseException;
import com.chirag.screener.common.model.IndexWeeklyPoint;
import com.chirag.screener.common.testsupport.TestFixtures;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class ScreenerIndexChartParserTest {

    @Test
    void parsesWeeklyIndexFixture() throws Exception {
        List<IndexWeeklyPoint> points = ScreenerIndexChartParser.parse(
                TestFixtures.read("fixtures/index-weekly.json"));

        assertEquals(2, points.size());
        assertEquals("2019-01-04", points.get(0).date().toString());
        assertEquals(10727.35, points.get(0).price(), 0.001);
        assertEquals(10893.15, points.get(1).price(), 0.001);
    }

    @Test
    void acceptsMetricOrLabelBasedWeeklyDataAndReversedPairs() {
        List<IndexWeeklyPoint> metricBased = ScreenerIndexChartParser.parse("""
                {"datasets":[{"metric":"Index Price","label":"Index value","values":[
                  [25000,"2026-11-06"],["2026-11-13",25100]
                ]}]}
                """);
        assertEquals(2, metricBased.size());
        assertEquals(25000.0, metricBased.get(0).price(), 0.001);
        assertEquals("2026-11-13", metricBased.get(1).date().toString());

        List<IndexWeeklyPoint> labelBased = ScreenerIndexChartParser.parse("""
                {"datasets":[{"label":"Index Price","values":[
                  ["2026-11-06","25000"],["2026-11-13","25100"]
                ]}]}
                """);
        assertEquals(2, labelBased.size());
        assertEquals(25100.0, labelBased.get(1).price(), 0.001);
    }

    @Test
    void rejectsNonWeeklyMissingOrConflictingData() {
        assertThrows(ScreenerParseException.class, () -> ScreenerIndexChartParser.parse(
                "{\"meta\":{\"is_weekly\":false},\"datasets\":[]}"));
        assertThrows(ScreenerParseException.class, () -> ScreenerIndexChartParser.parse("""
                {"datasets":[{"metric":"Index Price","values":[
                  ["2026-11-12","25000"],["2026-11-13","25100"]
                ]}]}
                """));
        assertThrows(ScreenerParseException.class, () -> ScreenerIndexChartParser.parse("""
                {"datasets":[{"metric":"Index Price","values":[["2026-11-13","25100"]]}]}
                """));
        assertThrows(ScreenerParseException.class, () -> ScreenerIndexChartParser.parse("""
                {"meta":{"is_weekly":true},"datasets":[{"metric":"Index Price","values":[
                  ["2026-11-06","25000"],["2026-11-13","25100"],["2026-11-13","25200"]
                ]}]}
                """));
        assertThrows(ScreenerParseException.class, () -> ScreenerIndexChartParser.parse(
                "{\"meta\":{\"is_weekly\":true},\"datasets\":[]}"));
    }

    @Test
    void normalizesOccasionalShortGapsAndRejectsBroadlyDailySeries() {
        List<IndexWeeklyPoint> points = ScreenerIndexChartParser.parse("""
                {"meta":{"is_weekly":true},"datasets":[{"metric":"Index Price","values":[
                  ["2026-11-06","25000"],
                  ["2026-11-09","25100"],
                  ["2026-11-13","25200"],
                  ["2026-11-20","25300"],
                  ["2026-11-21","25400"],
                  ["2026-11-27","25500"],
                  ["2026-12-04","25600"]
                ]}]}
                """);

        assertEquals(5, points.size());
        assertEquals("2026-11-13", points.get(1).date().toString());
        assertEquals(25500.0, points.get(3).price(), 0.001);

        assertThrows(ScreenerParseException.class, () -> ScreenerIndexChartParser.parse("""
                {"meta":{"is_weekly":true},"datasets":[{"metric":"Index Price","values":[
                  ["2026-11-02","25000"],
                  ["2026-11-03","25100"],
                  ["2026-11-04","25200"],
                  ["2026-11-05","25300"],
                  ["2026-11-06","25400"],
                  ["2026-11-07","25500"],
                  ["2026-11-08","25600"],
                  ["2026-11-09","25700"],
                  ["2026-11-10","25800"],
                  ["2026-11-11","25900"]
                ]}]}
                """));
    }
}
