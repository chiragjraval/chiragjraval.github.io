package com.chirag.screener.common.util;

import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

class WeekDatesTest {

    @Test
    void cutoffFollowsFridayMarketCloseInIst() {
        assertEquals(
                LocalDate.of(2026, 12, 11),
                WeekDates.completedWeekCutoff(ZonedDateTime.of(2026, 12, 17, 23, 0, 0, 0, WeekDates.IST)));

        assertEquals(
                LocalDate.of(2026, 12, 11),
                WeekDates.completedWeekCutoff(ZonedDateTime.of(2026, 12, 18, 15, 29, 59, 0, WeekDates.IST)));

        assertEquals(
                LocalDate.of(2026, 12, 18),
                WeekDates.completedWeekCutoff(ZonedDateTime.of(2026, 12, 18, 15, 30, 0, 0, WeekDates.IST)));

        assertEquals(
                LocalDate.of(2026, 12, 18),
                WeekDates.completedWeekCutoff(ZonedDateTime.of(2026, 12, 19, 1, 0, 0, 0, WeekDates.IST)));

        // Thursday 18:45 UTC is Friday 00:15 IST, before Friday's close.
        assertEquals(
                LocalDate.of(2026, 12, 11),
                WeekDates.completedWeekCutoff(Instant.parse("2026-12-17T18:45:00Z")));
    }

    @Test
    void truncatesPointsOnOrBeforeCutoff() {
        record Point(LocalDate date, int value) {
        }
        List<Point> points = List.of(
                new Point(LocalDate.of(2026, 12, 4), 1),
                new Point(LocalDate.of(2026, 12, 11), 2),
                new Point(LocalDate.of(2026, 12, 18), 3));

        List<Point> filtered = WeekDates.upToDate(
                points, Point::date, LocalDate.of(2026, 12, 11));

        assertEquals(List.of(1, 2), filtered.stream().map(Point::value).toList());
    }
}
