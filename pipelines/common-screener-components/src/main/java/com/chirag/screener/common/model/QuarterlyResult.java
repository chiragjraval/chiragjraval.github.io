package com.chirag.screener.common.model;

import java.time.LocalDate;

/**
 * One quarterly observation with margins and derived absolute values.
 * Any metric can be null when the Screener response has no value.
 */
public record QuarterlyResult(
        LocalDate date,
        Double sales,
        Double gpm,
        Double opm,
        Double npm,
        Double grossProfit,
        Double operatingProfit,
        Double netProfit) {

    public QuarterlyResult {
        if (date == null) {
            throw new IllegalArgumentException("date must not be null");
        }
        requireFiniteOrNull(sales, "sales");
        requireFiniteOrNull(gpm, "gpm");
        requireFiniteOrNull(opm, "opm");
        requireFiniteOrNull(npm, "npm");
        requireFiniteOrNull(grossProfit, "grossProfit");
        requireFiniteOrNull(operatingProfit, "operatingProfit");
        requireFiniteOrNull(netProfit, "netProfit");
    }

    public static QuarterlyResult fromMetrics(
            LocalDate date, Double sales, Double gpm, Double opm, Double npm) {
        return new QuarterlyResult(
                date,
                sales,
                gpm,
                opm,
                npm,
                absoluteValue(sales, gpm),
                absoluteValue(sales, opm),
                absoluteValue(sales, npm));
    }

    private static Double absoluteValue(Double sales, Double marginPercent) {
        if (sales == null || marginPercent == null) {
            return null;
        }
        return sales * marginPercent / 100.0;
    }

    private static void requireFiniteOrNull(Double value, String name) {
        if (value != null && !Double.isFinite(value)) {
            throw new IllegalArgumentException(name + " must be finite when provided");
        }
    }
}
