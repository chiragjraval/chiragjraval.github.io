package com.chirag.longtermbreakout.config;

import com.chirag.longtermbreakout.testsupport.TestPaths;
import com.chirag.screener.common.model.IndexDefinition;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class IndicesConfigLoaderTest {

    @TempDir
    Path tempDirectory;

    @Test
    void loadsBundledConfigWithBenchmarkAndInitialIndices() throws Exception {
        IndicesConfig config = IndicesConfigLoader.load(TestPaths.bundledIndicesConfig());

        assertEquals("nifty-500", config.momentumBenchmarkId());
        assertEquals("nifty-500", config.benchmark().id());
        assertEquals(22, config.indices().size());
        assertEquals(
                List.of(
                        "nifty-50",
                        "nifty-500",
                        "nifty-midcap-150",
                        "nifty-smallcap-250",
                        "nifty-bank",
                        "nifty-private-bank",
                        "nifty-psu-bank",
                        "nifty-financial-services",
                        "nifty-financial-services-25-50",
                        "nifty-pharma",
                        "nifty-healthcare",
                        "nifty-fmcg",
                        "nifty-consumer-durables",
                        "nifty-auto",
                        "nifty-metal",
                        "nifty-chemicals",
                        "nifty-cement",
                        "nifty-oil-and-gas",
                        "nifty-it",
                        "nifty-media",
                        "nifty-realty",
                        "nifty-reits-and-realty"),
                config.indices().stream().map(IndexDefinition::id).toList());
        IndexDefinition benchmark = config.benchmark();
        assertEquals("NIFTY 500", benchmark.name());
        assertEquals("1272615", benchmark.screenerCompanyId());
        assertEquals("CNX500", benchmark.companyPageSlug());
        assertEquals("https://www.screener.in/company/CNX500/", benchmark.refererUrl());
        assertTrue(benchmark.indexPriceUrl().contains("/api/company/1272615/chart/"));
        assertTrue(benchmark.indexPriceUrl().contains("consolidated=true"));
        assertTrue(benchmark.indexPriceUrl().contains("Index%20Price-Index%20DMA50-Index%20DMA200"));
    }

    @Test
    void acceptsNumericScreenerCompanyId() throws Exception {
        Path file = writeConfig("""
                {
                  "momentumBenchmarkId": "nifty-50",
                  "indices": [
                    {"id":"nifty-50","name":"NIFTY 50","screenerCompanyId":1272594,"companyPageSlug":"NIFTY"}
                  ]
                }
                """);

        IndicesConfig config = IndicesConfigLoader.load(file);

        assertEquals("1272594", config.benchmark().screenerCompanyId());
    }

    @Test
    void rejectsMissingOrInvalidJsonFiles() throws Exception {
        assertThrows(IOException.class, () -> IndicesConfigLoader.load(tempDirectory.resolve("missing.json")));

        Path invalidJson = tempDirectory.resolve("invalid.json");
        Files.writeString(invalidJson, "{not-json");
        assertThrows(IOException.class, () -> IndicesConfigLoader.load(invalidJson));

        Path nonObject = tempDirectory.resolve("array.json");
        Files.writeString(nonObject, "[]");
        assertThrows(IllegalArgumentException.class, () -> IndicesConfigLoader.load(nonObject));
    }

    @Test
    void rejectsInvalidSchemaOrBenchmarkReference() throws Exception {
        assertThrows(IllegalArgumentException.class, () -> IndicesConfigLoader.load(writeConfig("""
                {"momentumBenchmarkId":"nifty-500","indices":[]}
                """)));
        assertThrows(IllegalArgumentException.class, () -> IndicesConfigLoader.load(writeConfig("""
                {"momentumBenchmarkId":"missing","indices":[
                  {"id":"nifty-50","name":"NIFTY 50","screenerCompanyId":"1272594","companyPageSlug":"NIFTY"}
                ]}
                """)));
        assertThrows(IllegalArgumentException.class, () -> IndicesConfigLoader.load(writeConfig("""
                {"momentumBenchmarkId":"nifty-50","indices":[
                  {"id":"nifty-50","name":"NIFTY 50","screenerCompanyId":"1272594","companyPageSlug":"NIFTY"},
                  {"id":"nifty-50","name":"Duplicate","screenerCompanyId":"2","companyPageSlug":"DUP"}
                ]}
                """)));
        assertThrows(IllegalArgumentException.class, () -> IndicesConfigLoader.load(writeConfig("""
                {"indices":[
                  {"id":"nifty-50","name":"NIFTY 50","screenerCompanyId":"1272594","companyPageSlug":"NIFTY"}
                ]}
                """)));
        assertThrows(IllegalArgumentException.class, () -> IndicesConfigLoader.load(writeConfig("""
                {"momentumBenchmarkId":"nifty-50","indices":[
                  {"id":"nifty-50","name":" ","screenerCompanyId":"1272594","companyPageSlug":"NIFTY"}
                ]}
                """)));
        assertThrows(IllegalArgumentException.class, () -> IndicesConfigLoader.load(writeConfig("""
                {"momentumBenchmarkId":"nifty-50","indices":[
                  {"id":"nifty-50","name":"NIFTY 50","screenerCompanyId":"","companyPageSlug":"NIFTY"}
                ]}
                """)));
    }

    private Path writeConfig(String content) throws IOException {
        Path file = Files.createTempFile(tempDirectory, "indices-", ".json");
        Files.writeString(file, content);
        return file;
    }
}
