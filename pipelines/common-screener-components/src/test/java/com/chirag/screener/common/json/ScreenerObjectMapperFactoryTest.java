package com.chirag.screener.common.json;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ScreenerObjectMapperFactoryTest {

    @Test
    void writesRoundedPlainNumbersAndIsoDates() throws Exception {
        Map<String, Object> value = new LinkedHashMap<>();
        value.put("date", LocalDate.of(2026, 12, 18));
        value.put("small", 10.005);
        value.put("whole", 100.0);
        value.put("large", 123456789.125);
        value.put("nullable", null);

        String json = ScreenerObjectMapperFactory.createCompact().writeValueAsString(value);
        ObjectMapper reader = new ObjectMapper().enable(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS);
        JsonNode parsed = reader.readTree(json);

        assertEquals("2026-12-18", parsed.get("date").asText());
        assertEquals(10.01, parsed.get("small").asDouble(), 0.0001);
        assertEquals(100.0, parsed.get("whole").asDouble(), 0.0001);
        assertEquals(123456789.13, parsed.get("large").asDouble(), 0.0001);
        assertTrue(parsed.get("nullable").isNull());
        assertFalse(json.contains("\n"));
        assertTrue(json.contains("\"small\":10.01"));
        assertTrue(json.contains("\"whole\":100.00"));
        assertTrue(json.contains("\"large\":123456789.13"));
    }

    @Test
    void prettyMapperIndentsOutput() throws Exception {
        String json = ScreenerObjectMapperFactory.createPretty().writeValueAsString(Map.of("a", 1));
        assertTrue(json.contains("\n"));
        assertTrue(json.contains("\"a\""));
    }

    @Test
    void rejectsNaNValues() {
        assertThrows(IOException.class, () -> ScreenerObjectMapperFactory.createCompact()
                .writeValueAsString(Map.of("bad", Double.NaN)));
    }
}
