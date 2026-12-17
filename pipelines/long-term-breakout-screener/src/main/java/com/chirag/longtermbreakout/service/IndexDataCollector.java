package com.chirag.longtermbreakout.service;

import com.chirag.longtermbreakout.config.IndicesConfig;
import com.chirag.longtermbreakout.model.IndexData;
import com.chirag.screener.common.client.ScreenerIndexChartParser;
import com.chirag.screener.common.http.HttpTransport;
import com.chirag.screener.common.model.IndexDefinition;
import com.chirag.screener.common.model.IndexWeeklyPoint;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * Fetches configured index price series. The momentum benchmark is mandatory;
 * other index failures are logged and skipped.
 */
public final class IndexDataCollector {

    private static final Logger LOGGER = LoggerFactory.getLogger(IndexDataCollector.class);

    private final HttpTransport transport;

    public IndexDataCollector(HttpTransport transport) {
        this.transport = Objects.requireNonNull(transport, "transport");
    }

    public IndexData fetch(IndexDefinition definition) throws IOException {
        Objects.requireNonNull(definition, "definition");
        String json = transport.fetch(definition.indexPriceUrl(), chartHeaders(definition));
        List<IndexWeeklyPoint> points = ScreenerIndexChartParser.parse(json);
        return new IndexData(definition, points);
    }

    public IndexData fetchBenchmark(IndexDefinition benchmark) {
        Objects.requireNonNull(benchmark, "benchmark");
        try {
            return fetch(benchmark);
        } catch (Exception exception) {
            throw new IllegalStateException(
                    "Failed to fetch momentum benchmark index '" + benchmark.id() + "' ("
                            + benchmark.name() + "): " + describe(exception),
                    exception);
        }
    }

    /**
     * Fetches the benchmark first, then every other configured index.
     */
    public List<IndexData> collectAll(IndicesConfig config) {
        Objects.requireNonNull(config, "config");
        IndexData benchmark = fetchBenchmark(config.benchmark());
        List<IndexData> results = new ArrayList<>(config.indices().size());
        results.add(benchmark);
        results.addAll(collectRemaining(config, benchmark));
        return List.copyOf(results);
    }

    /**
     * Fetches all configured indices except the already-fetched benchmark.
     */
    public List<IndexData> collectRemaining(IndicesConfig config, IndexData benchmark) {
        Objects.requireNonNull(config, "config");
        Objects.requireNonNull(benchmark, "benchmark");
        List<IndexData> results = new ArrayList<>(config.indices().size());
        for (IndexDefinition definition : config.indices()) {
            if (definition.id().equals(benchmark.definition().id())) {
                continue;
            }
            try {
                results.add(fetch(definition));
            } catch (Exception exception) {
                LOGGER.warn(
                        "Skipping index '{}' ({}): {}",
                        definition.id(), definition.name(), describe(exception));
            }
        }
        return List.copyOf(results);
    }

    private static Map<String, String> chartHeaders(IndexDefinition definition) {
        return Map.of(
                "Accept", "application/json, text/javascript, */*; q=0.01",
                "X-Requested-With", "XMLHttpRequest",
                "Referer", definition.refererUrl());
    }

    private static String describe(Throwable throwable) {
        String message = throwable.getMessage();
        return message == null || message.isBlank()
                ? throwable.getClass().getSimpleName()
                : message;
    }
}
