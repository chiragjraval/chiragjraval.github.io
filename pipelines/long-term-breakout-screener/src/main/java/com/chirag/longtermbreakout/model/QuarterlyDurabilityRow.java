package com.chirag.longtermbreakout.model;

import java.time.LocalDate;

/**
 * Computed quarterly row with TTM values, durability percentages, and composite score.
 */
public record QuarterlyDurabilityRow(
        LocalDate date,
        Double sales,
        Double gpm,
        Double opm,
        Double npm,
        Double grossProfit,
        Double operatingProfit,
        Double netProfit,
        Double salesTtm,
        Double grossProfitTtm,
        Double operatingProfitTtm,
        Double netProfitTtm,
        Double salesDurability,
        Double grossProfitDurability,
        Double operatingProfitDurability,
        Double netProfitDurability,
        Double fundamentalsScore,
        int priorQuarterCount) {
}
