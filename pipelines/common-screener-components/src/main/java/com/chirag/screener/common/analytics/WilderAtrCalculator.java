package com.chirag.screener.common.analytics;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Objects;

/**
 * Close-only True Range and Wilder ATR utilities for the long-term breakout screener.
 *
 * <p>True range is defined as {@code TR[0] = 0} and
 * {@code TR[i] = |close[i] - close[i-1]|} for {@code i >= 1}. The first ATR
 * value is available at index {@code period} and is seeded with the average of
 * {@code TR[1..period]}; subsequent values use Wilder smoothing.</p>
 */
public final class WilderAtrCalculator {

    private WilderAtrCalculator() {
    }

    public static List<Double> trueRanges(List<Double> closes) {
        validateCloses(closes);
        if (closes.isEmpty()) {
            return List.of();
        }
        List<Double> ranges = new ArrayList<>(closes.size());
        ranges.add(0.0);
        for (int i = 1; i < closes.size(); i++) {
            ranges.add(Math.abs(closes.get(i) - closes.get(i - 1)));
        }
        return Collections.unmodifiableList(ranges);
    }

    public static List<Double> atr(List<Double> closes, int period) {
        validateCloses(closes);
        if (period < 1) {
            throw new IllegalArgumentException("period must be positive");
        }
        List<Double> ranges = trueRanges(closes);
        List<Double> atr = new ArrayList<>(Collections.nCopies(ranges.size(), (Double) null));
        if (ranges.size() <= period) {
            return Collections.unmodifiableList(atr);
        }

        double seedSum = 0.0;
        for (int i = 1; i <= period; i++) {
            seedSum += ranges.get(i);
        }
        double value = seedSum / period;
        atr.set(period, value);
        for (int i = period + 1; i < ranges.size(); i++) {
            value = (value * (period - 1) + ranges.get(i)) / period;
            atr.set(i, value);
        }
        return Collections.unmodifiableList(atr);
    }

    static void validateCloses(List<Double> closes) {
        Objects.requireNonNull(closes, "closes");
        for (Double close : closes) {
            if (close == null || !Double.isFinite(close)) {
                throw new IllegalArgumentException("closes must contain finite non-null values");
            }
        }
    }
}
