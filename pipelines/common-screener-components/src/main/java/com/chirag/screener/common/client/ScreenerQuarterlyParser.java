package com.chirag.screener.common.client;

import com.chirag.screener.common.exception.ScreenerParseException;
import com.chirag.screener.common.model.QuarterlyResult;
import com.fasterxml.jackson.databind.JsonNode;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.TreeMap;

/**
 * Parser for Screener quarterly results API responses
 * (GPM-OPM-NPM-Quarter Sales).
 */
public final class ScreenerQuarterlyParser {

    private static final String QUARTER_SALES = "quarter sales";
    private static final String GPM = "gpm";
    private static final String OPM = "opm";
    private static final String NPM = "npm";

    private ScreenerQuarterlyParser() {
    }

    public static List<QuarterlyResult> parse(String json) {
        JsonNode root = ScreenerChartParser.readTree(json, "quarterly results");
        JsonNode datasets = root.path("datasets");
        if (!datasets.isArray()) {
            throw new ScreenerParseException("Unexpected Screener quarterly response shape: missing datasets");
        }

        Map<LocalDate, Map<String, Double>> metricsByDate = new TreeMap<>();
        for (JsonNode dataset : datasets) {
            String metric = dataset.path("metric").asText("").trim();
            if (metric.isEmpty()) {
                metric = dataset.path("label").asText("").trim();
            }
            String key = metric.toLowerCase(Locale.ROOT);
            if (!isKnownMetric(key)) {
                continue;
            }
            JsonNode values = dataset.path("values");
            if (!values.isArray()) {
                throw new ScreenerParseException("Screener quarterly dataset is missing values for " + metric);
            }
            for (JsonNode row : values) {
                if (row == null || !row.isArray() || row.size() < 2) {
                    throw new ScreenerParseException("Invalid Screener quarterly row: " + row);
                }
                JsonNode first = row.get(0);
                JsonNode second = row.get(1);
                String firstText = first.asText("");
                String secondText = second.asText("");
                LocalDate date;
                JsonNode valueNode;
                if (ScreenerChartParser.looksLikeDate(firstText)) {
                    date = ScreenerChartParser.parseDate(firstText, "quarterly results");
                    valueNode = second;
                } else if (ScreenerChartParser.looksLikeDate(secondText)) {
                    date = ScreenerChartParser.parseDate(secondText, "quarterly results");
                    valueNode = first;
                } else {
                    throw new ScreenerParseException("Invalid Screener quarterly row date: " + row);
                }
                Double value = ScreenerChartParser.parseNullableNumber(
                        valueNode, "quarterly " + metric + " for " + date);
                Map<String, Double> metrics = metricsByDate.computeIfAbsent(date, ignored -> new HashMap<>());
                if (metrics.containsKey(key)) {
                    Double previous = metrics.get(key);
                    if (!Objects.equals(previous, value)) {
                        throw new ScreenerParseException(
                                "Conflicting Screener quarterly " + metric + " values for " + date);
                    }
                } else {
                    metrics.put(key, value);
                }
            }
        }

        List<QuarterlyResult> results = new ArrayList<>(metricsByDate.size());
        for (Map.Entry<LocalDate, Map<String, Double>> entry : metricsByDate.entrySet()) {
            Map<String, Double> metrics = entry.getValue();
            results.add(QuarterlyResult.fromMetrics(
                    entry.getKey(),
                    metrics.get(QUARTER_SALES),
                    metrics.get(GPM),
                    metrics.get(OPM),
                    metrics.get(NPM)));
        }
        return List.copyOf(results);
    }

    private static boolean isKnownMetric(String key) {
        return QUARTER_SALES.equals(key) || GPM.equals(key) || OPM.equals(key) || NPM.equals(key);
    }
}
