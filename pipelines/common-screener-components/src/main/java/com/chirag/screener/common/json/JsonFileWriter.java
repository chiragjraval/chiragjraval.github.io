package com.chirag.screener.common.json;

import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.util.Objects;
import java.util.UUID;

/**
 * Atomic JSON file writer (write temp file then move into place).
 */
public final class JsonFileWriter {

    private JsonFileWriter() {
    }

    public static void write(Path target, Object value) throws IOException {
        write(target, ScreenerObjectMapperFactory.createPretty(), value);
    }

    public static void write(Path target, ObjectMapper mapper, Object value) throws IOException {
        Objects.requireNonNull(target, "target");
        Objects.requireNonNull(mapper, "mapper");
        Objects.requireNonNull(value, "value");

        byte[] bytes = mapper.writeValueAsBytes(value);
        Path absolute = target.toAbsolutePath().normalize();
        Path parent = absolute.getParent();
        if (parent != null) {
            Files.createDirectories(parent);
        }

        String fileName = absolute.getFileName().toString();
        Path tempFile = absolute.resolveSibling(fileName + ".tmp-" + UUID.randomUUID());
        try {
            Files.write(tempFile, bytes, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE);
            try {
                Files.move(
                        tempFile,
                        absolute,
                        StandardCopyOption.REPLACE_EXISTING,
                        StandardCopyOption.ATOMIC_MOVE);
            } catch (AtomicMoveNotSupportedException exception) {
                Files.move(tempFile, absolute, StandardCopyOption.REPLACE_EXISTING);
            }
        } catch (IOException exception) {
            Files.deleteIfExists(tempFile);
            throw exception;
        }
    }
}
