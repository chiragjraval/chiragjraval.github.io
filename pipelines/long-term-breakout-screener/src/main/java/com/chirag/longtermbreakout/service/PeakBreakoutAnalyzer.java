package com.chirag.longtermbreakout.service;

import com.chirag.longtermbreakout.config.LtbConfig;
import com.chirag.longtermbreakout.model.IndicatorRow;
import com.chirag.longtermbreakout.model.IndicatorSeries;
import com.chirag.longtermbreakout.model.QuarterlyDurabilityRow;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

/**
 * Detects strict local peaks, first-cross breakouts, trailing Supertrend exits,
 * and long-term return/CAGR figures.
 */
public final class PeakBreakoutAnalyzer {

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
            String status,
            LocalDate exitDate,
            Double exitPrice,
            Integer holdWeeks,
            Double returnPct,
            Double cagrPct,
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

            int breakoutIndex = -1;
            for (int j = i + 1; j < size; j++) {
                if (series.row(j).price() > peakPrice) {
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
                if (row.supertrend() != null && row.price() < row.supertrend()) {
                    exitIndex = j;
                    break;
                }
            }
            String status = exitIndex >= 0 ? "CLOSED" : "OPEN";
            int latestIndex = size - 1;
            LocalDate rawExitDate = exitIndex >= 0 ? series.row(exitIndex).date() : asOfWeek;
            double rawExitPrice = exitIndex >= 0 ? series.row(exitIndex).price() : series.row(latestIndex).price();
            int rawHoldWeeks = exitIndex >= 0 ? exitIndex - breakoutIndex : latestIndex - breakoutIndex;

            LocalDate exitDate = null;
            Double exitPrice = null;
            Integer holdWeeks = null;
            Double returnPct = null;
            Double cagrPct = null;
            if (isLongTerm) {
                exitDate = rawExitDate;
                exitPrice = rawExitPrice;
                holdWeeks = rawHoldWeeks;
                double ratio = rawExitPrice / entryPrice;
                returnPct = (ratio - 1.0) * 100.0;
                long days = ChronoUnit.DAYS.between(breakoutDate, exitDate);
                if (days > 0 && ratio > 0) {
                    double years = days / 365.25;
                    if (years > 0) {
                        cagrPct = (Math.pow(ratio, 1.0 / years) - 1.0) * 100.0;
                    }
                }
            }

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
                    status,
                    exitDate,
                    exitPrice,
                    holdWeeks,
                    returnPct,
                    cagrPct,
                    momentumScore,
                    fundamentalsScore,
                    fundamentalsQuarter,
                    salesDurability,
                    netProfitDurability));
        }
        return new AnalysisResult(peaks, breakouts);
    }
}
