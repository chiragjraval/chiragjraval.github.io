package com.chirag.longtermbreakout.service;

import com.chirag.longtermbreakout.model.QuarterlyDurabilityRow;
import com.chirag.screener.common.model.QuarterlyResult;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class DurabilityServiceTest {

    private final DurabilityService service = new DurabilityService();

    @Test
    void computesTtmRollingSumsDurabilityAndCompositeScore() {
        List<QuarterlyResult> quarters = List.of(
                quarter(2024, 3, 31, 100, 20, 15, 10),
                quarter(2024, 6, 30, 110, 21, 16, 11),
                quarter(2024, 9, 30, 120, 22, 17, 12),
                quarter(2024, 12, 31, 130, 23, 18, 13),
                quarter(2025, 3, 31, 150, 25, 20, 15));

        List<QuarterlyDurabilityRow> rows = service.compute(quarters);

        assertEquals(5, rows.size());
        for (int i = 0; i < 3; i++) {
            assertNull(rows.get(i).salesTtm());
            assertNull(rows.get(i).grossProfitTtm());
            assertNull(rows.get(i).netProfitTtm());
            assertNull(rows.get(i).salesDurability());
            assertNull(rows.get(i).fundamentalsScore());
            assertEquals(0, rows.get(i).priorQuarterCount());
        }

        QuarterlyDurabilityRow firstTtm = rows.get(3);
        assertEquals(460.0, firstTtm.salesTtm(), 1e-9);
        assertEquals(99.4, firstTtm.grossProfitTtm(), 1e-9);
        assertEquals(53.4, firstTtm.netProfitTtm(), 1e-9);
        assertNull(firstTtm.salesDurability());
        assertNull(firstTtm.netProfitDurability());
        assertNull(firstTtm.fundamentalsScore());
        assertEquals(0, firstTtm.priorQuarterCount());

        QuarterlyDurabilityRow secondTtm = rows.get(4);
        assertEquals(510.0, secondTtm.salesTtm(), 1e-9);
        assertEquals(116.9, secondTtm.grossProfitTtm(), 1e-9);
        assertEquals(65.9, secondTtm.netProfitTtm(), 1e-9);
        assertEquals(100.0, secondTtm.salesDurability(), 1e-9);
        assertEquals(100.0, secondTtm.netProfitDurability(), 1e-9);
        assertEquals(100.0, secondTtm.fundamentalsScore(), 1e-9);
        assertEquals(1, secondTtm.priorQuarterCount());
    }

    @Test
    void durabilityUsesStrictConsecutiveTtmIncreasesAndCombinesSalesAndNetProfit() {
        List<QuarterlyResult> quarters = List.of(
                quarter(2024, 3, 31, 100, 20, 15, 10),
                quarter(2024, 6, 30, 100, 20, 15, 10),
                quarter(2024, 9, 30, 100, 20, 15, 10),
                quarter(2024, 12, 31, 100, 20, 15, 10),
                quarter(2025, 3, 31, 100, 20, 15, 10),
                quarter(2025, 6, 30, 130, 20, 15, 10),
                quarter(2025, 9, 30, 170, 20, 15, 10));

        List<QuarterlyDurabilityRow> rows = service.compute(quarters);

        // TTM sales: 400, 400, 430, 500; TTM net profit is 10% of sales.
        assertEquals(400.0, rows.get(3).salesTtm(), 1e-9);
        assertEquals(400.0, rows.get(4).salesTtm(), 1e-9);
        assertEquals(430.0, rows.get(5).salesTtm(), 1e-9);
        assertEquals(500.0, rows.get(6).salesTtm(), 1e-9);

        assertEquals(0.0, rows.get(4).salesDurability(), 1e-9); // equal prior is not an increase
        assertEquals(0.0, rows.get(4).netProfitDurability(), 1e-9);
        assertEquals(0.0, rows.get(4).fundamentalsScore(), 1e-9);
        assertEquals(1, rows.get(4).priorQuarterCount());

        // One of two consecutive steps (400->400, 400->430) increased.
        assertEquals(50.0, rows.get(5).salesDurability(), 1e-9);
        assertEquals(50.0, rows.get(5).netProfitDurability(), 1e-9);
        assertEquals(50.0, rows.get(5).fundamentalsScore(), 1e-9);
        assertEquals(2, rows.get(5).priorQuarterCount());

        // Two of three consecutive steps (400->400, 400->430, 430->500) increased.
        assertEquals(200.0 / 3.0, rows.get(6).salesDurability(), 1e-9);
        assertEquals(200.0 / 3.0, rows.get(6).netProfitDurability(), 1e-9);
        assertEquals(200.0 / 3.0, rows.get(6).fundamentalsScore(), 1e-9);
        assertEquals(3, rows.get(6).priorQuarterCount());
    }

    @Test
    void currentHighAfterDipDoesNotScoreHundred() {
        List<QuarterlyResult> quarters = List.of(
                quarter(2024, 3, 31, 100, 20, 15, 10),
                quarter(2024, 6, 30, 100, 20, 15, 10),
                quarter(2024, 9, 30, 100, 20, 15, 10),
                quarter(2024, 12, 31, 100, 20, 15, 10),
                quarter(2025, 3, 31, 0, 20, 15, 10),
                quarter(2025, 6, 30, 0, 20, 15, 10),
                quarter(2025, 9, 30, 400, 20, 15, 10));

        List<QuarterlyDurabilityRow> rows = service.compute(quarters);

        // TTM sales: 400, 300, 200, 500. The last value exceeds all earlier values,
        // but only the final consecutive step increased.
        assertEquals(400.0, rows.get(3).salesTtm(), 1e-9);
        assertEquals(300.0, rows.get(4).salesTtm(), 1e-9);
        assertEquals(200.0, rows.get(5).salesTtm(), 1e-9);
        assertEquals(500.0, rows.get(6).salesTtm(), 1e-9);
        assertEquals(100.0 / 3.0, rows.get(6).salesDurability(), 1e-9);
        assertEquals(100.0 / 3.0, rows.get(6).netProfitDurability(), 1e-9);
        assertEquals(100.0 / 3.0, rows.get(6).fundamentalsScore(), 1e-9);
        assertTrue(rows.get(6).fundamentalsScore() < 100.0);
    }

    @Test
    void nullTtmGapBreaksConsecutivePair() {
        List<QuarterlyResult> quarters = List.of(
                quarter(2024, 3, 31, 100, 20, 15, 10),
                quarter(2024, 6, 30, 100, 20, 15, 10),
                quarter(2024, 9, 30, 100, 20, 15, 10),
                quarter(2024, 12, 31, 100, 20, 15, 10),
                new QuarterlyResult(LocalDate.of(2025, 3, 31), null, 20.0, 15.0, 10.0, null, null, null),
                quarter(2025, 6, 30, 100, 20, 15, 10),
                quarter(2025, 9, 30, 100, 20, 15, 10),
                quarter(2025, 12, 31, 100, 20, 15, 10),
                quarter(2026, 3, 31, 100, 20, 15, 10),
                quarter(2026, 6, 30, 120, 20, 15, 10));

        List<QuarterlyDurabilityRow> rows = service.compute(quarters);

        assertEquals(400.0, rows.get(3).salesTtm(), 1e-9);
        assertNull(rows.get(4).salesTtm());
        assertNull(rows.get(7).salesTtm()); // window still includes the null quarter
        assertEquals(400.0, rows.get(8).salesTtm(), 1e-9);
        // No valid adjacent pair exists before the resumed TTM row.
        assertNull(rows.get(8).salesDurability());
        assertEquals(1, rows.get(8).priorQuarterCount());
        // The next valid adjacent pair (400 -> 420) is an increase.
        assertEquals(420.0, rows.get(9).salesTtm(), 1e-9);
        assertEquals(100.0, rows.get(9).salesDurability(), 1e-9);
        assertEquals(2, rows.get(9).priorQuarterCount());
    }

    @Test
    void compositeRequiresBothSalesAndNetProfitDurability() {
        List<QuarterlyResult> quarters = List.of(
                new QuarterlyResult(LocalDate.of(2024, 3, 31), 100.0, 20.0, 15.0, null, null, null, null),
                new QuarterlyResult(LocalDate.of(2024, 6, 30), 110.0, 20.0, 15.0, null, null, null, null),
                new QuarterlyResult(LocalDate.of(2024, 9, 30), 120.0, 20.0, 15.0, null, null, null, null),
                new QuarterlyResult(LocalDate.of(2024, 12, 31), 130.0, 20.0, 15.0, null, null, null, null),
                new QuarterlyResult(LocalDate.of(2025, 3, 31), 150.0, 20.0, 15.0, null, null, null, null));

        List<QuarterlyDurabilityRow> rows = service.compute(quarters);

        assertEquals(100.0, rows.get(4).salesDurability(), 1e-9);
        assertNull(rows.get(4).netProfitTtm());
        assertNull(rows.get(4).netProfitDurability());
        assertNull(rows.get(4).fundamentalsScore());
        assertNotNull(rows.get(4).grossProfitTtm());
    }

    @Test
    void latestQuarterLookupDoesNotLookAheadAndSortsInput() {
        List<QuarterlyResult> quarters = List.of(
                quarter(2025, 3, 31, 150, 25, 20, 15),
                quarter(2024, 3, 31, 100, 20, 15, 10),
                quarter(2024, 9, 30, 120, 22, 17, 12),
                quarter(2024, 6, 30, 110, 21, 16, 11),
                quarter(2024, 12, 31, 130, 23, 18, 13));

        List<QuarterlyDurabilityRow> rows = service.compute(quarters);

        assertEquals(LocalDate.of(2024, 3, 31), rows.get(0).date());
        assertEquals(LocalDate.of(2025, 3, 31), rows.get(4).date());
        assertEquals(
                LocalDate.of(2024, 9, 30),
                service.findLatestOnOrBefore(rows, LocalDate.of(2024, 12, 15)).orElseThrow().date());
        assertEquals(
                LocalDate.of(2024, 12, 31),
                service.findLatestOnOrBefore(rows, LocalDate.of(2024, 12, 31)).orElseThrow().date());
        assertTrue(service.findLatestOnOrBefore(rows, LocalDate.of(2024, 1, 1)).isEmpty());
    }

    private static QuarterlyResult quarter(
            int year, int month, int day, double sales, double gpm, double opm, double npm) {
        return QuarterlyResult.fromMetrics(LocalDate.of(year, month, day), sales, gpm, opm, npm);
    }
}
