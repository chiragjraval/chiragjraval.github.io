package com.chirag.screener.common.json;

import com.fasterxml.jackson.core.JsonGenerationException;
import com.fasterxml.jackson.core.JsonGenerator;
import com.fasterxml.jackson.databind.JsonSerializer;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.databind.SerializerProvider;
import com.fasterxml.jackson.databind.json.JsonMapper;
import com.fasterxml.jackson.databind.module.SimpleModule;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Creates Jackson mappers configured for deterministic screener JSON:
 * ISO dates, at most 2 decimal places, plain (non-scientific) numbers, and
 * rejection of NaN/Infinity.
 */
public final class ScreenerObjectMapperFactory {

    private ScreenerObjectMapperFactory() {
    }

    public static ObjectMapper create() {
        return createPretty();
    }

    public static ObjectMapper createPretty() {
        ObjectMapper mapper = baseMapper();
        mapper.enable(SerializationFeature.INDENT_OUTPUT);
        return mapper;
    }

    public static ObjectMapper createCompact() {
        return baseMapper();
    }

    private static ObjectMapper baseMapper() {
        SimpleModule numberModule = new SimpleModule("screener-numbers");
        numberModule.addSerializer(Double.class, new RoundedDoubleSerializer());
        numberModule.addSerializer(Float.class, new RoundedFloatSerializer());
        return JsonMapper.builder()
                .addModule(new JavaTimeModule())
                .addModule(numberModule)
                .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS)
                .enable(JsonGenerator.Feature.WRITE_BIGDECIMAL_AS_PLAIN)
                .build();
    }

    private static BigDecimal rounded(double value) {
        return BigDecimal.valueOf(value).setScale(2, RoundingMode.HALF_UP);
    }

    private static final class RoundedDoubleSerializer extends JsonSerializer<Double> {
        @Override
        public void serialize(Double value, JsonGenerator generator, SerializerProvider serializers)
                throws IOException {
            if (value == null) {
                generator.writeNull();
                return;
            }
            if (!Double.isFinite(value)) {
                throw new JsonGenerationException("Non-finite double cannot be serialized", generator);
            }
            generator.writeNumber(rounded(value));
        }
    }

    private static final class RoundedFloatSerializer extends JsonSerializer<Float> {
        @Override
        public void serialize(Float value, JsonGenerator generator, SerializerProvider serializers)
                throws IOException {
            if (value == null) {
                generator.writeNull();
                return;
            }
            if (!Float.isFinite(value)) {
                throw new JsonGenerationException("Non-finite float cannot be serialized", generator);
            }
            generator.writeNumber(rounded(value.doubleValue()));
        }
    }
}
