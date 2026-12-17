package com.chirag.longtermbreakout.model;

import java.time.LocalDate;
import java.util.List;

public record IndexDetailDocument(
        int schemaVersion,
        String generatedAt,
        IndexDetailEntity entity,
        LocalDate asOfWeek,
        WeeklySeries weekly,
        List<Peak> peaks,
        List<BreakoutEvent> breakouts) {

    public IndexDetailDocument {
        peaks = peaks == null ? List.of() : List.copyOf(peaks);
        breakouts = breakouts == null ? List.of() : List.copyOf(breakouts);
    }
}
