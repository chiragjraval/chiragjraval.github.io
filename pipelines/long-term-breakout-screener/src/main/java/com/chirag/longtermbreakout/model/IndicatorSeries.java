package com.chirag.longtermbreakout.model;

import java.time.LocalDate;
import java.util.List;
import java.util.Objects;

/**
 * Ordered weekly indicator rows for one stock or index.
 */
public record IndicatorSeries(List<IndicatorRow> rows) {

    public IndicatorSeries {
        Objects.requireNonNull(rows, "rows");
        rows = List.copyOf(rows);
        if (rows.isEmpty()) {
            throw new IllegalArgumentException("IndicatorSeries rows must not be empty");
        }
    }

    public int size() {
        return rows.size();
    }

    public IndicatorRow row(int index) {
        return rows.get(index);
    }

    public List<LocalDate> dates() {
        return rows.stream().map(IndicatorRow::date).toList();
    }

    public List<Double> closes() {
        return rows.stream().map(IndicatorRow::price).toList();
    }

    public List<Double> supertrends() {
        return rows.stream().map(IndicatorRow::supertrend).toList();
    }

    public List<Double> momentumScores() {
        return rows.stream().map(IndicatorRow::momentumScore).toList();
    }
}
