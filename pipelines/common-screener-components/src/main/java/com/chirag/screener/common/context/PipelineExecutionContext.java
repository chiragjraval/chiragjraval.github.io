package com.chirag.screener.common.context;

import java.nio.file.Path;
import java.util.Objects;

/**
 * Generic immutable execution settings shared by screener pipelines.
 */
public final class PipelineExecutionContext {

    private final PipelineEnvironment environment;
    private final String screenerQueryLink;
    private final int maxPagesToScan;
    private final Integer maxEntities;
    private final Path outputDirectory;
    private final long requestDelayMillis;
    private final Path indicesFile;
    private final Path fixtureDirectory;

    private PipelineExecutionContext(Builder builder) {
        this.environment = Objects.requireNonNull(builder.environment, "environment");
        this.screenerQueryLink = requireNonBlank(builder.screenerQueryLink, "screenerQueryLink");
        this.maxPagesToScan = builder.maxPagesToScan;
        this.maxEntities = builder.maxEntities;
        this.outputDirectory = Objects.requireNonNull(builder.outputDirectory, "outputDirectory");
        this.requestDelayMillis = builder.requestDelayMillis;
        this.indicesFile = builder.indicesFile;
        this.fixtureDirectory = builder.fixtureDirectory;
    }

    public static Builder builder() {
        return new Builder();
    }

    public PipelineEnvironment getEnvironment() {
        return environment;
    }

    public String getScreenerQueryLink() {
        return screenerQueryLink;
    }

    public int getMaxPagesToScan() {
        return maxPagesToScan;
    }

    public Integer getMaxEntities() {
        return maxEntities;
    }

    public Path getOutputDirectory() {
        return outputDirectory;
    }

    public long getRequestDelayMillis() {
        return requestDelayMillis;
    }

    public Path getIndicesFile() {
        return indicesFile;
    }

    public Path getFixtureDirectory() {
        return fixtureDirectory;
    }

    public boolean isProduction() {
        return environment.isProduction();
    }

    private static String requireNonBlank(String value, String name) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException(name + " must not be blank");
        }
        return value.trim();
    }

    public static final class Builder {
        private PipelineEnvironment environment;
        private String screenerQueryLink;
        private int maxPagesToScan = Integer.MAX_VALUE;
        private Integer maxEntities;
        private Path outputDirectory;
        private long requestDelayMillis = 300L;
        private Path indicesFile;
        private Path fixtureDirectory;

        private Builder() {
        }

        public Builder environment(PipelineEnvironment environment) {
            this.environment = environment;
            return this;
        }

        public Builder screenerQueryLink(String screenerQueryLink) {
            this.screenerQueryLink = screenerQueryLink;
            return this;
        }

        public Builder maxPagesToScan(int maxPagesToScan) {
            if (maxPagesToScan < 1) {
                throw new IllegalArgumentException("maxPagesToScan must be positive");
            }
            this.maxPagesToScan = maxPagesToScan;
            return this;
        }

        public Builder maxEntities(Integer maxEntities) {
            if (maxEntities != null && maxEntities < 1) {
                throw new IllegalArgumentException("maxEntities must be positive when provided");
            }
            this.maxEntities = maxEntities;
            return this;
        }

        public Builder outputDirectory(Path outputDirectory) {
            this.outputDirectory = outputDirectory;
            return this;
        }

        public Builder requestDelayMillis(long requestDelayMillis) {
            if (requestDelayMillis < 0) {
                throw new IllegalArgumentException("requestDelayMillis must not be negative");
            }
            this.requestDelayMillis = requestDelayMillis;
            return this;
        }

        public Builder indicesFile(Path indicesFile) {
            this.indicesFile = indicesFile;
            return this;
        }

        public Builder fixtureDirectory(Path fixtureDirectory) {
            this.fixtureDirectory = fixtureDirectory;
            return this;
        }

        public PipelineExecutionContext build() {
            return new PipelineExecutionContext(this);
        }
    }
}
