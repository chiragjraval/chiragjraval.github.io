package com.chirag.longtermbreakout.service;

import com.chirag.longtermbreakout.config.LtbConfig;
import com.chirag.longtermbreakout.model.IndicatorRow;
import com.chirag.longtermbreakout.model.IndicatorSeries;
import com.chirag.longtermbreakout.model.QuarterlyDurabilityRow;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

/**
 * Detects strict local peaks, buffered breakouts above the 50-week EMA,
 * EMA50 trail exits, and return figures for all events.
 */
public final class PeakBreakoutAnalyzer {

    private static final double THRESHOLD_EPSILON = 1e-9;

    private final DurabilityService durabilityService;

    public PeakBreakoutAnalyzer() {
        this(new DurabilityService());
    }

    public PeakBreakoutAnalyzer(DurabilityService durabilityService) {
        this.durabilityService = Objects.requireNonNull(durabilityService, "durabilityService");
    }

    public record DetectedPeak(
            int index,
            LocalDate date,
            double price,
            String status,
            LocalDate breakoutDate) {
    }

    public record AnalyzedBreakout(
            String eventId,
            int peakIndex,
            LocalDate peakDate,
            double peakPrice,
            int breakoutIndex,
            LocalDate breakoutDate,
            double entryPrice,
            int weeksToBreak,
            boolean isLongTerm,
            boolean isAth,
            String status,
            LocalDate exitDate,
            Double exitPrice,
            Integer holdWeeks,
            Double returnPct,
            Double momentumScore,
            Double fundamentalsScore,
            LocalDate fundamentalsQuarter,
            Double salesDurability,
            Double netProfitDurability) {
    }

    public record AnalysisResult(List<DetectedPeak> peaks, List<AnalyzedBreakout> breakouts) {
        public AnalysisResult {
            peaks = peaks == null ? List.of() : List.copyOf(peaks);
            breakouts = breakouts == null ? List.of() : List.copyOf(breakouts);
        }
    }

