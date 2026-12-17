package com.chirag.longtermbreakout.output;

import com.chirag.longtermbreakout.model.IndexDetailDocument;
import com.chirag.longtermbreakout.model.StockDetailDocument;
import com.chirag.longtermbreakout.service.DatasetAssembler;
import com.chirag.screener.common.json.JsonFileWriter;
import com.chirag.screener.common.json.ScreenerObjectMapperFactory;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

/**
 * Writes the assembled LTB dataset atomically and removes stale detail files
 * that are no longer part of the current run.
 */
public final class LtbJsonOutputService {

    private final ObjectMapper mapper;

    public LtbJsonOutputService() {
        this(ScreenerObjectMapperFactory.createPretty());
    }

    public LtbJsonOutputService(ObjectMapper mapper) {
        this.mapper = Objects.requireNonNull(mapper, "mapper");
    }

    public void write(Path outputDirectory, DatasetAssembler.AssembledDataset dataset) throws IOException {
        Objects.requireNonNull(outputDirectory, "outputDirectory");
        Objects.requireNonNull(dataset, "dataset");

        Path root = outputDirectory.toAbsolutePath().normalize();
        Path stocksDirectory = root.resolve("details").resolve("stocks");
        Path indicesDirectory = root.resolve("details").resolve("indices");
        Files.createDirectories(stocksDirectory);
        Files.createDirectories(indicesDirectory);

        Set<String> expectedStockFiles = new HashSet<>();
        for (Map.Entry<String, StockDetailDocument> entry : dataset.stockDetails().entrySet()) {
            String fileName = entry.getKey() + ".json";
            expectedStockFiles.add(fileName);
            JsonFileWriter.write(stocksDirectory.resolve(fileName), mapper, entry.getValue());
        }

        Set<String> expectedIndexFiles = new HashSet<>();
        for (Map.Entry<String, IndexDetailDocument> entry : dataset.indexDetails().entrySet()) {
            String fileName = entry.getKey() + ".json";
            expectedIndexFiles.add(fileName);
            JsonFileWriter.write(indicesDirectory.resolve(fileName), mapper, entry.getValue());
        }

        cleanStaleFiles(stocksDirectory, expectedStockFiles);
        cleanStaleFiles(indicesDirectory, expectedIndexFiles);

        JsonFileWriter.write(root.resolve("breakouts.json"), mapper, dataset.breakouts());
        JsonFileWriter.write(root.resolve("summary.json"), mapper, dataset.summary());
    }

    private static void cleanStaleFiles(Path directory, Set<String> expectedFileNames) throws IOException {
        if (!Files.isDirectory(directory)) {
            return;
        }
        try (var stream = Files.list(directory)) {
            for (Path path : stream.toList()) {
                if (Files.isRegularFile(path) && !expectedFileNames.contains(path.getFileName().toString())) {
                    Files.delete(path);
                }
            }
        }
    }
}
