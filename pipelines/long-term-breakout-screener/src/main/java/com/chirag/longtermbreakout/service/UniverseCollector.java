package com.chirag.longtermbreakout.service;

import com.chirag.screener.common.extractor.query.QueryResultsExtractor;
import com.chirag.screener.common.extractor.query.TotalResultsMetadataExtractor;
import com.chirag.screener.common.http.HttpTransport;
import com.chirag.screener.common.model.ScreenerEntityRef;

import java.util.List;
import java.util.Objects;

/**
 * Fetches Screener query pages and produces a deterministic stock entity list.
 */
public final class UniverseCollector {

    public record UniverseResult(
            TotalResultsMetadataExtractor.TotalResults totalResults,
            List<ScreenerEntityRef> entities) {

        public UniverseResult {
            Objects.requireNonNull(totalResults, "totalResults");
            entities = List.copyOf(Objects.requireNonNull(entities, "entities"));
        }
    }

    private final QueryResultsExtractor extractor;
    private final Integer maxEntities;

    public UniverseCollector(HttpTransport transport, int maxPagesToScan, Integer maxEntities) {
        Objects.requireNonNull(transport, "transport");
        if (maxEntities != null && maxEntities < 1) {
            throw new IllegalArgumentException("maxEntities must be positive when provided");
        }
        this.extractor = new QueryResultsExtractor(transport, maxPagesToScan);
        this.maxEntities = maxEntities;
    }

    /**
     * Collects the universe query. Throws when no entities could be fetched so
     * the pipeline fails fast instead of producing an empty dataset.
     */
    public UniverseResult collect(String screenerQueryUrl) {
        Objects.requireNonNull(screenerQueryUrl, "screenerQueryUrl");
        QueryResultsExtractor.QueryResults results = extractor.apply(screenerQueryUrl);
        List<ScreenerEntityRef> sorted = results.entities().stream()
                .sorted((left, right) -> {
                    int idComparison = compareScreenerIds(
                            left.screenerCompanyId(), right.screenerCompanyId());
                    return idComparison != 0
                            ? idComparison
                            : left.companyCode().compareTo(right.companyCode());
                })
                .toList();
        if (sorted.isEmpty()) {
            throw new IllegalStateException(
                    "Screener universe query failed or returned zero companies: " + screenerQueryUrl);
        }
        if (maxEntities != null && sorted.size() > maxEntities) {
            sorted = sorted.subList(0, maxEntities);
        }
        return new UniverseResult(results.totalResults(), sorted);
    }

    private static int compareScreenerIds(String left, String right) {
        try {
            return Long.compare(Long.parseLong(left), Long.parseLong(right));
        } catch (NumberFormatException ignored) {
            return left.compareTo(right);
        }
    }
}
