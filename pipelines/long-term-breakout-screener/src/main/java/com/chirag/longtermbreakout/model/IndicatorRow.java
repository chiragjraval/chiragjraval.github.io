package com.chirag.longtermbreakout.model;

import java.time.LocalDate;

/**
 * Computed weekly indicators and momentum helper values for one observation.
 */
public record IndicatorRow(
        LocalDate date,
        double price,
        Double ema50,
        Double volume,
        Double volumeEma50,
        Double supertrend,
        int trend,
        Double roc13w,
        Double roc26w,
        Double roc52w,
        Double benchRoc26w,
        Double relativeReturn26w,
        Double absoluteMomentumScore,
        Double relativeMomentumScore,
        Double momentumScore) {

    public IndicatorRow {
        if (date == null) {
            throw new IllegalArgumentException("date must not be null");
        }
        if (!Double.isFinite(price) || price <= 0) {
            throw new IllegalArgumentException("price must be finite and positive for " + date);
        }
        if (trend < -1 || trend > 1) {
            throw new IllegalArgumentException("trend must be -1, 0, or 1 for " + date);
        }
    }
}
