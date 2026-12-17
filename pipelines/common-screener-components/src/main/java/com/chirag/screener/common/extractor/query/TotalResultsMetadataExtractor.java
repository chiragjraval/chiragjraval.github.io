package com.chirag.screener.common.extractor.query;

import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;

import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Extracts total company count and page count from a Screener query page.
 */
public class TotalResultsMetadataExtractor implements Function<Document, TotalResultsMetadataExtractor.TotalResults> {

    private static final Pattern RESULTS_PATTERN = Pattern.compile(
            "([\\d,]+)\\s+results found: Showing page\\s+(\\d+)\\s+of\\s+(\\d+)");

    public record TotalResults(int totalCompanies, int totalPages) {
        public TotalResults {
            if (totalCompanies < 0 || totalPages < 1) {
                throw new IllegalArgumentException("Invalid total results metadata");
            }
        }

        public static TotalResults empty() {
            return new TotalResults(0, 1);
        }
    }

    @Override
    public TotalResults apply(Document document) {
        for (Element element : document.getAllElements()) {
            Matcher matcher = RESULTS_PATTERN.matcher(element.text());
            if (matcher.find()) {
                int totalCompanies = Integer.parseInt(matcher.group(1).replace(",", ""));
                int totalPages = Integer.parseInt(matcher.group(3));
                return new TotalResults(totalCompanies, totalPages);
            }
        }
        return TotalResults.empty();
    }
}
