package com.chirag.longtermbreakout.model;

import java.time.LocalDate;
import java.util.List;

public record StockSummary(
        String id,
        String type,
        String screenerCompanyId,
        String companyCode,
        String companyName,
        String screenerCompanyLink,
        String detailFile,
        Double marketCap,
        Double peRatio,
        LocalDate latestDate,
        double latestPrice,
        Double latestMomentumScore,
        Double latestFundamentalsScore,
        boolean isLongTermBreakoutThisWeek,
        List<SummaryBreakoutEvent> thisWeekBreakouts,
        int longTermBreakoutCount,
        int openTradeCount) {

    public StockSummary {
        thisWeekBreakouts = thisWeekBreakouts == null ? List.of() : List.copyOf(thisWeekBreakouts);
    }
}
