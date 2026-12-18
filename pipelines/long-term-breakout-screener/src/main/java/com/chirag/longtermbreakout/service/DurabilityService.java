package com.chirag.longtermbreakout.service;

import com.chirag.longtermbreakout.model.QuarterlyDurabilityRow;
import com.chirag.screener.common.model.QuarterlyResult;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

/**
 * Computes rolling four-quarter TTM values, consecutive quarter-over-quarter
 * durability percentages, and the composite fundamentals score on the
 * quarterly series.
 */
public final class DurabilityService {

    private static final int TTM_QUARTERS = 4;

    public List<QuarterlyDurabilityRow> compute(List<QuarterlyResult> quarterlyResults) {
        Objects.requireNonNull(quarterlyResults, "quarterlyResults");
        List<QuarterlyResult> rows = new ArrayList<>(quarterlyResults);
        rows.sort(Comparator.comparing(QuarterlyResult::date));

        int size = rows.size();
        Double[] sales = new Double[size];
        Double[] gpm = new Double[size];
        Double[] opm = new Double[size];
        Double[] npm = new Double[size];
        Double[] grossProfit = new Double[size];
        Double[] operatingProfit = new Double[size];
        Double[] netProfit = new Double[size];

        for (int i = 0; i < size; i++) {
            QuarterlyResult row = rows.get(i);
            sales[i] = row.sales();
            gpm[i] = row.gpm();
            opm[i] = row.opm();
            npm[i] = row.npm();
            grossProfit[i] = absolute(row.sales(), row.gpm());
            operatingProfit[i] = absolute(row.sales(), row.opm());
            netProfit[i] = absolute(row.sales(), row.npm());
        }

        Double[] salesTtm = ttm(sales);
        Double[] grossProfitTtm = ttm(grossProfit);
        Double[] operatingProfitTtm = ttm(operatingProfit);
        Double[] netProfitTtm = ttm(netProfit);

        Double[][] ttmSeries = new Double[][]{salesTtm, grossProfitTtm, operatingProfitTtm, netProfitTtm};
        Double[][] durabilitySeries = new Double[4][size];
        int[][] priorCounts = new int[4][size];

        for (int p = 0; p < ttmSeries.length; p++) {
            Double[] series = ttmSeries[p];
            int validPairCount = 0;
            int increasingPairCount = 0;
            int priorNonNullCount = 0;
            for (int i = 0; i < size; i++) {
                Double current = series[i];
                if (i > 0 && series[i - 1] != null && current != null) {
                    validPairCount++;
                    if (current > series[i - 1]) {
                        increasingPairCount++;
                    }
                }
                if (current != null) {
                    priorCounts[p][i] = priorNonNullCount;
                    priorNonNullCount++;
                    if (validPairCount > 0) {
                        durabilitySeries[p][i] = 100.0 * increasingPairCount / validPairCount;
                    }
                }
            }
        }

        List<QuarterlyDurabilityRow> result = new ArrayList<>(size);
        for (int i = 0; i < size; i++) {
            Double salesDurability = durabilitySeries[0][i];
            Double grossProfitDurability = durabilitySeries[1][i];
            Double operatingProfitDurability = durabilitySeries[2][i];
            Double netProfitDurability = durabilitySeries[3][i];
            Double fundamentalsScore = null;
            if (salesDurability != null && netProfitDurability != null) {
                fundamentalsScore = (salesDurability + netProfitDurability) / 2.0;
            }
            int priorQuarterCount = 0;
            if (salesTtm[i] != null) {
                priorQuarterCount = priorCounts[0][i];
            } else if (grossProfitTtm[i] != null) {
                priorQuarterCount = priorCounts[1][i];
            } else if (operatingProfitTtm[i] != null) {
                priorQuarterCount = priorCounts[2][i];
            } else if (netProfitTtm[i] != null) {
                priorQuarterCount = priorCounts[3][i];
            }
            result.add(new QuarterlyDurabilityRow(
                    rows.get(i).date(),
                    sales[i],
                    gpm[i],
                    opm[i],
                    npm[i],
                    grossProfit[i],
                    operatingProfit[i],
                    netProfit[i],
                    salesTtm[i],
                    grossProfitTtm[i],
                    operatingProfitTtm[i],
                    netProfitTtm[i],
                    salesDurability,
                    grossProfitDurability,
                    operatingProfitDurability,
                    netProfitDurability,
                    fundamentalsScore,
                    priorQuarterCount));
        }
        return List.copyOf(result);
    }

    /**
     * Returns the latest quarterly row whose date is on or before the supplied
     * breakout date, preventing look-ahead.
     */
    public Optional<QuarterlyDurabilityRow> findLatestOnOrBefore(
            List<QuarterlyDurabilityRow> rows, LocalDate date) {
        Objects.requireNonNull(rows, "rows");
        Objects.requireNonNull(date, "date");
        for (int i = rows.size() - 1; i >= 0; i--) {
            QuarterlyDurabilityRow row = rows.get(i);
            if (!row.date().isAfter(date)) {
                return Optional.of(row);
            }
        }
        return Optional.empty();
    }

    private static Double absolute(Double sales, Double marginPercent) {
        if (sales == null || marginPercent == null) {
            return null;
        }
        return sales * marginPercent / 100.0;
    }

    private static Double[] ttm(Double[] values) {
        int size = values.length;
        Double[] result = new Double[size];
        for (int i = TTM_QUARTERS - 1; i < size; i++) {
            double sum = 0.0;
            boolean valid = true;
            for (int j = i - TTM_QUARTERS + 1; j <= i; j++) {
                Double value = values[j];
                if (value == null) {
                    valid = false;
                    break;
                }
                sum += value;
            }
            if (valid) {
                result[i] = sum;
            }
        }
        return result;
    }
}
