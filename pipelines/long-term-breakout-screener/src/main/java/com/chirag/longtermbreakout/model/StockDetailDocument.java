package com.chirag.longtermbreakout.model;

import java.time.LocalDate;
import java.util.List;

public record StockDetailDocument(
        int schemaVersion,
        String generatedAt,
        StockDetailEntity entity,
        LocalDate asOfWeek,
        WeeklySeries weekly,
        QuarterlySeries quarterly,
        List<Peak> peaks,
        List<BreakoutEvent> breakouts) {

    public StockDetailDocument {
        peaks = peaks == null ? List.of() : List.copyOf(peaks);
        breakouts = breakouts == null ? List.of() : List.copyOf(breakouts);
    }
}
