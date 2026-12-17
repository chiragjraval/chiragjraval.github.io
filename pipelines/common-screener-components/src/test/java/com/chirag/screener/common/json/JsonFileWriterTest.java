package com.chirag.screener.common.json;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class JsonFileWriterTest {

    @TempDir
    Path tempDirectory;

    @Test
    void createsParentDirectoriesAndWritesJson() throws Exception {
        Path target = tempDirectory.resolve("nested/details/file.json");

        JsonFileWriter.write(target, Map.of("value", 12.345));

        JsonNode parsed = new ObjectMapper().readTree(target.toFile());
        assertEquals(12.35, parsed.get("value").asDouble(), 0.001);
        try (Stream<Path> files = Files.list(target.getParent())) {
            assertEquals(List.of(target.getFileName()), files.map(Path::getFileName).toList());
        }
    }

    @Test
    void replacesExistingFileAtomically() throws Exception {
        Path target = tempDirectory.resolve("summary.json");
        Files.writeString(target, "old");

        JsonFileWriter.write(target, Map.of("value", 1));

        assertEquals("{\"value\":1}", Files.readString(target).replaceAll("\\s+", ""));
        try (Stream<Path> files = Files.list(tempDirectory)) {
            assertEquals(List.of(target.getFileName()), files.map(Path::getFileName).toList());
        }
    }

    @Test
    void serializationFailurePreservesExistingFileAndLeavesNoTempFile() throws Exception {
        Path target = tempDirectory.resolve("summary.json");
        Files.writeString(target, "original");

        assertThrows(IOException.class, () -> JsonFileWriter.write(target, Map.of("bad", Double.NaN)));

        assertEquals("original", Files.readString(target));
        try (Stream<Path> files = Files.list(tempDirectory)) {
            assertEquals(List.of(target.getFileName()), files.map(Path::getFileName).toList());
        }
    }
}
