package com.chirag.longtermbreakout.model;

import java.time.LocalDate;
import java.util.List;

public record BreakoutsDocument(
        int schemaVersion,
        String generatedAt,
        LocalDate asOfWeek,
        List<AnalysisBreakoutEvent> breakouts) {

    public BreakoutsDocument {
        breakouts = breakouts == null ? List.of() : List.copyOf(breakouts);
    }
}
