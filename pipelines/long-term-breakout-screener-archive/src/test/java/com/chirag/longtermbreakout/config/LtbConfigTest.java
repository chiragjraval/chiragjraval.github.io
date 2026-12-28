package com.chirag.longtermbreakout.config;

import com.chirag.screener.common.context.PipelineEnvironment;
import com.chirag.screener.common.context.PipelineExecutionContext;
import org.junit.jupiter.api.Test;

import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class LtbConfigTest {

    @Test
    void requiresLiveOrExplicitFixtureMode() {
        IllegalArgumentException exception = assertThrows(
                IllegalArgumentException.class, () -> LtbConfig.parse(new String[0]));
        assertTrue(exception.getMessage().contains("--live"));
    }

    @Test
    void parsesAllCliOptions() {
        LtbConfig config = LtbConfig.parse(new String[]{
                "--live",
                "-e", "DEV",
                "--query-link", "https://www.screener.in/screens/42/custom/",
                "--indices-file", "custom/indices.json",
                "--max-pages", "7",
                "--max-entities", "25",
                "--request-delay-ms", "125",
                "--output-dir", "custom/output"
        });

        assertEquals(PipelineEnvironment.DEV, config.getEnvironment());
        assertTrue(config.isLive());
        assertFalse(config.usesFixtures());
        assertFalse(config.isConfirmProduction());
        assertFalse(config.isHelp());
        assertEquals("https://www.screener.in/screens/42/custom/", config.getScreenerQueryLink());
        assertEquals(Path.of("custom/indices.json"), config.getIndicesFile());
        assertEquals(7, config.getMaxPagesToScan());
        assertEquals(25, config.getMaxEntities());
        assertEquals(125L, config.getRequestDelayMillis());
        assertEquals(Path.of("custom/output"), config.getOutputDirectory());
    }

    @Test
    void defaultsFollowEnvironmentSafetyRules() {
        LtbConfig testConfig = LtbConfig.parse(new String[]{"--live"});
        assertEquals(PipelineEnvironment.TEST, testConfig.getEnvironment());
        assertEquals(1, testConfig.getMaxPagesToScan());
        assertNull(testConfig.getMaxEntities());
        assertEquals(LtbConfig.DEFAULT_REQUEST_DELAY_MS, testConfig.getRequestDelayMillis());
        assertEquals(Path.of("data", "long-term-breakout-screener", "test"), testConfig.getOutputDirectory());
        assertEquals(LtbConfig.DEFAULT_INDICES_FILE, testConfig.getIndicesFile());
        assertEquals(LtbConfig.DEFAULT_SCREENER_QUERY_LINK, testConfig.getScreenerQueryLink());

        LtbConfig devConfig = LtbConfig.parse(new String[]{"--live", "-e", "dev"});
        assertEquals(PipelineEnvironment.DEV, devConfig.getEnvironment());
        assertEquals(1, devConfig.getMaxPagesToScan());

        LtbConfig prodConfig = LtbConfig.parse(new String[]{
                "--live", "-e", "PROD", "--confirm-prod"});
        assertEquals(PipelineEnvironment.PROD, prodConfig.getEnvironment());
        assertTrue(prodConfig.isConfirmProduction());
        assertEquals(Integer.MAX_VALUE, prodConfig.getMaxPagesToScan());
        assertEquals(Path.of("data", "long-term-breakout-screener", "prod"), prodConfig.getOutputDirectory());
    }

    @Test
    void enforcesProductionAndFixtureSafetyGates() {
        IllegalArgumentException missingConfirm = assertThrows(
                IllegalArgumentException.class,
                () -> LtbConfig.parse(new String[]{"--live", "-e", "PROD"}));
        assertTrue(missingConfirm.getMessage().contains("--confirm-prod"));

        IllegalArgumentException prodFixtures = assertThrows(
                IllegalArgumentException.class,
                () -> LtbConfig.parse(new String[]{"--fixtures", "-e", "PROD", "--confirm-prod"}));
        assertTrue(prodFixtures.getMessage().contains("PROD requires --live"));

        IllegalArgumentException devFixtures = assertThrows(
                IllegalArgumentException.class,
                () -> LtbConfig.parse(new String[]{"--fixtures", "-e", "DEV"}));
        assertTrue(devFixtures.getMessage().contains("TEST"));

        IllegalArgumentException bothModes = assertThrows(
                IllegalArgumentException.class,
                () -> LtbConfig.parse(new String[]{"--live", "--fixtures"}));
        assertTrue(bothModes.getMessage().contains("either --live or --fixtures"));
    }

    @Test
    void fixtureModeDefaultsToTestAndFixtureDirectory() {
        LtbConfig config = LtbConfig.parse(new String[]{"--fixtures"});
        assertTrue(config.usesFixtures());
        assertFalse(config.isLive());
        assertEquals(PipelineEnvironment.TEST, config.getEnvironment());
        assertEquals(1, config.getMaxPagesToScan());
        assertEquals(LtbConfig.DEFAULT_FIXTURE_DIRECTORY, config.getFixtureDirectory());
    }

    @Test
    void helpSkipsSafetyGatesAndDocumentsOptions() {
        LtbConfig config = LtbConfig.parse(new String[]{"--help"});
        assertTrue(config.isHelp());
        String usage = LtbConfig.usage();
        assertTrue(usage.contains("--live"));
        assertTrue(usage.contains("--confirm-prod"));
        assertTrue(usage.contains("--max-pages"));
        assertTrue(usage.contains("--request-delay-ms"));
        assertTrue(usage.contains("--fixture-dir"));
    }

    @Test
    void rejectsInvalidArguments() {
        assertThrows(IllegalArgumentException.class, () -> LtbConfig.parse(new String[]{"--live", "--unknown"}));
        assertThrows(IllegalArgumentException.class, () -> LtbConfig.parse(new String[]{"--live", "-e"}));
        assertThrows(IllegalArgumentException.class, () -> LtbConfig.parse(new String[]{"--live", "-e", "STAGING"}));
        assertThrows(IllegalArgumentException.class, () -> LtbConfig.parse(new String[]{"--live", "--max-pages", "0"}));
        assertThrows(IllegalArgumentException.class, () -> LtbConfig.parse(new String[]{"--live", "--max-pages", "abc"}));
        assertThrows(IllegalArgumentException.class, () -> LtbConfig.parse(new String[]{"--live", "--max-entities", "0"}));
        assertThrows(IllegalArgumentException.class, () -> LtbConfig.parse(new String[]{"--live", "--request-delay-ms", "-1"}));
        assertThrows(IllegalArgumentException.class, () -> LtbConfig.parse(new String[]{"--live", "--query-link", " "}));
        assertThrows(IllegalArgumentException.class, () -> LtbConfig.parse(new String[]{"--live", "--indices-file", " "}));
    }

    @Test
    void convertsToCommonExecutionContext() {
        LtbConfig config = LtbConfig.parse(new String[]{
                "--fixtures", "--max-pages", "2", "--max-entities", "5", "--request-delay-ms", "10"});

        PipelineExecutionContext context = config.toExecutionContext();
        assertEquals(PipelineEnvironment.TEST, context.getEnvironment());
        assertEquals(2, context.getMaxPagesToScan());
        assertEquals(5, context.getMaxEntities());
        assertEquals(10L, context.getRequestDelayMillis());
        assertEquals(config.getOutputDirectory(), context.getOutputDirectory());
        assertEquals(config.getIndicesFile(), context.getIndicesFile());
        assertEquals(config.getFixtureDirectory(), context.getFixtureDirectory());
        assertFalse(context.isProduction());
    }
}
