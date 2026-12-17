package com.chirag.screener.common.analytics;

import org.junit.jupiter.api.Test;

import java.util.Arrays;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class PercentileCalculatorTest {

    @Test
    void computesStrictlyLowerPercentageOfValidHistory() {
        Double percentile = PercentileCalculator.percentStrictlyLower(
                5.0, Arrays.asList(1.0, 5.0, 3.0, null, 7.0));
        assertEquals(50.0, percentile, 0.0001);
        assertNull(PercentileCalculator.percentStrictlyLower(5.0, List.of()));
    }

    @Test
    void buildsSeriesUsingOnlyEarlierObservations() {
        List<Double> series = PercentileCalculator.percentStrictlyLowerSeries(
                Arrays.asList(1.0, 2.0, 2.0, 3.0, null));

        assertNull(series.get(0));
        assertEquals(100.0, series.get(1), 0.0001);
        assertEquals(50.0, series.get(2), 0.0001);
        assertEquals(100.0, series.get(3), 0.0001);
        assertNull(series.get(4));
    }
}
