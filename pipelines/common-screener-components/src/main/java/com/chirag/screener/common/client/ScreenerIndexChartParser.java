package com.chirag.screener.common.client;

import com.chirag.screener.common.exception.ScreenerParseException;
import com.chirag.screener.common.model.IndexWeeklyPoint;
import com.fasterxml.jackson.databind.JsonNode;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/**
 * Parser for Screener weekly index price responses
 * (Index Price-Index DMA50-Index DMA200).
 */
public final class ScreenerIndexChartParser {

    private ScreenerIndexChartParser() {
    }

    public static List<IndexWeeklyPoint> parse(String json) {
        JsonNode root = ScreenerChartParser.readTree(json, "index price");
        JsonNode weeklyMetadataNode = root.path("meta").get("is_weekly");
        boolean hasWeeklyMetadata = weeklyMetadataNode != null && !weeklyMetadataNode.isNull();
        if (hasWeeklyMetadata && !weeklyMetadataNode.asBoolean(false)) {
            throw new ScreenerParseException("Screener index price response is not weekly");
        }

        JsonNode datasets = root.path("datasets");
        if (!datasets.isArray()) {
            throw new ScreenerParseException("Unexpected Screener index response shape: missing datasets");
        }

        JsonNode priceDataset = null;
        for (JsonNode dataset : datasets) {
            String metric = dataset.path("metric").asText("").trim();
            String label = dataset.path("label").asText("").trim();
            if ("Index Price".equalsIgnoreCase(metric)
                    || (metric.isEmpty() && "Index Price".equalsIgnoreCase(label))) {
                priceDataset = dataset;
                break;
            }
        }
        if (priceDataset == null || !priceDataset.path("values").isArray()) {
            throw new ScreenerParseException("Screener response is missing the Index Price dataset");
        }

        TreeMap<LocalDate, Double> byDate = new TreeMap<>();
        for (JsonNode pair : priceDataset.path("values")) {
            if (pair == null || !pair.isArray() || pair.size() != 2) {
                throw new ScreenerParseException("Invalid Screener Index Price row: " + pair);
            }
            JsonNode first = pair.get(0);
            JsonNode second = pair.get(1);
            String firstText = first.asText("");
            String secondText = second.asText("");
            LocalDate date;
            JsonNode valueNode;
            if (ScreenerChartParser.looksLikeDate(firstText)) {
                date = ScreenerChartParser.parseDate(firstText, "index price");
                valueNode = second;
            } else if (ScreenerChartParser.looksLikeDate(secondText)) {
                date = ScreenerChartParser.parseDate(secondText, "index price");
                valueNode = first;
            } else {
                throw new ScreenerParseException("Invalid Screener Index Price row: " + pair);
            }
            Double value = ScreenerChartParser.parseNullableNumber(valueNode, "Index Price for " + date);
            if (value == null || value <= 0) {
                throw new ScreenerParseException("Screener index value must be positive for " + date);
            }
            Double previous = byDate.putIfAbsent(date, value);
            if (previous != null && Double.compare(previous, value) != 0) {
                throw new ScreenerParseException("Conflicting Screener index values for " + date);
            }
        }

        if (byDate.isEmpty()) {
            throw new ScreenerParseException("Screener returned no weekly Index Price values");
        }
        if (!hasWeeklyMetadata && byDate.size() < 2) {
            throw new ScreenerParseException(
                    "Screener returned too few dated values to verify weekly cadence");
        }

        TreeMap<LocalDate, Double> normalized = WeeklyCadenceNormalizer.normalize(byDate, "index");

        List<IndexWeeklyPoint> points = new ArrayList<>(normalized.size());
        for (Map.Entry<LocalDate, Double> entry : normalized.entrySet()) {
            points.add(new IndexWeeklyPoint(entry.getKey(), entry.getValue()));
        }
        return List.copyOf(points);
    }
}
