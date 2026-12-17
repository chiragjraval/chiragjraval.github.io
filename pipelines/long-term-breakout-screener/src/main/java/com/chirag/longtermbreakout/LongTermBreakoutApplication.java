package com.chirag.longtermbreakout;

import com.chirag.longtermbreakout.config.IndicesConfig;
import com.chirag.longtermbreakout.config.IndicesConfigLoader;
import com.chirag.longtermbreakout.config.LtbConfig;
import com.chirag.longtermbreakout.fixture.FixtureHttpTransport;
import com.chirag.longtermbreakout.model.DataQuality;
import com.chirag.longtermbreakout.model.IndexData;
import com.chirag.longtermbreakout.model.StockData;
import com.chirag.longtermbreakout.service.IndexDataCollector;
import com.chirag.longtermbreakout.service.StockDataCollector;
import com.chirag.longtermbreakout.service.UniverseCollector;
import com.chirag.screener.common.http.HttpClientUtil;
import com.chirag.screener.common.http.HttpTransport;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.ArrayList;
import java.util.List;

/**
 * CLI entry point for the long-term breakout screener pipeline.
 *
 * <p>Phase 2 collects and validates source data. Analytics and JSON assembly
 * are added in Phase 3.</p>
 */
public final class LongTermBreakoutApplication {

    private static final Logger LOGGER = LoggerFactory.getLogger(LongTermBreakoutApplication.class);

    public static void main(String[] args) {
        int exitCode = new LongTermBreakoutApplication().run(args);
        if (exitCode != 0) {
            System.exit(exitCode);
        }
    }

    /**
     * Runs the application and returns an exit code (0 success, 2 invalid CLI, 1 runtime failure).
     */
    public int run(String[] args) {
        LtbConfig config;
        try {
            config = LtbConfig.parse(args);
        } catch (IllegalArgumentException exception) {
            LOGGER.error("Invalid arguments: {}", exception.getMessage());
            System.err.println(exception.getMessage());
            System.err.println(LtbConfig.usage());
            return 2;
        }

        if (config.isHelp()) {
            System.out.println(LtbConfig.usage());
            return 0;
        }

        long startedAt = System.nanoTime();
        try (HttpTransport transport = createTransport(config)) {
            IndicesConfig indicesConfig = IndicesConfigLoader.load(config.getIndicesFile());
            LOGGER.info(
                    "Starting long-term breakout data collection for {} ({} source) into {}",
                    config.getEnvironment(),
                    config.usesFixtures() ? "fixture" : "live",
                    config.getOutputDirectory());

            IndexDataCollector indexCollector = new IndexDataCollector(transport);
            IndexData benchmark = indexCollector.fetchBenchmark(indicesConfig.benchmark());

            UniverseCollector universeCollector = new UniverseCollector(
                    transport, config.getMaxPagesToScan(), config.getMaxEntities());
            UniverseCollector.UniverseResult universe = universeCollector.collect(config.getScreenerQueryLink());

            List<IndexData> indices = new ArrayList<>();
            indices.add(benchmark);
            indices.addAll(indexCollector.collectRemaining(indicesConfig, benchmark));

            DataQuality dataQuality = new DataQuality();
            StockDataCollector stockCollector = new StockDataCollector(transport);
            List<StockData> stocks = stockCollector.collectAll(universe.entities(), dataQuality);

            long durationMillis = (System.nanoTime() - startedAt) / 1_000_000L;
            LOGGER.info(
                    "Data collection complete: indices={}, universeTotal={}, entities={}, stocksFetched={}, "
                            + "skippedStocks={}, stocksWithMissingFundamentals={}, asOfWeek={}, durationMs={}",
                    indices.size(),
                    universe.totalResults().totalCompanies(),
                    universe.entities().size(),
                    stocks.size(),
                    dataQuality.skippedStocks().size(),
                    dataQuality.stocksWithMissingFundamentals(),
                    benchmark.weeklyPoints().get(benchmark.weeklyPoints().size() - 1).date(),
                    durationMillis);
            return 0;
        } catch (Exception exception) {
            LOGGER.error("Long-term breakout pipeline failed: {}", describe(exception), exception);
            return 1;
        }
    }

    private static HttpTransport createTransport(LtbConfig config) {
        if (config.usesFixtures()) {
            return new FixtureHttpTransport(config.getFixtureDirectory());
        }
        return new HttpClientUtil(
                HttpClientUtil.DEFAULT_MAX_ATTEMPTS,
                HttpClientUtil.DEFAULT_INITIAL_BACKOFF_MILLIS,
                HttpClientUtil.DEFAULT_MAX_BACKOFF_MILLIS,
                config.getRequestDelayMillis());
    }

    private static String describe(Throwable throwable) {
        String message = throwable.getMessage();
        return message == null || message.isBlank() ? throwable.getClass().getSimpleName() : message;
    }
}
