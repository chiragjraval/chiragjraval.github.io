package com.chirag.screener.common.analytics;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Objects;

/**
 * Exponential moving average with an SMA seed at the end of the warm-up window.
 */
public final class EmaCalculator {

    private EmaCalculator() {
    }

    /**
     * Computes an EMA for the supplied values. Values before the first full
     * period are null; a null value resets the warm-up state.
     */
    public static List<Double> calculate(List<Double> values, int period) {
        Objects.requireNonNull(values, "values");
        if (period < 1) {
            throw new IllegalArgumentException("period must be positive");
        }
        List<Double> result = new ArrayList<>(values.size());
        double multiplier = 2.0 / (period + 1);
        double warmupSum = 0.0;
        int warmupCount = 0;
        Double ema = null;

        for (Double value : values) {
            if (value == null || !Double.isFinite(value)) {
                warmupSum = 0.0;
                warmupCount = 0;
                ema = null;
                result.add(null);
                continue;
            }
            if (ema == null) {
                warmupSum += value;
                warmupCount++;
                if (warmupCount == period) {
                    ema = warmupSum / period;
                    result.add(ema);
                } else {
                    result.add(null);
                }
            } else {
                ema = value * multiplier + ema * (1.0 - multiplier);
                result.add(ema);
            }
        }
        return Collections.unmodifiableList(result);
    }
}
