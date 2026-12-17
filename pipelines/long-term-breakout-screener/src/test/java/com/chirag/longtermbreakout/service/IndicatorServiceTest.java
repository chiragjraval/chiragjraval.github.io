package com.chirag.longtermbreakout.service;

import com.chirag.longtermbreakout.model.IndicatorRow;
import com.chirag.longtermbreakout.model.IndicatorSeries;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class IndicatorServiceTest {

    private final IndicatorService service = new IndicatorService();

    @Test
    void computesEmaSupertrendWindowsAndMomentumHelpers() {
        int size = 60;
        List<LocalDate> dates = dates(size);
        List<Double> closes = new ArrayList<>();
        for (int i = 0; i < size; i++) {
            closes.add(100.0 + i);
        }
        List<Double> benchmarkCloses = new ArrayList<>();
        for (int i = 0; i < size; i++) {
            benchmarkCloses.add(1000.0 + i * 2.0);
        }
        List<Double> volumes = new ArrayList<>();
        for (int i = 0; i < size; i++) {
            volumes.add(i == 0 ? null : (i == 1 ? 0.0 : 1000.0 + i));
        }

        IndicatorSeries series = service.computeSeries(
                dates, closes, volumes, dates, benchmarkCloses, false);

        assertEquals(size, series.size());
        IndicatorRow first = series.row(0);
        assertNull(first.ema50());
        assertNull(first.volumeEma50());
        assertNull(first.supertrend());
        assertEquals(0, first.trend());
        assertNull(first.roc13w());
        assertNull(first.roc26w());
        assertNull(first.roc52w());

        IndicatorRow beforeEmaSeed = series.row(48);
        assertNull(beforeEmaSeed.ema50());
        assertNull(beforeEmaSeed.volumeEma50());
        assertNotNull(series.row(49).ema50());
        assertNotNull(series.row(49).volumeEma50());
        assertEquals(100.0 + 24.5, series.row(49).ema50(), 1e-9);

        // EMA50 seed uses numeric volumes (null -> 0, zero stays zero).
        double expectedVolumeSeed = 0.0;
        for (int i = 0; i < 50; i++) {
            expectedVolumeSeed += (i == 0 ? 0.0 : (i == 1 ? 0.0 : 1000.0 + i));
        }
        expectedVolumeSeed /= 50.0;
        assertEquals(expectedVolumeSeed, series.row(49).volumeEma50(), 1e-9);

        IndicatorRow supertrendWarmup = series.row(9);
        assertNull(supertrendWarmup.supertrend());
        assertEquals(0, supertrendWarmup.trend());
        assertNotNull(series.row(10).supertrend());
        assertTrue(series.row(10).trend() == 1 || series.row(10).trend() == -1);

        assertNotNull(series.row(13).roc13w());
        assertNull(series.row(25).roc26w());
        assertNotNull(series.row(26).roc26w());
        assertNull(series.row(51).roc52w());
        assertNotNull(series.row(52).roc52w());
        assertNull(series.row(25).momentumScore());

        // Own-history absolute score first becomes available one week after the
        // first valid ROC26 observation.
        assertNull(series.row(26).absoluteMomentumScore());
        assertNotNull(series.row(27).absoluteMomentumScore());
    }

    @Test
    void dualMomentumUsesAbsolutePercentileAndRelativeReturnVsBenchmark() {
        int size = 30;
        List<LocalDate> dates = dates(size);
        List<Double> closes = new ArrayList<>();
        for (int i = 0; i < size; i++) {
            closes.add(100.0);
        }
        closes.set(26, 110.0);
        closes.set(27, 120.0);
        closes.set(28, 110.0);
        closes.set(29, 130.0);

        List<Double> benchmarkCloses = new ArrayList<>();
        for (int i = 0; i < size; i++) {
            benchmarkCloses.add(100.0);
        }
        benchmarkCloses.set(26, 100.0);
        benchmarkCloses.set(27, 80.0);
        benchmarkCloses.set(28, 120.0);
        benchmarkCloses.set(29, 120.0);

        IndicatorSeries series = service.computeSeries(
                dates, closes, null, dates, benchmarkCloses, false);

        IndicatorRow row26 = series.row(26);
        assertEquals(0.10, row26.roc26w(), 1e-9);
        assertEquals(0.0, row26.benchRoc26w(), 1e-9);
        assertEquals(0.10, row26.relativeReturn26w(), 1e-9);
        assertNull(row26.absoluteMomentumScore());
        assertNull(row26.relativeMomentumScore());
        assertNull(row26.momentumScore());

        IndicatorRow row27 = series.row(27);
        assertEquals(0.20, row27.roc26w(), 1e-9);
        assertEquals(-0.20, row27.benchRoc26w(), 1e-9);
        assertEquals(0.50, row27.relativeReturn26w(), 1e-9);
        assertEquals(100.0, row27.absoluteMomentumScore(), 1e-9);
        assertEquals(100.0, row27.relativeMomentumScore(), 1e-9);
        assertEquals(100.0, row27.momentumScore(), 1e-9);

        IndicatorRow row28 = series.row(28);
        assertEquals(0.10, row28.roc26w(), 1e-9);
        assertEquals(0.20, row28.benchRoc26w(), 1e-9);
        assertEquals(-1.0 / 12.0, row28.relativeReturn26w(), 1e-9);
        assertEquals(0.0, row28.absoluteMomentumScore(), 1e-9); // equal prior is not strictly lower
        assertEquals(0.0, row28.relativeMomentumScore(), 1e-9);
        assertEquals(0.0, row28.momentumScore(), 1e-9);

        IndicatorRow row29 = series.row(29);
        assertEquals(0.30, row29.roc26w(), 1e-9);
        assertEquals(0.20, row29.benchRoc26w(), 1e-9);
        assertEquals(1.0 / 12.0, row29.relativeReturn26w(), 1e-9);
        assertEquals(100.0, row29.absoluteMomentumScore(), 1e-9);
        assertEquals(100.0 / 3.0, row29.relativeMomentumScore(), 1e-9);
        assertEquals((100.0 + 100.0 / 3.0) / 2.0, row29.momentumScore(), 1e-9);
    }

    @Test
    void benchmarkSpecialCaseUsesZeroRelativeReturnAndNeutralRelativeScore() {
        int size = 30;
        List<LocalDate> dates = dates(size);
        List<Double> closes = new ArrayList<>();
        for (int i = 0; i < size; i++) {
            closes.add(100.0);
        }

        IndicatorSeries series = service.computeSeries(
                dates, closes, null, dates, closes, true);

        IndicatorRow row26 = series.row(26);
        assertEquals(0.0, row26.roc26w(), 1e-9);
        assertEquals(0.0, row26.benchRoc26w(), 1e-9);
        assertEquals(0.0, row26.relativeReturn26w(), 1e-9);
        assertNull(row26.absoluteMomentumScore());
        assertEquals(50.0, row26.relativeMomentumScore(), 1e-9);
        assertNull(row26.momentumScore());

        IndicatorRow row27 = series.row(27);
        assertEquals(0.0, row27.relativeReturn26w(), 1e-9);
        assertEquals(50.0, row27.relativeMomentumScore(), 1e-9);
        assertEquals(0.0, row27.absoluteMomentumScore(), 1e-9);
        assertEquals(25.0, row27.momentumScore(), 1e-9);
    }

    @Test
    void alignsBenchmarkObservationOnOrBeforeInstrumentDate() {
        List<LocalDate> dates = dates(30);
        List<Double> closes = new ArrayList<>();
        for (int i = 0; i < 30; i++) {
            closes.add(100.0);
        }
        // Benchmark has no point for the final week; the latest instrument week
        // should align to the nearest prior benchmark observation.
        List<LocalDate> benchmarkDates = new ArrayList<>(dates.subList(0, 29));
        List<Double> benchmarkCloses = new ArrayList<>();
        for (int i = 0; i < 29; i++) {
            benchmarkCloses.add(100.0 + i * 2.0);
        }

        IndicatorSeries series = service.computeSeries(
                dates, closes, null, benchmarkDates, benchmarkCloses, false);

        assertNotNull(series.row(28).benchRoc26w());
        assertEquals(series.row(28).benchRoc26w(), series.row(29).benchRoc26w(), 1e-12);
    }

    private static List<LocalDate> dates(int count) {
        List<LocalDate> dates = new ArrayList<>(count);
        LocalDate start = LocalDate.of(2025, 1, 3);
        for (int i = 0; i < count; i++) {
            dates.add(start.plusWeeks(i));
        }
        return dates;
    }
}
