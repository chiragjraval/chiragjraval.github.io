package com.chirag.screener.common.model;

import java.time.LocalDate;

/**
 * One weekly index price observation.
 */
public record IndexWeeklyPoint(LocalDate date, double price) {

    public IndexWeeklyPoint {
        if (date == null) {
            throw new IllegalArgumentException("date must not be null");
        }
        if (!Double.isFinite(price) || price <= 0) {
            throw new IllegalArgumentException("price must be finite and positive for " + date);
        }
    }
}
