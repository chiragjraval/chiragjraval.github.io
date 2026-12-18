package com.chirag.longtermbreakout.model;

import java.time.LocalDate;

/**
 * This-week breakout event embedded in summary stock rows.
 */
public record SummaryBreakoutEvent(
        String eventId,
        LocalDate peakDate,
        double peakPrice,
        LocalDate breakoutDate,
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
        Double fundamentalsScore) {
}
