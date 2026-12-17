package com.chirag.longtermbreakout.service;

import com.chirag.longtermbreakout.config.IndicesConfig;
import com.chirag.longtermbreakout.config.IndicesConfigLoader;
import com.chirag.longtermbreakout.fixture.FixtureHttpTransport;
import com.chirag.longtermbreakout.model.IndexData;
import com.chirag.longtermbreakout.testsupport.TestPaths;
import com.chirag.screener.common.http.HttpTransport;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class IndexDataCollectorTest {

    @TempDir
    Path tempDirectory;

    @Test
    void collectsBenchmarkAndRemainingIndicesWithExpectedHeaders() throws Exception {
        IndicesConfig config = IndicesConfigLoader.load(TestPaths.bundledIndicesConfig());
        CapturingTransport transport = new CapturingTransport(
                new FixtureHttpTransport(TestPaths.fixtureRoot()));

        List<IndexData> indices = new IndexDataCollector(transport).collectAll(config);

        assertEquals(4, indices.size());
        assertEquals("nifty-500", indices.get(0).definition().id());
        assertEquals(
                List.of("nifty-500", "nifty-50", "nifty-midcap-150", "nifty-smallcap-250"),
                indices.stream().map(index -> index.definition().id()).toList());
        assertEquals(140, indices.get(0).weeklyPoints().size());
        assertEquals("2024-04-12", indices.get(0).weeklyPoints().get(0).date().toString());
        assertEquals("2026-12-11", indices.get(0).weeklyPoints().get(139).date().toString());
        assertEquals(1704.72, indices.get(0).weeklyPoints().get(139).price(), 0.01);

        Map<String, String> benchmarkHeaders = transport.headersByUrl.get(config.benchmark().indexPriceUrl());
        assertEquals("https://www.screener.in/company/CNX500/", benchmarkHeaders.get("Referer"));
        assertEquals("XMLHttpRequest", benchmarkHeaders.get("X-Requested-With"));
        assertTrue(benchmarkHeaders.get("Accept").contains("application/json"));
    }

    @Test
    void benchmarkFailureFailsFast() throws Exception {
        HttpTransport offline = (url, headers) -> {
            throw new IOException("offline for " + url);
        };
        IndicesConfig config = IndicesConfigLoader.load(TestPaths.bundledIndicesConfig());

        IllegalStateException exception = assertThrows(
                IllegalStateException.class,
                () -> new IndexDataCollector(offline).collectAll(config));
        assertTrue(exception.getMessage().contains("momentum benchmark index 'nifty-500'"));
        assertTrue(exception.getCause() instanceof IOException);
    }

    @Test
    void nonBenchmarkFailureIsSkipped() throws Exception {
        Path configFile = tempDirectory.resolve("indices.json");
        Files.writeString(configFile, """
                {
                  "momentumBenchmarkId": "nifty-500",
                  "indices": [
                    {"id":"nifty-500","name":"NIFTY 500","screenerCompanyId":"1272615","companyPageSlug":"CNX500"},
                    {"id":"broken-index","name":"Broken Index","screenerCompanyId":"999999","companyPageSlug":"BROKEN"}
                  ]
                }
                """);
        IndicesConfig config = IndicesConfigLoader.load(configFile);

        List<IndexData> indices = new IndexDataCollector(
                new FixtureHttpTransport(TestPaths.fixtureRoot())).collectAll(config);

        assertEquals(1, indices.size());
        assertEquals("nifty-500", indices.get(0).definition().id());
    }

    private static final class CapturingTransport implements HttpTransport {
        private final HttpTransport delegate;
        private final Map<String, Map<String, String>> headersByUrl = new HashMap<>();

        private CapturingTransport(HttpTransport delegate) {
            this.delegate = delegate;
        }

        @Override
        public String fetch(String url, Map<String, String> headers) throws IOException {
            headersByUrl.put(url, Map.copyOf(headers));
            return delegate.fetch(url, headers);
        }
    }
}
