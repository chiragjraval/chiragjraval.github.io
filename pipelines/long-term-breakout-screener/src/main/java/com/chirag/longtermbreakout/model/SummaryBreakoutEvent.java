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
        String status,
        Double returnPct,
        Double cagrPct,
        Double momentumScore,
        Double fundamentalsScore) {
}
