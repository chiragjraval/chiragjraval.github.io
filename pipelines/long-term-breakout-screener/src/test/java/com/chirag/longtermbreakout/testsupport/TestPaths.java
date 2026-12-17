package com.chirag.longtermbreakout.testsupport;

import java.nio.file.Files;
import java.nio.file.Path;

public final class TestPaths {

    private TestPaths() {
    }

    public static Path fixtureRoot() {
        Path moduleBased = Path.of("src", "test", "resources", "fixtures").toAbsolutePath().normalize();
        if (Files.isDirectory(moduleBased)) {
            return moduleBased;
        }
        Path rootBased = Path.of(
                "pipelines", "long-term-breakout-screener", "src", "test", "resources", "fixtures")
                .toAbsolutePath().normalize();
        if (Files.isDirectory(rootBased)) {
            return rootBased;
        }
        throw new IllegalStateException("Could not locate LTB test fixtures from " + Path.of("").toAbsolutePath());
    }

    public static Path bundledIndicesConfig() {
        Path moduleBased = Path.of("config", "indices.json").toAbsolutePath().normalize();
        if (Files.isRegularFile(moduleBased)) {
            return moduleBased;
        }
        Path rootBased = Path.of(
                "pipelines", "long-term-breakout-screener", "config", "indices.json")
                .toAbsolutePath().normalize();
        if (Files.isRegularFile(rootBased)) {
            return rootBased;
        }
        throw new IllegalStateException("Could not locate bundled indices.json from " + Path.of("").toAbsolutePath());
    }
}
