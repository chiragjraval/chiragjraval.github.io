package com.chirag.longtermbreakout.output;

import com.chirag.longtermbreakout.service.DatasetAssembler;
import com.chirag.longtermbreakout.testsupport.FixtureDatasetSupport;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class LtbJsonOutputServiceTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    @TempDir
    Path tempDirectory;

    @Test
    void writesAtomicContractsAndRemovesStaleDetailFiles() throws Exception {
        DatasetAssembler.AssembledDataset dataset = FixtureDatasetSupport.assembleFixtureDataset();
        Path root = tempDirectory.resolve("output");
        Path staleStock = root.resolve("details/stocks/12345.json");
        Path staleIndex = root.resolve("details/indices/old-index.json");
        Files.createDirectories(staleStock.getParent());
        Files.createDirectories(staleIndex.getParent());
        Files.writeString(staleStock, "{}");
        Files.writeString(staleIndex, "{}");

        new LtbJsonOutputService().write(root, dataset);

        Path summaryPath = root.resolve("summary.json");
        Path breakoutsPath = root.resolve("breakouts.json");
        assertTrue(Files.isRegularFile(summaryPath));
        assertTrue(Files.isRegularFile(breakoutsPath));
        assertTrue(Files.isRegularFile(root.resolve("details/stocks/2726.json")));
        assertTrue(Files.isRegularFile(root.resolve("details/stocks/100.json")));
        assertTrue(Files.isRegularFile(root.resolve("details/indices/nifty-50.json")));
        assertTrue(Files.isRegularFile(root.resolve("details/indices/nifty-500.json")));
        assertFalse(Files.exists(staleStock));
        assertFalse(Files.exists(staleIndex));

        JsonNode summary = MAPPER.readTree(summaryPath.toFile());
        JsonNode breakouts = MAPPER.readTree(breakoutsPath.toFile());
        JsonNode stockDetail = MAPPER.readTree(root.resolve("details/stocks/2726.json").toFile());
        assertEquals(3, summary.get("schemaVersion").asInt());
        assertEquals(FixtureDatasetSupport.GENERATED_AT, summary.get("generatedAt").asText());
        assertEquals(3, breakouts.get("schemaVersion").asInt());
        assertEquals(3, breakouts.get("breakouts").size());
        assertEquals(3, stockDetail.get("schemaVersion").asInt());

        try (var stream = Files.walk(root)) {
            assertTrue(stream.filter(Files::isRegularFile)
                    .noneMatch(path -> path.getFileName().toString().contains(".tmp-")));
        }
    }
}
