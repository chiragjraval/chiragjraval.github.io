package com.chirag.screener.common.analytics;

import org.junit.jupiter.api.Test;

import java.util.Arrays;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

class EmaCalculatorTest {

    @Test
    void computesSmaSeedThenRecursiveEma() {
        List<Double> result = EmaCalculator.calculate(List.of(1.0, 2.0, 3.0, 4.0, 5.0), 3);

        assertNull(result.get(0));
        assertNull(result.get(1));
        assertEquals(2.0, result.get(2), 0.0001);
        assertEquals(3.0, result.get(3), 0.0001);
        assertEquals(4.0, result.get(4), 0.0001);
    }

    @Test
    void nullValuesResetWarmup() {
        List<Double> result = EmaCalculator.calculate(
                Arrays.asList(1.0, 2.0, null, 4.0, 6.0), 2);

        assertNull(result.get(0));
        assertEquals(1.5, result.get(1), 0.0001);
        assertNull(result.get(2));
        assertNull(result.get(3));
        assertEquals(5.0, result.get(4), 0.0001);
    }

    @Test
    void rejectsInvalidPeriod() {
        assertThrows(IllegalArgumentException.class, () -> EmaCalculator.calculate(List.of(1.0), 0));
    }
}
