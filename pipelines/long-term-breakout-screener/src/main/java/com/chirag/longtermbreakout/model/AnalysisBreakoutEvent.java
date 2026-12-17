package com.chirag.longtermbreakout.model;

import java.time.LocalDate;

/**
 * Flat long-term stock breakout row in {@code breakouts.json}.
 */
public record AnalysisBreakoutEvent(
        String eventId,
        String screenerCompanyId,
        String companyCode,
        String companyName,
        Double marketCap,
        LocalDate peakDate,
        double peakPrice,
        LocalDate breakoutDate,
        int breakoutYear,
        double entryPrice,
        int weeksToBreak,
        String status,
        LocalDate exitDate,
        Double exitPrice,
        Integer holdWeeks,
        Double returnPct,
        Double cagrPct,
        Double momentumScore,
        Double fundamentalsScore,
        LocalDate fundamentalsQuarter,
        Double salesDurability,
        Double netProfitDurability) {
}
