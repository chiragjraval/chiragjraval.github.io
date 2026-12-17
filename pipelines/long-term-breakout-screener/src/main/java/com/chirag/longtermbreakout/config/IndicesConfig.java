package com.chirag.longtermbreakout.config;

import com.chirag.screener.common.model.IndexDefinition;

import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

/**
 * Validated index configuration loaded from {@code config/indices.json}.
 */
public record IndicesConfig(String momentumBenchmarkId, List<IndexDefinition> indices) {

    public IndicesConfig {
        if (momentumBenchmarkId == null || momentumBenchmarkId.isBlank()) {
            throw new IllegalArgumentException("momentumBenchmarkId must not be blank");
        }
        momentumBenchmarkId = momentumBenchmarkId.trim();
        Objects.requireNonNull(indices, "indices");
        indices = List.copyOf(indices);
        if (indices.isEmpty()) {
            throw new IllegalArgumentException("indices must contain at least one index");
        }

        Set<String> ids = new HashSet<>();
        for (IndexDefinition index : indices) {
            if (index == null) {
                throw new IllegalArgumentException("indices must not contain null entries");
            }
            if (!ids.add(index.id())) {
                throw new IllegalArgumentException("Duplicate index id: " + index.id());
            }
        }
        if (!ids.contains(momentumBenchmarkId)) {
            throw new IllegalArgumentException(
                    "momentumBenchmarkId '" + momentumBenchmarkId + "' does not reference an entry in indices");
        }
    }

    public IndexDefinition benchmark() {
        return indices.stream()
                .filter(index -> index.id().equals(momentumBenchmarkId))
                .findFirst()
                .orElseThrow();
    }
}
