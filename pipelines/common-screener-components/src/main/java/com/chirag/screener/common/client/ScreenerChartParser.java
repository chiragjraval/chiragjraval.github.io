package com.chirag.screener.common.client;

import com.chirag.screener.common.exception.ScreenerParseException;
import com.chirag.screener.common.model.WeeklyPricePoint;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.TreeMap;

/**
 * Parser for Screener weekly stock price API responses
 * (Price-DMA50-DMA200-Volume).
 */
public final class ScreenerChartParser {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final int MIN_WEEKLY_GAP_DAYS = 5;

    private ScreenerChartParser() {
    }

    public static List<WeeklyPricePoint> parseWeeklyStockResponse(String json) {
        JsonNode root = readTree(json, "stock price");
        JsonNode weeklyMetadataNode = root.path("meta").get("is_weekly");
        boolean hasWeeklyMetadata = weeklyMetadataNode != null && !weeklyMetadataNode.isNull();
        if (hasWeeklyMetadata && !weeklyMetadataNode.asBoolean(false)) {
            throw new ScreenerParseException("Screener stock price response is not weekly");
        }

        JsonNode datasets = root.path("datasets");
        if (!datasets.isArray()) {
            throw new ScreenerParseException("Unexpected Screener stock price response shape: missing datasets");
        }

        JsonNode priceDataset = null;
        JsonNode volumeDataset = null;
        for (JsonNode dataset : datasets) {
            String metric = dataset.path("metric").asText("").trim();
            if ("Price".equalsIgnoreCase(metric)) {
                priceDataset = dataset;
            } else if ("Volume".equalsIgnoreCase(metric)) {
                volumeDataset = dataset;
            }
        }
        if (priceDataset == null || !priceDataset.path("values").isArray()) {
            throw new ScreenerParseException("Screener response is missing the Price dataset");
        }

        TreeMap<LocalDate, Double> prices = new TreeMap<>();
        for (JsonNode row : priceDataset.path("values")) {
            DateValue dateValue = parseDateValueRow(row, "Price");
            if (dateValue.value() == null || dateValue.value() <= 0) {
                throw new ScreenerParseException("Screener Price must be positive for " + dateValue.date());
            }
            Double previous = prices.putIfAbsent(dateValue.date(), dateValue.value());
            if (previous != null && Double.compare(previous, dateValue.value()) != 0) {
                throw new ScreenerParseException(
                        "Conflicting Screener Price values for " + dateValue.date());
            }
        }
        if (prices.isEmpty()) {
            throw new ScreenerParseException("Screener returned no weekly Price values");
        }
        if (!hasWeeklyMetadata && prices.size() < 2) {
            throw new ScreenerParseException(
                    "Screener returned too few dated values to verify weekly cadence");
        }

        TreeMap<LocalDate, Double> volumes = new TreeMap<>();
        if (volumeDataset != null && volumeDataset.path("values").isArray()) {
            for (JsonNode row : volumeDataset.path("values")) {
                DateValue dateValue = parseDateValueRow(row, "Volume");
                Double volume = dateValue.value();
                if (volume != null && volume < 0) {
                    throw new ScreenerParseException("Screener Volume must be non-negative for " + dateValue.date());
                }
                if (volumes.containsKey(dateValue.date())) {
                    Double previous = volumes.get(dateValue.date());
                    if (!Objects.equals(previous, volume)) {
                        throw new ScreenerParseException(
                                "Conflicting Screener Volume values for " + dateValue.date());
                    }
                } else {
                    volumes.put(dateValue.date(), volume);
                }
            }
        }

        validateWeeklyCadence(prices);

        List<WeeklyPricePoint> points = new ArrayList<>(prices.size());
        for (Map.Entry<LocalDate, Double> entry : prices.entrySet()) {
            points.add(new WeeklyPricePoint(entry.getKey(), entry.getValue(), volumes.get(entry.getKey())));
        }
        return List.copyOf(points);
    }

    private static void validateWeeklyCadence(TreeMap<LocalDate, Double> prices) {
        LocalDate previousDate = null;
        for (LocalDate date : prices.keySet()) {
            if (previousDate != null
                    && ChronoUnit.DAYS.between(previousDate, date) < MIN_WEEKLY_GAP_DAYS) {
                throw new ScreenerParseException("Screener stock observations are not weekly: " + previousDate + " -> " + date);
            }
            previousDate = date;
        }
    }

    private static DateValue parseDateValueRow(JsonNode row, String context) {
        if (row == null || !row.isArray() || row.size() < 2) {
            throw new ScreenerParseException("Invalid Screener " + context + " row: " + row);
        }
        JsonNode first = row.get(0);
        JsonNode second = row.get(1);
        String firstText = first.asText("");
        String secondText = second.asText("");
        if (looksLikeDate(firstText)) {
            return new DateValue(
                    parseDate(firstText, context),
                    parseNullableNumber(second, context + " for " + firstText));
        }
        if (looksLikeDate(secondText)) {
            return new DateValue(
                    parseDate(secondText, context),
                    parseNullableNumber(first, context + " for " + secondText));
        }
        throw new ScreenerParseException("Invalid Screener " + context + " row date: " + row);
    }

    static JsonNode readTree(String json, String responseLabel) {
        if (json == null || json.isBlank()) {
            throw new ScreenerParseException("Empty Screener " + responseLabel + " response");
        }
        try {
            JsonNode root = MAPPER.readTree(json);
            if (root == null || !root.isObject()) {
                throw new ScreenerParseException("Screener " + responseLabel + " response is not a JSON object");
            }
            return root;
        } catch (ScreenerParseException exception) {
            throw exception;
        } catch (Exception exception) {
            throw new ScreenerParseException("Invalid Screener " + responseLabel + " JSON", exception);
        }
    }

    static LocalDate parseDate(String value, String context) {
        try {
            return LocalDate.parse(value.trim());
        } catch (Exception exception) {
            throw new ScreenerParseException("Invalid date in Screener " + context + ": " + value, exception);
        }
    }

    static Double parseNullableNumber(JsonNode node, String context) {
        if (node == null || node.isNull() || node.isMissingNode()) {
            return null;
        }
        if (node.isNumber()) {
            double value = node.asDouble();
            if (!Double.isFinite(value)) {
                throw new ScreenerParseException("Non-finite numeric value in Screener " + context);
            }
            return value;
        }
        if (node.isTextual()) {
            String text = node.asText().trim().replace(",", "");
            if (text.isEmpty()) {
                return null;
            }
            try {
                double value = Double.parseDouble(text);
                if (!Double.isFinite(value)) {
                    throw new ScreenerParseException("Non-finite numeric value in Screener " + context);
                }
                return value;
            } catch (NumberFormatException exception) {
                throw new ScreenerParseException(
                        "Invalid numeric value in Screener " + context + ": " + node.asText(), exception);
            }
        }
        throw new ScreenerParseException("Unsupported numeric value in Screener " + context + ": " + node);
    }

    static boolean looksLikeDate(String value) {
        return value != null && value.length() >= 10 && value.charAt(4) == '-' && value.charAt(7) == '-';
    }

    private record DateValue(LocalDate date, Double value) {
    }
}