    public AnalysisResult analyze(
            IndicatorSeries series,
            LocalDate asOfWeek,
            String entityIdPrefix,
            List<QuarterlyDurabilityRow> quarterlyRows) {
        Objects.requireNonNull(series, "series");
        Objects.requireNonNull(asOfWeek, "asOfWeek");
        if (entityIdPrefix == null || entityIdPrefix.isBlank()) {
            throw new IllegalArgumentException("entityIdPrefix must not be blank");
        }
        List<QuarterlyDurabilityRow> quarterly = quarterlyRows == null ? List.of() : quarterlyRows;

        int size = series.size();
        int neighborWeeks = LtbConfig.PEAK_NEIGHBOR_WEEKS;
        List<DetectedPeak> peaks = new ArrayList<>();
        List<AnalyzedBreakout> breakouts = new ArrayList<>();

        for (int i = neighborWeeks; i <= size - 1 - neighborWeeks; i++) {
            double peakPrice = series.row(i).price();
            boolean isPeak = true;
            for (int k = 1; k <= neighborWeeks; k++) {
                if (peakPrice <= series.row(i - k).price() || peakPrice <= series.row(i + k).price()) {
                    isPeak = false;
                    break;
                }
            }
            if (!isPeak) {
                continue;
            }

            double priorAthAtPeak = Double.NEGATIVE_INFINITY;
            for (int k = 0; k <= i; k++) {
                priorAthAtPeak = Math.max(priorAthAtPeak, series.row(k).price());
            }
            boolean isAth = peakPrice >= priorAthAtPeak - THRESHOLD_EPSILON;

            double breakoutThreshold = peakPrice * (1.0 + LtbConfig.BREAKOUT_MIN_PCT / 100.0);
            int breakoutIndex = -1;
            for (int j = i + 1; j < size; j++) {
                IndicatorRow row = series.row(j);
                boolean clearedPeakBuffer = row.price() - breakoutThreshold >= -THRESHOLD_EPSILON;
                boolean aboveEma50 = row.ema50() != null && row.price() > row.ema50();
                if (clearedPeakBuffer && aboveEma50) {
                    breakoutIndex = j;
                    break;
                }
            }
            if (breakoutIndex < 0) {
                peaks.add(new DetectedPeak(i, series.row(i).date(), peakPrice, "UNBROKEN", null));
                continue;
            }

            LocalDate peakDate = series.row(i).date();
            LocalDate breakoutDate = series.row(breakoutIndex).date();
            peaks.add(new DetectedPeak(i, peakDate, peakPrice, "BROKEN", breakoutDate));

            int weeksToBreak = breakoutIndex - i;
            boolean isLongTerm = weeksToBreak >= LtbConfig.LONG_TERM_MIN_WEEKS;
            double entryPrice = series.row(breakoutIndex).price();

            int exitIndex = -1;
            for (int j = breakoutIndex + 1; j < size; j++) {
                IndicatorRow row = series.row(j);
                if (row.ema50() != null && row.price() < row.ema50()) {
                    exitIndex = j;
                    break;
                }
            }
            String status = exitIndex >= 0 ? "CLOSED" : "OPEN";
            int latestIndex = size - 1;
            LocalDate exitDate = exitIndex >= 0 ? series.row(exitIndex).date() : asOfWeek;
            double exitPrice = exitIndex >= 0 ? series.row(exitIndex).price() : series.row(latestIndex).price();
            int holdWeeks = exitIndex >= 0 ? exitIndex - breakoutIndex : latestIndex - breakoutIndex;

            double ratio = exitPrice / entryPrice;
            double returnPct = (ratio - 1.0) * 100.0;

            Double fundamentalsScore = null;
            LocalDate fundamentalsQuarter = null;
            Double salesDurability = null;
            Double netProfitDurability = null;
            Optional<QuarterlyDurabilityRow> joined = durabilityService.findLatestOnOrBefore(quarterly, breakoutDate);
            if (joined.isPresent()) {
                QuarterlyDurabilityRow row = joined.get();
                fundamentalsScore = row.fundamentalsScore();
                fundamentalsQuarter = row.date();
                salesDurability = row.salesDurability();
                netProfitDurability = row.netProfitDurability();
            }

            String eventId = entityIdPrefix + ":" + peakDate + ":" + breakoutDate;
            Double momentumScore = series.row(breakoutIndex).momentumScore();
            breakouts.add(new AnalyzedBreakout(
                    eventId,
                    i,
                    peakDate,
                    peakPrice,
                    breakoutIndex,
                    breakoutDate,
                    entryPrice,
                    weeksToBreak,
                    isLongTerm,
                    isAth,
                    status,
                    exitDate,
                    exitPrice,
                    holdWeeks,
                    returnPct,
                    momentumScore,
                    fundamentalsScore,
                    fundamentalsQuarter,
                    salesDurability,
                    netProfitDurability));
        }

        Map<BreakoutKey, AnalyzedBreakout> uniqueBreakouts = new LinkedHashMap<>();
        for (AnalyzedBreakout breakout : breakouts) {
            BreakoutKey key = new BreakoutKey(breakout.breakoutDate(), breakout.entryPrice());
            uniqueBreakouts.merge(key, breakout, PeakBreakoutAnalyzer::preferOldestPeak);
        }
        return new AnalysisResult(peaks, new ArrayList<>(uniqueBreakouts.values()));
    }

    private static AnalyzedBreakout preferOldestPeak(
            AnalyzedBreakout existing, AnalyzedBreakout candidate) {
        int byWeeks = Integer.compare(candidate.weeksToBreak(), existing.weeksToBreak());
        if (byWeeks != 0) {
            return byWeeks > 0 ? candidate : existing;
        }
        int byPeakDate = candidate.peakDate().compareTo(existing.peakDate());
        if (byPeakDate != 0) {
            return byPeakDate < 0 ? candidate : existing;
        }
        return candidate.eventId().compareTo(existing.eventId()) < 0 ? candidate : existing;
    }

    private record BreakoutKey(LocalDate breakoutDate, double entryPrice) {
    }
}
