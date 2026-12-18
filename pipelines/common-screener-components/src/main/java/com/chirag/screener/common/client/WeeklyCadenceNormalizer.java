package com.chirag.screener.common.client;

import com.chirag.screener.common.exception.ScreenerParseException;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.TreeMap;

/**
 * Normalizes mostly-weekly Screener series by dropping occasional observations
 * that are too close to the previously retained point.
 */
final class WeeklyCadenceNormalizer {

    private static final int MIN_WEEKLY_GAP_DAYS = 5;
    private static final int MAX_ABSOLUTE_IRREGULAR_OBSERVATIONS = 2;
    private static final double MAX_IRREGULAR_OBSERVATION_RATIO = 0.05;

    private WeeklyCadenceNormalizer() {
    }

    static TreeMap<LocalDate, Double> normalize(
            TreeMap<LocalDate, Double> values, String responseLabel) {
        TreeMap<LocalDate, Double> normalized = new TreeMap<>();
        LocalDate previousKept = null;
        int dropped = 0;

        for (Map.Entry<LocalDate, Double> entry : values.entrySet()) {
            LocalDate date = entry.getKey();
            if (previousKept != null
                    && ChronoUnit.DAYS.between(previousKept, date) < MIN_WEEKLY_GAP_DAYS) {
                dropped++;
                continue;
            }
            normalized.put(date, entry.getValue());
            previousKept = date;
        }

        int maxDropped = Math.max(
                MAX_ABSOLUTE_IRREGULAR_OBSERVATIONS,
                (int) Math.ceil(values.size() * MAX_IRREGULAR_OBSERVATION_RATIO));
        if (normalized.size() < 2) {
            throw new ScreenerParseException(
                    "Screener " + responseLabel + " observations are not weekly");
        }
        if (dropped > maxDropped) {
            throw new ScreenerParseException(
                    "Screener " + responseLabel + " observations are not weekly: dropped "
                            + dropped + " of " + values.size() + " irregular observations");
        }
        return normalized;
    }
}
