package com.chirag.longtermbreakout.model;

import com.chirag.screener.common.model.CompanyAttributes;
import com.chirag.screener.common.model.QuarterlyResult;
import com.chirag.screener.common.model.ScreenerEntityRef;
import com.chirag.screener.common.model.WeeklyPricePoint;

import java.util.List;
import java.util.Objects;

/**
 * Collected data for one stock. Attributes may be null when the company page
 * could not be parsed; quarterly results may be empty when fundamentals failed.
 */
public record StockData(
        ScreenerEntityRef entity,
        CompanyAttributes attributes,
        List<WeeklyPricePoint> weeklyPrices,
        List<QuarterlyResult> quarterlyResults) {

    public StockData {
        Objects.requireNonNull(entity, "entity");
        Objects.requireNonNull(weeklyPrices, "weeklyPrices");
        weeklyPrices = List.copyOf(weeklyPrices);
        if (weeklyPrices.isEmpty()) {
            throw new IllegalArgumentException("weeklyPrices must not be empty for a collected stock");
        }
        Objects.requireNonNull(quarterlyResults, "quarterlyResults");
        quarterlyResults = List.copyOf(quarterlyResults);
    }

    public boolean hasMissingFundamentals() {
        return quarterlyResults.isEmpty();
    }
}
