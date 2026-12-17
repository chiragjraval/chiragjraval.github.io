package com.chirag.screener.common.extractor.query;

import com.chirag.screener.common.http.HttpClientUtil;
import com.chirag.screener.common.model.ScreenerEntityRef;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.function.Function;

/**
 * Fetches Screener query result pages and extracts company references.
 */
public class QueryResultsExtractor implements Function<String, QueryResultsExtractor.QueryResults> {

    private static final Logger logger = LoggerFactory.getLogger(QueryResultsExtractor.class);

    public record QueryResults(
            TotalResultsMetadataExtractor.TotalResults totalResults,
            List<ScreenerEntityRef> entities) {

        public QueryResults {
            Objects.requireNonNull(totalResults, "totalResults");
            entities = List.copyOf(Objects.requireNonNull(entities, "entities"));
        }

        public Map<String, ScreenerEntityRef> entitiesByCode() {
            Map<String, ScreenerEntityRef> byCode = new LinkedHashMap<>();
            for (ScreenerEntityRef entity : entities) {
                byCode.putIfAbsent(entity.companyCode(), entity);
            }
            return byCode;
        }
    }

    private final HttpClientUtil httpClientUtil;
    private final int maxPagesToScan;
    private final TotalResultsMetadataExtractor totalResultsMetadataExtractor;
    private final CompanyMetadataExtractor companyMetadataExtractor;

    public QueryResultsExtractor(HttpClientUtil httpClientUtil, int maxPagesToScan) {
        this.httpClientUtil = Objects.requireNonNull(httpClientUtil, "httpClientUtil");
        if (maxPagesToScan < 1) {
            throw new IllegalArgumentException("maxPagesToScan must be positive");
        }
        this.maxPagesToScan = maxPagesToScan;
        this.totalResultsMetadataExtractor = new TotalResultsMetadataExtractor();
        this.companyMetadataExtractor = new CompanyMetadataExtractor();
    }

    @Override
    public QueryResults apply(String screenerQueryUrl) {
        Optional<Document> firstPage = getScreenerPageDocument(screenerQueryUrl, 1);
        TotalResultsMetadataExtractor.TotalResults totalResults = firstPage
                .map(totalResultsMetadataExtractor)
                .orElse(TotalResultsMetadataExtractor.TotalResults.empty());

        int pagesToScan = Math.min(totalResults.totalPages(), maxPagesToScan);
        Map<String, ScreenerEntityRef> results = new LinkedHashMap<>();

        firstPage.ifPresent(document -> extractRows(document, results));
        for (int page = 2; page <= pagesToScan; page++) {
            getScreenerPageDocument(screenerQueryUrl, page)
                    .ifPresent(document -> extractRows(document, results));
        }

        return new QueryResults(totalResults, List.copyOf(results.values()));
    }

    private void extractRows(Document document, Map<String, ScreenerEntityRef> results) {
        document.select("table tbody tr").stream()
                .map(companyMetadataExtractor)
                .flatMap(Optional::stream)
                .forEach(entity -> results.putIfAbsent(entity.companyCode(), entity));
    }

    private Optional<Document> getScreenerPageDocument(String baseUrl, int page) {
        String pageUrl = pageUrl(baseUrl, page);
        logger.info("Fetching screener page {} for URL: {}", page, pageUrl);
        try {
            String html = httpClientUtil.fetch(pageUrl);
            return Optional.of(Jsoup.parse(html));
        } catch (Exception exception) {
            logger.error("Failed to fetch screener page: {} ({})", pageUrl, exception.getMessage());
            return Optional.empty();
        }
    }

    static String pageUrl(String baseUrl, int page) {
        if (page <= 1) {
            return baseUrl;
        }
        return baseUrl.contains("?") ? baseUrl + "&page=" + page : baseUrl + "?page=" + page;
    }
}
