package com.chirag.longtermbreakout.model;

import java.time.LocalDate;
import java.util.List;

public record SummaryDocument(
        int schemaVersion,
        String generatedAt,
        LocalDate asOfWeek,
        List<LocalDate> weeklyDates,
        BenchmarkSummary benchmark,
        int totalStocks,
        int totalIndices,
        DataQualitySummary dataQuality,
        List<StockSummary> stocks,
        List<IndexSummary> indices) {

    public SummaryDocument {
        weeklyDates = weeklyDates == null ? List.of() : List.copyOf(weeklyDates);
        stocks = stocks == null ? List.of() : List.copyOf(stocks);
        indices = indices == null ? List.of() : List.copyOf(indices);
    }
}
