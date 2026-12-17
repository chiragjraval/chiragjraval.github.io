package com.chirag.screener.common.analytics;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Percentile helpers used by the dual-momentum calculation.
 */
public final class PercentileCalculator {

    private PercentileCalculator() {
    }

    /**
     * Returns the percentage of non-null history values strictly lower than
     * {@code current}, in the range 0..100. Returns null when history has no
     * valid observations.
     */
    public static Double percentStrictlyLower(double current, List<Double> history) {
        if (!Double.isFinite(current)) {
            throw new IllegalArgumentException("current must be finite");
        }
        if (history == null) {
            return null;
        }
        int count = 0;
        int lower = 0;
        for (Double value : history) {
            if (value == null || !Double.isFinite(value)) {
                continue;
            }
            count++;
            if (value < current) {
                lower++;
            }
        }
        if (count == 0) {
            return null;
        }
        return 100.0 * lower / count;
    }

    /**
     * Computes the strictly-lower percentile series using only earlier
     * non-null observations for each index. The first valid observation has
     * a null percentile because it has no prior history.
     */
    public static List<Double> percentStrictlyLowerSeries(List<Double> values) {
        if (values == null) {
            return List.of();
        }
        List<Double> result = new ArrayList<>(values.size());
        List<Double> prior = new ArrayList<>();
        for (Double current : values) {
            if (current == null || !Double.isFinite(current)) {
                result.add(null);
                continue;
            }
            result.add(percentStrictlyLower(current, prior));
            prior.add(current);
        }
        return Collections.unmodifiableList(result);
    }
}
