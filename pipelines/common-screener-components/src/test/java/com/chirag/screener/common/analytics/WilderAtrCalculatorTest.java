package com.chirag.screener.common.analytics;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class WilderAtrCalculatorTest {

    @Test
    void usesCloseOnlyTrueRange() {
        List<Double> tr = WilderAtrCalculator.trueRanges(List.of(10.0, 11.0, 13.0, 12.0));

        assertEquals(0.0, tr.get(0), 0.0001);
        assertEquals(1.0, tr.get(1), 0.0001);
        assertEquals(2.0, tr.get(2), 0.0001);
        assertEquals(1.0, tr.get(3), 0.0001);
    }

    @Test
    void seedsFirstAtrAtPeriodThenWilderSmooths() {
        List<Double> atr = WilderAtrCalculator.atr(List.of(10.0, 11.0, 13.0, 12.0, 16.0), 3);

        assertNull(atr.get(0));
        assertNull(atr.get(1));
        assertNull(atr.get(2));
        assertEquals((1.0 + 2.0 + 1.0) / 3.0, atr.get(3), 0.0001);
        assertEquals(((1.0 + 2.0 + 1.0) / 3.0 * 2.0 + 4.0) / 3.0, atr.get(4), 0.0001);
    }

    @Test
    void shorterThanPeriodHasOnlyNulls() {
        List<Double> atr = WilderAtrCalculator.atr(List.of(10.0, 11.0, 12.0), 3);
        assertEquals(java.util.Arrays.asList(null, null, null), atr);
    }
}
