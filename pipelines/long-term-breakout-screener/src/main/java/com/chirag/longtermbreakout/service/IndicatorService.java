package com.chirag.longtermbreakout.service;

import com.chirag.longtermbreakout.config.LtbConfig;
import com.chirag.longtermbreakout.model.IndicatorRow;
import com.chirag.longtermbreakout.model.IndicatorSeries;
import com.chirag.screener.common.analytics.EmaCalculator;
import com.chirag.screener.common.analytics.PercentileCalculator;
import com.chirag.screener.common.analytics.SupertrendCalculator;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

/**
 * Computes price/volume EMA(50), close-only Supertrend, and dual momentum
 * indicators for a stock or index weekly series.
 */
public final class IndicatorService {

    public IndicatorSeries computeSeries(
            List<LocalDate> dates,
            List<Double> closes,
            List<Double> volumes,
            List<LocalDate> benchmarkDates,
            List<Double> benchmarkCloses,
            boolean isBenchmark) {
        Objects.requireNonNull(dates, "dates");
        Objects.requireNonNull(closes, "closes");
        Objects.requireNonNull(benchmarkDates, "benchmarkDates");
        Objects.requireNonNull(benchmarkCloses, "benchmarkCloses");
        if (dates.isEmpty()) {
            throw new IllegalArgumentException("dates must not be empty");
        }
        if (closes.size() != dates.size()) {
            throw new IllegalArgumentException("closes size must match dates size");
        }
        if (volumes != null && volumes.size() != dates.size()) {
            throw new IllegalArgumentException("volumes size must match dates size");
        }
        if (benchmarkDates.isEmpty() || benchmarkCloses.size() != benchmarkDates.size()) {
            throw new IllegalArgumentException("benchmark series must be non-empty and aligned");
        }
        requireAscending(dates, "dates");
        requireAscending(benchmarkDates, "benchmarkDates");

        List<Double> ema50 = EmaCalculator.calculate(closes, LtbConfig.EMA_PERIOD);
        List<Double> volumeEma50 = null;
        if (volumes != null) {
            List<Double> numericVolumes = new ArrayList<>(volumes.size());
            for (Double volume : volumes) {
                numericVolumes.add(volume == null || !Double.isFinite(volume) ? 0.0 : volume);
            }
            volumeEma50 = EmaCalculator.calculate(numericVolumes, LtbConfig.EMA_PERIOD);
        }

        SupertrendCalculator.SupertrendResult supertrend = SupertrendCalculator.calculate(
                closes, LtbConfig.SUPERTREND_ATR_PERIOD, LtbConfig.SUPERTREND_MULTIPLIER);
        List<Double> benchRoc26 = calculateRocSeries(benchmarkCloses, LtbConfig.RELATIVE_MOMENTUM_WINDOW);

        List<IndicatorRow> rows = new ArrayList<>(dates.size());
        List<Double> priorRoc26 = new ArrayList<>();
        List<Double> priorRelativeReturns = new ArrayList<>();
        int benchmarkIndex = -1;

        for (int i = 0; i < dates.size(); i++) {
            LocalDate date = dates.get(i);
            double close = closes.get(i);
            while (benchmarkIndex + 1 < benchmarkDates.size()
                    && !benchmarkDates.get(benchmarkIndex + 1).isAfter(date)) {
                benchmarkIndex++;
            }

            Double roc13 = roc(closes, i, 13);
            Double roc26 = roc(closes, i, 26);
            Double roc52 = roc(closes, i, 52);
            Double benchRoc = benchmarkIndex >= 0 ? benchRoc26.get(benchmarkIndex) : null;

            Double absoluteScore = null;
            if (roc26 != null) {
                absoluteScore = PercentileCalculator.percentStrictlyLower(roc26, priorRoc26);
                priorRoc26.add(roc26);
            }

            Double relativeReturn = null;
            Double relativeScore = null;
            if (isBenchmark) {
                if (roc26 != null && benchRoc != null) {
                    relativeReturn = 0.0;
                    relativeScore = 50.0;
                }
            } else if (roc26 != null && benchRoc != null) {
                double denominator = 1.0 + benchRoc;
                if (denominator > 0) {
                    double value = (1.0 + roc26) / denominator - 1.0;
                    relativeReturn = value;
                    relativeScore = PercentileCalculator.percentStrictlyLower(value, priorRelativeReturns);
                    priorRelativeReturns.add(value);
                }
            }

            Double momentumScore = null;
            if (absoluteScore != null && relativeScore != null) {
                momentumScore = (absoluteScore + relativeScore) / 2.0;
            }

            Double volume = volumes == null ? null : volumes.get(i);
            Double volumeEma = volumeEma50 == null ? null : volumeEma50.get(i);
            rows.add(new IndicatorRow(
                    date,
                    close,
                    ema50.get(i),
                    volume,
                    volumeEma,
                    supertrend.supertrend().get(i),
                    supertrend.trend().get(i),
                    roc13,
                    roc26,
                    roc52,
                    benchRoc,
                    relativeReturn,
                    absoluteScore,
                    relativeScore,
                    momentumScore));
        }
        return new IndicatorSeries(rows);
    }

    private static List<Double> calculateRocSeries(List<Double> closes, int window) {
        List<Double> result = new ArrayList<>(closes.size());
        for (int i = 0; i < closes.size(); i++) {
            result.add(roc(closes, i, window));
        }
        return result;
    }

    private static Double roc(List<Double> closes, int index, int window) {
        int prior = index - window;
        if (prior < 0) {
            return null;
        }
        Double current = closes.get(index);
        Double previous = closes.get(prior);
        if (current == null || previous == null || current <= 0 || previous <= 0) {
            return null;
        }
        return current / previous - 1.0;
    }

    private static void requireAscending(List<LocalDate> dates, String name) {
        for (int i = 0; i < dates.size(); i++) {
            if (dates.get(i) == null) {
                throw new IllegalArgumentException(name + " must not contain null dates");
            }
            if (i > 0 && !dates.get(i).isAfter(dates.get(i - 1))) {
                throw new IllegalArgumentException(name + " must be strictly ascending");
            }
        }
    }
}
