package com.chirag.screener.common.context;

import java.util.Locale;

/**
 * Pipeline execution environment. The application-specific output paths are
 * supplied through {@link PipelineExecutionContext}.
 */
public enum PipelineEnvironment {
    TEST(false),
    DEV(false),
    PROD(true);

    private final boolean production;

    PipelineEnvironment(boolean production) {
        this.production = production;
    }

    public boolean isProduction() {
        return production;
    }

    public static PipelineEnvironment parse(String value) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException("Environment value must not be blank");
        }
        try {
            return PipelineEnvironment.valueOf(value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException exception) {
            throw new IllegalArgumentException("Unsupported environment: " + value, exception);
        }
    }
}
