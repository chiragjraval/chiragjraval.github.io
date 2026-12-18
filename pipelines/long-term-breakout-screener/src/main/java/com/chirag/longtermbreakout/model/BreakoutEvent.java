package com.chirag.longtermbreakout.model;

import java.time.LocalDate;

/**
 * Breakout event included in stock and index detail documents.
 */
public record BreakoutEvent(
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
        Double fundamentalsScore,
        LocalDate fundamentalsQuarter) {
}
