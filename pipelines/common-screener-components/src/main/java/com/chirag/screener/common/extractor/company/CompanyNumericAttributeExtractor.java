package com.chirag.screener.common.extractor.company;

import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.jsoup.select.Elements;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.OptionalDouble;
import java.util.function.BiFunction;

/**
 * Extracts a numeric value shown next to a human-readable label on a
 * Screener company page. Missing/unparseable values return empty.
 */
public class CompanyNumericAttributeExtractor implements BiFunction<Document, String, OptionalDouble> {

    private static final Logger logger = LoggerFactory.getLogger(CompanyNumericAttributeExtractor.class);

    @Override
    public OptionalDouble apply(Document document, String attributeName) {
        String rawValue = extractFieldValue(document, attributeName);
        String cleanedValue = cleanValue(rawValue == null ? "" : rawValue);
        if (cleanedValue.isEmpty() || "-".equals(cleanedValue) || ".".equals(cleanedValue)) {
            return OptionalDouble.empty();
        }
        try {
            double parsed = Double.parseDouble(cleanedValue);
            if (!Double.isFinite(parsed)) {
                return OptionalDouble.empty();
            }
            return OptionalDouble.of(parsed);
        } catch (NumberFormatException exception) {
            logger.debug("Could not parse numeric attribute {} from '{}'", attributeName, rawValue);
            return OptionalDouble.empty();
        }
    }

    private String extractFieldValue(Document doc, String fieldName) {
        try {
            Elements spans = doc.select("span");
            for (Element span : spans) {
                String spanText = span.text();
                if (!spanText.contains(fieldName)) {
                    continue;
                }

                Element next = span.nextElementSibling();
                if (next != null && "span".equalsIgnoreCase(next.tagName())) {
                    String value = next.text().trim();
                    if (!value.isEmpty()) {
                        return value;
                    }
                }

                Element parent = span.parent();
                if (parent != null) {
                    Elements siblingSpans = parent.select("span");
                    for (int i = 0; i < siblingSpans.size(); i++) {
                        if (siblingSpans.get(i).equals(span) && i + 1 < siblingSpans.size()) {
                            String value = siblingSpans.get(i + 1).text().trim();
                            if (!value.isEmpty()) {
                                return value;
                            }
                        }
                    }

                    Element parentNext = parent.nextElementSibling();
                    if (parentNext != null) {
                        Element firstSpan = parentNext.selectFirst("span");
                        if (firstSpan != null) {
                            String value = firstSpan.text().trim();
                            if (!value.isEmpty()) {
                                return value;
                            }
                        }
                    }
                }
            }
        } catch (Exception exception) {
            logger.debug("Error extracting field {}: {}", fieldName, exception.getMessage());
        }
        return null;
    }

    private static String cleanValue(String raw) {
        return raw.replaceAll("[^0-9.-]", "");
    }
}
