package com.chirag.longtermbreakout.testsupport;

import com.chirag.longtermbreakout.LongTermBreakoutApplication;
import com.chirag.longtermbreakout.config.IndicesConfig;
import com.chirag.longtermbreakout.config.IndicesConfigLoader;
import com.chirag.longtermbreakout.config.LtbConfig;
import com.chirag.longtermbreakout.fixture.FixtureHttpTransport;
import com.chirag.longtermbreakout.model.DataQuality;
import com.chirag.longtermbreakout.model.IndexData;
import com.chirag.longtermbreakout.model.StockData;
import com.chirag.longtermbreakout.service.DatasetAssembler;
import com.chirag.longtermbreakout.service.IndexDataCollector;
import com.chirag.longtermbreakout.service.StockDataCollector;
import com.chirag.longtermbreakout.service.UniverseCollector;
import com.chirag.screener.common.http.HttpTransport;

import java.io.IOException;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;

/**
 * Shared deterministic fixture pipeline helpers for Phase 3 contract tests.
 */
public final class FixtureDatasetSupport {

    public static final Instant FIXED_NOW = Instant.parse("2026-12-18T15:30:00Z");
    public static final Clock FIXED_CLOCK = Clock.fixed(FIXED_NOW, ZoneOffset.UTC);
    public static final String GENERATED_AT = "2026-12-18T21:00:00";
    public static final String AS_OF_WEEK = "2026-12-11";

    private FixtureDatasetSupport() {
    }

    public static DatasetAssembler.AssembledDataset assembleFixtureDataset() throws IOException {
        IndicesConfig indicesConfig = IndicesConfigLoader.load(TestPaths.bundledIndicesConfig());
        try (HttpTransport transport = new FixtureHttpTransport(TestPaths.fixtureRoot())) {
            IndexDataCollector indexCollector = new IndexDataCollector(transport);
            IndexData benchmark = indexCollector.fetchBenchmark(indicesConfig.benchmark());
            UniverseCollector universeCollector = new UniverseCollector(
                    transport, 1, null);
            UniverseCollector.UniverseResult universe = universeCollector.collect(
                    LtbConfig.DEFAULT_SCREENER_QUERY_LINK);
            List<IndexData> indices = new ArrayList<>();
            indices.add(benchmark);
            indices.addAll(indexCollector.collectRemaining(indicesConfig, benchmark));
            DataQuality dataQuality = new DataQuality();
            List<StockData> stocks = new StockDataCollector(transport)
                    .collectAll(universe.entities(), dataQuality);
            return new DatasetAssembler().assemble(
                    indicesConfig, indices, stocks, dataQuality, FIXED_NOW);
        }
    }

    public static int runFixtureApplication(Path outputDirectory) {
        return new LongTermBreakoutApplication(FIXED_CLOCK).run(new String[]{
                "--fixtures",
                "--fixture-dir", TestPaths.fixtureRoot().toString(),
                "--indices-file", TestPaths.bundledIndicesConfig().toString(),
                "--output-dir", outputDirectory.toString()
        });
    }
}
