package com.chirag.longtermbreakout.service;

import com.chirag.longtermbreakout.model.IndicatorRow;
import com.chirag.longtermbreakout.model.IndicatorSeries;
import com.chirag.longtermbreakout.model.QuarterlyDurabilityRow;
import com.chirag.screener.common.model.QuarterlyResult;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PeakBreakoutAnalyzerTest {

    private final PeakBreakoutAnalyzer analyzer = new PeakBreakoutAnalyzer();

    @Test
    void detectsOnlyStrictEligiblePeaksAndExcludesBoundariesAndEqualNeighbors() {
        List<Double> closes = new ArrayList<>(List.of(
                100.0, 100.0, 100.0, 100.0, 100.0,
                120.0, 110.0, 105.0, 104.0, 103.0,
                102.0, 101.0, 100.0, 99.0, 98.0, 97.0));
        IndicatorSeries series = series(closes, Map.of(), Map.of());
        LocalDate asOfWeek = series.row(15).date();

        PeakBreakoutAnalyzer.AnalysisResult result = analyzer.analyze(series, asOfWeek, "stock:1", List.of());

        assertEquals(1, result.peaks().size());
        assertEquals(5, result.peaks().get(0).index());
        assertEquals("UNBROKEN", result.peaks().get(0).status());
        assertTrue(result.breakouts().isEmpty());

        // Equal right neighbor at distance 5 disqualifies the candidate.
        int equalNeighborLength = 16;
        List<Double> equalNeighbor = new ArrayList<>(List.of(
                100.0, 100.0, 100.0, 100.0, 100.0,
                120.0, 110.0, 105.0, 104.0, 103.0,
                120.0, 101.0, 100.0, 99.0, 98.0, 97.0));
        IndicatorSeries equalSeries = series(equalNeighbor, Map.of(), Map.of());
        assertTrue(analyzer.analyze(
                equalSeries, equalSeries.row(equalNeighborLength - 1).date(), "stock:1", List.of()).peaks().isEmpty());

        // A maximum inside the first five observations or last five observations is excluded.
        List<Double> boundary = List.of(
                100.0, 101.0, 102.0, 103.0, 120.0,
                100.0, 99.0, 98.0, 97.0, 96.0,
                95.0, 94.0, 93.0, 92.0, 91.0, 90.0);
        IndicatorSeries boundarySeries = series(boundary, Map.of(), Map.of());
        assertTrue(analyzer.analyze(
                boundarySeries, boundarySeries.row(15).date(), "stock:1", List.of()).peaks().isEmpty());
    }

    @Test
    void detectsMultiplePeaksAndConsumesPeakAtFirstBreakOnly() {
        List<Double> closes = new ArrayList<>();
        for (int i = 0; i < 30; i++) {
            if (i <= 5) {
                closes.add(100.0);
            } else if (i == 6) {
                closes.add(120.0);
            } else if (i <= 17) {
                closes.add(100.0);
            } else if (i == 18) {
                closes.add(130.0);
            } else if (i <= 23) {
                closes.add(125.0); // >120 (later closes above peak 1) but <130 (peak 2 stays unbroken)
            } else {
                closes.add(100.0);
            }
        }
        IndicatorSeries series = series(closes, Map.of(), Map.of());

        PeakBreakoutAnalyzer.AnalysisResult result = analyzer.analyze(
                series, series.row(29).date(), "stock:2726", List.of());

        assertEquals(2, result.peaks().size());
        assertEquals(6, result.peaks().get(0).index());
        assertEquals("BROKEN", result.peaks().get(0).status());
        assertEquals(series.row(18).date(), result.peaks().get(0).breakoutDate());
        assertEquals(18, result.peaks().get(1).index());
        assertEquals("UNBROKEN", result.peaks().get(1).status());
        assertNull(result.peaks().get(1).breakoutDate());

        assertEquals(1, result.breakouts().size());
        PeakBreakoutAnalyzer.AnalyzedBreakout event = result.breakouts().get(0);
        assertEquals(6, event.peakIndex());
        assertEquals(18, event.breakoutIndex());
        assertEquals(12, event.weeksToBreak());
        assertEquals(120.0, event.peakPrice(), 1e-9);
        assertEquals(130.0, event.entryPrice(), 1e-9);
        assertFalse(event.isLongTerm());
        assertEquals("stock:2726:" + series.row(6).date() + ":" + series.row(18).date(), event.eventId());
    }

    @Test
    void trailsFirstSupertrendExitFromGapDownAndHandlesOpenTrade() {
        List<Double> closes = breakoutAt65Closes();
        Map<Integer, Double> exitSupertrends = Map.of(66, 90.0, 67, 150.0);
        IndicatorSeries closedSeries = series(closes, exitSupertrends, Map.of(65, 78.5));
        LocalDate asOfWeek = closedSeries.row(69).date();

        PeakBreakoutAnalyzer.AnalysisResult closedResult = analyzer.analyze(
                closedSeries, asOfWeek, "stock:2726", List.of());

        assertEquals(1, closedResult.breakouts().size());
        PeakBreakoutAnalyzer.AnalyzedBreakout closed = closedResult.breakouts().get(0);
        assertEquals(55, closed.weeksToBreak());
        assertTrue(closed.isLongTerm());
        assertEquals("CLOSED", closed.status());
        assertEquals(closedSeries.row(67).date(), closed.exitDate());
        assertEquals(113.0, closed.exitPrice(), 1e-9);
        assertEquals(2, closed.holdWeeks());
        assertEquals((113.0 / 110.0 - 1.0) * 100.0, closed.returnPct(), 1e-9);
        double years = 14.0 / 365.25;
        assertEquals((Math.pow(113.0 / 110.0, 1.0 / years) - 1.0) * 100.0, closed.cagrPct(), 1e-9);
        assertNull(closed.fundamentalsScore());
        assertEquals(78.5, closed.momentumScore(), 1e-9);

        IndicatorSeries openSeries = series(closes, Map.of(66, 90.0, 67, 80.0), Map.of());
        PeakBreakoutAnalyzer.AnalyzedBreakout open = analyzer.analyze(
                openSeries, openSeries.row(69).date(), "stock:2726", List.of()).breakouts().get(0);
        assertEquals("OPEN", open.status());
        assertEquals(openSeries.row(69).date(), open.exitDate());
        assertEquals(120.0, open.exitPrice(), 1e-9);
        assertEquals(4, open.holdWeeks());
        assertEquals((120.0 / 110.0 - 1.0) * 100.0, open.returnPct(), 1e-9);
        double openYears = 28.0 / 365.25;
        assertEquals((Math.pow(120.0 / 110.0, 1.0 / openYears) - 1.0) * 100.0, open.cagrPct(), 1e-9);
    }

    @Test
    void nonLongTermBreakoutHasNullReturnsAndExitFields() {
        List<Double> closes = new ArrayList<>(List.of(
                90.0, 90.0, 90.0, 90.0, 90.0,
                100.0, 90.0, 90.0, 90.0, 90.0,
                90.0, 90.0, 90.0, 90.0, 90.0,
                110.0, 105.0, 100.0, 100.0, 100.0));
        IndicatorSeries series = series(closes, Map.of(16, 200.0), Map.of());

        PeakBreakoutAnalyzer.AnalyzedBreakout event = analyzer.analyze(
                series, series.row(19).date(), "stock:1", List.of()).breakouts().get(0);

        assertEquals(10, event.weeksToBreak());
        assertFalse(event.isLongTerm());
        assertEquals("CLOSED", event.status());
        assertNull(event.exitDate());
        assertNull(event.exitPrice());
        assertNull(event.holdWeeks());
        assertNull(event.returnPct());
        assertNull(event.cagrPct());
    }

    @Test
    void zeroDayOpenLongTermTradeHasZeroReturnAndNullCagr() {
        List<Double> closes = new ArrayList<>();
        for (int i = 0; i < 70; i++) {
            if (i < 5) {
                closes.add(90.0);
            } else if (i < 10) {
                closes.add(95.0);
            } else if (i == 10) {
                closes.add(100.0);
            } else if (i < 15) {
                closes.add(95.0);
            } else if (i < 69) {
                closes.add(98.0);
            } else {
                closes.add(110.0);
            }
        }
        IndicatorSeries series = series(closes, Map.of(), Map.of());

        PeakBreakoutAnalyzer.AnalyzedBreakout event = analyzer.analyze(
                series, series.row(69).date(), "stock:1", List.of()).breakouts().get(0);

        assertEquals(59, event.weeksToBreak());
        assertTrue(event.isLongTerm());
        assertEquals("OPEN", event.status());
        assertEquals(series.row(69).date(), event.exitDate());
        assertEquals(110.0, event.exitPrice(), 1e-9);
        assertEquals(0, event.holdWeeks());
        assertEquals(0.0, event.returnPct(), 1e-9);
        assertNull(event.cagrPct());
    }

    @Test
    void closedNegativeReturnComputesNegativeReturnAndCagr() {
        List<Double> closes = new ArrayList<>();
        for (int i = 0; i < 70; i++) {
            if (i < 5) {
                closes.add(90.0);
            } else if (i < 10) {
                closes.add(95.0);
            } else if (i == 10) {
                closes.add(100.0);
            } else if (i < 15) {
                closes.add(95.0);
            } else if (i < 65) {
                closes.add(98.0);
            } else if (i == 65) {
                closes.add(110.0);
            } else if (i == 66) {
                closes.add(100.0);
            } else {
                closes.add(100.0);
            }
        }
        IndicatorSeries series = series(closes, Map.of(66, 105.0), Map.of());

        PeakBreakoutAnalyzer.AnalyzedBreakout event = analyzer.analyze(
                series, series.row(69).date(), "stock:1", List.of()).breakouts().get(0);

        assertEquals("CLOSED", event.status());
        assertEquals(100.0, event.exitPrice(), 1e-9);
        assertEquals(1, event.holdWeeks());
        assertEquals((100.0 / 110.0 - 1.0) * 100.0, event.returnPct(), 1e-9);
        assertTrue(event.returnPct() < 0);
        assertTrue(event.cagrPct() < 0);
        double years = 7.0 / 365.25;
        assertEquals((Math.pow(100.0 / 110.0, 1.0 / years) - 1.0) * 100.0, event.cagrPct(), 1e-9);
    }

    @Test
    void joinsLatestQuarterOnOrBeforeBreakoutWithoutLookahead() {
        List<QuarterlyResult> results = List.of(
                QuarterlyResult.fromMetrics(LocalDate.of(2024, 3, 31), 100.0, 20.0, 15.0, 10.0),
                QuarterlyResult.fromMetrics(LocalDate.of(2024, 6, 30), 110.0, 20.0, 15.0, 10.0),
                QuarterlyResult.fromMetrics(LocalDate.of(2024, 9, 30), 120.0, 20.0, 15.0, 10.0),
                QuarterlyResult.fromMetrics(LocalDate.of(2024, 12, 31), 130.0, 20.0, 15.0, 10.0),
                QuarterlyResult.fromMetrics(LocalDate.of(2025, 3, 31), 150.0, 20.0, 15.0, 10.0),
                QuarterlyResult.fromMetrics(LocalDate.of(2025, 6, 30), 250.0, 20.0, 15.0, 10.0));
        List<QuarterlyDurabilityRow> quarterlyRows = new DurabilityService().compute(results);
        List<Double> closes = breakoutAt65Closes();
        IndicatorSeries series = series(closes, Map.of(), Map.of());
        LocalDate breakoutDate = series.row(65).date();
        assertTrue(breakoutDate.isBefore(LocalDate.of(2025, 6, 30)));
        assertFalse(breakoutDate.isBefore(LocalDate.of(2025, 3, 31)));

        PeakBreakoutAnalyzer.AnalyzedBreakout event = analyzer.analyze(
                series, series.row(69).date(), "stock:1", quarterlyRows).breakouts().get(0);

        assertEquals(LocalDate.of(2025, 3, 31), event.fundamentalsQuarter());
        assertEquals(100.0, event.fundamentalsScore(), 1e-9);
        assertEquals(100.0, event.salesDurability(), 1e-9);
        assertEquals(100.0, event.netProfitDurability(), 1e-9);
        assertNotNull(event.fundamentalsQuarter());
    }

    private static List<Double> breakoutAt65Closes() {
        List<Double> closes = new ArrayList<>();
        for (int i = 0; i < 70; i++) {
            if (i < 5) {
                closes.add(90.0);
            } else if (i < 10) {
                closes.add(95.0);
            } else if (i == 10) {
                closes.add(100.0);
            } else if (i < 15) {
                closes.add(95.0);
            } else if (i < 65) {
                closes.add(98.0);
            } else if (i == 65) {
                closes.add(110.0);
            } else if (i == 66) {
                closes.add(112.0);
            } else if (i == 67) {
                closes.add(113.0);
            } else if (i == 68) {
                closes.add(116.0);
            } else {
                closes.add(120.0);
            }
        }
        return closes;
    }

    private static IndicatorSeries series(
            List<Double> closes, Map<Integer, Double> supertrends, Map<Integer, Double> momentumScores) {
        LocalDate start = LocalDate.of(2024, 1, 5);
        List<IndicatorRow> rows = new ArrayList<>(closes.size());
        for (int i = 0; i < closes.size(); i++) {
            Double supertrend = supertrends.get(i);
            rows.add(new IndicatorRow(
                    start.plusWeeks(i),
                    closes.get(i),
                    null,
                    null,
                    null,
                    supertrend,
                    supertrend == null ? 0 : 1,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    null,
                    momentumScores.get(i)));
        }
        return new IndicatorSeries(rows);
    }
}
