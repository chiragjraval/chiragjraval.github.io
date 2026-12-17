package com.chirag.screener.common.analytics;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Objects;

/**
 * Close-only Supertrend(period, multiplier) calculator.
 *
 * <p>Matches the LLD §6.3 algorithm: close-only True Range, Wilder ATR with
 * first value at index {@code period} seeded from {@code TR[1..period]},
 * standard final-band carry/flip rules, and trend values {@code 1} (up),
 * {@code -1} (down), {@code 0} (warm-up).</p>
 */
public final class SupertrendCalculator {

    public record SupertrendResult(List<Double> supertrend, List<Integer> trend) {
        public SupertrendResult {
            supertrend = Collections.unmodifiableList(Objects.requireNonNull(supertrend, "supertrend"));
            trend = Collections.unmodifiableList(Objects.requireNonNull(trend, "trend"));
        }
    }

    private SupertrendCalculator() {
    }

    public static SupertrendResult calculate(List<Double> closes, int period, double multiplier) {
        WilderAtrCalculator.validateCloses(closes);
        if (period < 1) {
            throw new IllegalArgumentException("period must be positive");
        }
        if (!Double.isFinite(multiplier) || multiplier <= 0) {
            throw new IllegalArgumentException("multiplier must be finite and positive");
        }

        int size = closes.size();
        List<Double> supertrend = new ArrayList<>(Collections.nCopies(size, (Double) null));
        List<Integer> trend = new ArrayList<>(Collections.nCopies(size, 0));
        List<Double> atr = WilderAtrCalculator.atr(closes, period);
        if (size <= period) {
            return new SupertrendResult(supertrend, trend);
        }

        double[] finalUpper = new double[size];
        double[] finalLower = new double[size];

        int first = period;
        double close = closes.get(first);
        double atrValue = atr.get(first);
        double basicUpper = close + multiplier * atrValue;
        double basicLower = close - multiplier * atrValue;
        finalUpper[first] = basicUpper;
        finalLower[first] = basicLower;

        double midpoint = (finalUpper[first] + finalLower[first]) / 2.0;
        int previousTrend = close >= midpoint ? 1 : -1;
        supertrend.set(first, previousTrend == 1 ? finalLower[first] : finalUpper[first]);
        trend.set(first, previousTrend);

        for (int i = first + 1; i < size; i++) {
            close = closes.get(i);
            atrValue = atr.get(i);
            basicUpper = close + multiplier * atrValue;
            basicLower = close - multiplier * atrValue;

            finalUpper[i] = (basicUpper < finalUpper[i - 1] || closes.get(i - 1) > finalUpper[i - 1])
                    ? basicUpper
                    : finalUpper[i - 1];
            finalLower[i] = (basicLower > finalLower[i - 1] || closes.get(i - 1) < finalLower[i - 1])
                    ? basicLower
                    : finalLower[i - 1];

            int currentTrend;
            double currentLine;
            if (previousTrend == 1) {
                if (close < finalLower[i]) {
                    currentTrend = -1;
                    currentLine = finalUpper[i];
                } else {
                    currentTrend = 1;
                    currentLine = finalLower[i];
                }
            } else {
                if (close > finalUpper[i]) {
                    currentTrend = 1;
                    currentLine = finalLower[i];
                } else {
                    currentTrend = -1;
                    currentLine = finalUpper[i];
                }
            }
            trend.set(i, currentTrend);
            supertrend.set(i, currentLine);
            previousTrend = currentTrend;
        }

        return new SupertrendResult(supertrend, trend);
    }
}
