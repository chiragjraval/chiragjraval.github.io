package com.chirag.longtermbreakout.model;

import java.util.List;

public record DataQualitySummary(
        List<DataQuality.SkippedStock> skippedStocks,
        int stocksWithMissingFundamentals) {

    public DataQualitySummary {
        skippedStocks = skippedStocks == null ? List.of() : List.copyOf(skippedStocks);
    }
}
