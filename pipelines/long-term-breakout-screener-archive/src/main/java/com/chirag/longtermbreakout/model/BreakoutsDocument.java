package com.chirag.longtermbreakout.model;

import java.time.LocalDate;
import java.util.List;

/**
 * Flat stock breakouts document containing all short-term and long-term
 * events, sorted newest first.
 */
public record BreakoutsDocument(
        int schemaVersion,
        String generatedAt,
        LocalDate asOfWeek,
        List<AnalysisBreakoutEvent> breakouts) {

    public BreakoutsDocument {
        breakouts = breakouts == null ? List.of() : List.copyOf(breakouts);
    }
}
