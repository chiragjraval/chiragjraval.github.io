package com.chirag.screener.common.util;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Objects;
import java.util.function.Function;

/**
 * Weekly cutoff and date-truncation helpers.
 */
public final class WeekDates {

    public static final ZoneId IST = ZoneId.of("Asia/Kolkata");
    public static final LocalTime MARKET_CLOSE = LocalTime.of(15, 30);

    private WeekDates() {
    }

    /**
     * Latest completed weekly candle date: the most recent Friday whose
     * 15:30 IST close has passed at {@code now}.
     */
    public static LocalDate completedWeekCutoff(Instant now) {
        Objects.requireNonNull(now, "now");
        return completedWeekCutoff(now.atZone(IST));
    }

    public static LocalDate completedWeekCutoff(ZonedDateTime now) {
        Objects.requireNonNull(now, "now");
        ZonedDateTime istNow = now.withZoneSameInstant(IST);
        LocalDate localDate = istNow.toLocalDate();
        LocalDate friday = localDate.with(TemporalAdjusters.previousOrSame(DayOfWeek.FRIDAY));
        if (localDate.getDayOfWeek() == DayOfWeek.FRIDAY
                && istNow.toLocalTime().isBefore(MARKET_CLOSE)) {
            return friday.minusWeeks(1);
        }
        return friday;
    }

    /**
     * Returns the points with dates on or before {@code cutoff}, preserving order.
     */
    public static <T> List<T> upToDate(
            List<T> points, Function<T, LocalDate> dateExtractor, LocalDate cutoff) {
        Objects.requireNonNull(points, "points");
        Objects.requireNonNull(dateExtractor, "dateExtractor");
        Objects.requireNonNull(cutoff, "cutoff");
        List<T> result = new ArrayList<>();
        for (T point : points) {
            LocalDate date = dateExtractor.apply(point);
            if (date != null && !date.isAfter(cutoff)) {
                result.add(point);
            }
        }
        return Collections.unmodifiableList(result);
    }
}
