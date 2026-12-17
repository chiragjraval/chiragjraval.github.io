package com.chirag.screener.common.analytics;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class SupertrendCalculatorTest {

    @Test
    void warmsUpBeforePeriodAndTracksUptrend() {
        SupertrendCalculator.SupertrendResult result = SupertrendCalculator.calculate(
                List.of(10.0, 11.0, 12.0, 13.0, 14.0, 15.0), 3, 2.0);

        assertNull(result.supertrend().get(0));
        assertNull(result.supertrend().get(1));
        assertNull(result.supertrend().get(2));
        assertEquals(List.of(0, 0, 0, 1, 1, 1), result.trend());

        assertEquals(11.0, result.supertrend().get(3), 0.0001);
        assertEquals(12.0, result.supertrend().get(4), 0.0001);
        assertEquals(13.0, result.supertrend().get(5), 0.0001);
    }

    @Test
    void flipsBelowLowerBandToDowntrendAndSwitchesLineToUpperBand() {
        SupertrendCalculator.SupertrendResult result = SupertrendCalculator.calculate(
                List.of(10.0, 10.0, 10.0, 10.0, 10.0, 0.0, 0.0), 3, 2.0);

        assertEquals(1, result.trend().get(4));
        assertEquals(10.0, result.supertrend().get(4), 0.0001);

        assertEquals(-1, result.trend().get(5));
        assertEquals(6.6666666667, result.supertrend().get(5), 0.0001);
        assertEquals(-1, result.trend().get(6));
        assertEquals(4.4444444444, result.supertrend().get(6), 0.0001);
    }

    @Test
    void tooShortSeriesReturnsWarmupOnly() {
        SupertrendCalculator.SupertrendResult result = SupertrendCalculator.calculate(
                List.of(10.0, 11.0, 12.0), 3, 3.0);
        assertEquals(List.of(0, 0, 0), result.trend());
        assertEquals(java.util.Arrays.asList(null, null, null), result.supertrend());
    }
}
