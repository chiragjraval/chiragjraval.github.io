package com.chirag.screener.common.model;

import java.time.LocalDate;

/**
 * One weekly stock observation. Volume may be null if unavailable.
 */
public record WeeklyPricePoint(LocalDate date, double price, Double volume) {

    public WeeklyPricePoint {
        if (date == null) {
            throw new IllegalArgumentException("date must not be null");
        }
        if (!Double.isFinite(price) || price <= 0) {
            throw new IllegalArgumentException("price must be finite and positive for " + date);
        }
        if (volume != null && (!Double.isFinite(volume) || volume < 0)) {
            throw new IllegalArgumentException("volume must be finite and non-negative for " + date);
        }
    }
}
