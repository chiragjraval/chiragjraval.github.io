package com.chirag.longtermbreakout.model;

import com.chirag.screener.common.model.IndexDefinition;
import com.chirag.screener.common.model.IndexWeeklyPoint;

import java.util.List;
import java.util.Objects;

/**
 * Collected weekly price series for one configured index.
 */
public record IndexData(IndexDefinition definition, List<IndexWeeklyPoint> weeklyPoints) {

    public IndexData {
        Objects.requireNonNull(definition, "definition");
        Objects.requireNonNull(weeklyPoints, "weeklyPoints");
        weeklyPoints = List.copyOf(weeklyPoints);
        if (weeklyPoints.isEmpty()) {
            throw new IllegalArgumentException("weeklyPoints must not be empty for a collected index");
        }
    }
}
