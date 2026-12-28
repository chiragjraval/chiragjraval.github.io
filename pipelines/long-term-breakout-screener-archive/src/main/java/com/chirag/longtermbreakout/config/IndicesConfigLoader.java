package com.chirag.longtermbreakout.config;

import com.chirag.screener.common.model.IndexDefinition;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

/**
 * Loads and validates {@code indices.json}.
 */
public final class IndicesConfigLoader {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private IndicesConfigLoader() {
    }

    public static IndicesConfig load(Path indicesFile) throws IOException {
        Objects.requireNonNull(indicesFile, "indicesFile");
        if (!Files.isRegularFile(indicesFile)) {
            throw new IOException("Indices config file not found: " + indicesFile.toAbsolutePath().normalize());
        }

        JsonNode root;
        try {
            root = MAPPER.readTree(indicesFile.toFile());
        } catch (JsonProcessingException exception) {
            throw new IOException("Invalid JSON in indices config: " + indicesFile, exception);
        }
        if (root == null || root.isNull() || !root.isObject()) {
            throw new IllegalArgumentException("Indices config root must be a JSON object: " + indicesFile);
        }

        String benchmarkId = requireText(root, "momentumBenchmarkId", "root");
        JsonNode indicesNode = root.get("indices");
        if (indicesNode == null || !indicesNode.isArray() || indicesNode.isEmpty()) {
            throw new IllegalArgumentException("Indices config 'indices' must be a non-empty array");
        }

        List<IndexDefinition> indices = new ArrayList<>(indicesNode.size());
        int position = 0;
        for (JsonNode entry : indicesNode) {
            String context = "indices[" + position + "]";
            if (entry == null || !entry.isObject()) {
                throw new IllegalArgumentException(context + " must be a JSON object");
            }
            indices.add(new IndexDefinition(
                    requireText(entry, "id", context),
                    requireText(entry, "name", context),
                    requireScalarText(entry, "screenerCompanyId", context),
                    requireText(entry, "companyPageSlug", context)));
            position++;
        }
        return new IndicesConfig(benchmarkId, indices);
    }

    private static String requireText(JsonNode object, String field, String context) {
        JsonNode value = object.get(field);
        if (value == null || !value.isTextual() || value.asText().isBlank()) {
            throw new IllegalArgumentException(context + "." + field + " must be a non-blank string");
        }
        return value.asText().trim();
    }

    private static String requireScalarText(JsonNode object, String field, String context) {
        JsonNode value = object.get(field);
        if (value == null || !(value.isTextual() || value.isNumber())
                || value.asText().isBlank()) {
            throw new IllegalArgumentException(context + "." + field + " must be a non-blank string or number");
        }
        return value.asText().trim();
    }
}
