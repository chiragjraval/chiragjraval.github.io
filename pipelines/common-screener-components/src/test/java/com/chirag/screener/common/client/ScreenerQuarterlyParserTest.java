package com.chirag.screener.common.client;

import com.chirag.screener.common.exception.ScreenerParseException;
import com.chirag.screener.common.model.QuarterlyResult;
import com.chirag.screener.common.testsupport.TestFixtures;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

class ScreenerQuarterlyParserTest {

    @Test
    void parsesQuarterlyMetricsAndComputesAbsoluteValuesWithNullPropagation() throws Exception {
        List<QuarterlyResult> results = ScreenerQuarterlyParser.parse(
                TestFixtures.read("fixtures/quarterly-results.json"));

        assertEquals(3, results.size());

        QuarterlyResult first = results.get(0);
        assertEquals("2025-12-31", first.date().toString());
        assertEquals(100.0, first.sales(), 0.001);
        assertEquals(20.0, first.grossProfit(), 0.001);
        assertEquals(15.0, first.operatingProfit(), 0.001);
        assertEquals(10.0, first.netProfit(), 0.001);

        QuarterlyResult second = results.get(1);
        assertEquals("2026-03-31", second.date().toString());
        assertNull(second.gpm());
        assertNull(second.grossProfit());
        assertEquals(16.0, second.opm(), 0.001);
        assertEquals(32.0, second.operatingProfit(), 0.001);
        assertEquals(22.0, second.netProfit(), 0.001);

        QuarterlyResult third = results.get(2);
        assertEquals("2026-06-30", third.date().toString());
        assertNull(third.opm());
        assertNull(third.operatingProfit());
        assertEquals(75.0, third.grossProfit(), 0.001);
        assertEquals(37.5, third.netProfit(), 0.001);
    }

    @Test
    void supportsReversedDateValuePairsAndRejectsConflicts() {
        List<QuarterlyResult> results = ScreenerQuarterlyParser.parse("""
                {"datasets":[
                  {"metric":"Quarter Sales","values":[[1000,"2026-03-31"]]},
                  {"metric":"GPM","values":[["2026-03-31",20]]}
                ]}
                """);
        assertEquals(1, results.size());
        assertEquals("2026-03-31", results.get(0).date().toString());
        assertEquals(200.0, results.get(0).grossProfit(), 0.001);

        assertThrows(ScreenerParseException.class, () -> ScreenerQuarterlyParser.parse("""
                {"datasets":[
                  {"metric":"Quarter Sales","values":[["2026-03-31",100],["2026-03-31",200]]}
                ]}
                """));
        assertThrows(ScreenerParseException.class, () -> ScreenerQuarterlyParser.parse("{}"));
    }
}
