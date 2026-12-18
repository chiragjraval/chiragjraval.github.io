package com.chirag.longtermbreakout.model;

import java.time.LocalDate;

/**
 * Flat stock breakout row in {@code breakouts.json} (all short-term and
 * long-term events).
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
        boolean isLongTerm,
        boolean isAth,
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
