package com.chirag.longtermbreakout.model;

import java.time.LocalDate;

public record IndexSummary(
        String id,
        String type,
        String indexId,
        String name,
        String screenerCompanyId,
        String detailFile,
        LocalDate latestDate,
        double latestPrice,
        Double latestMomentumScore,
        boolean isBreakoutThisWeek,
        int breakoutCount) {
}
