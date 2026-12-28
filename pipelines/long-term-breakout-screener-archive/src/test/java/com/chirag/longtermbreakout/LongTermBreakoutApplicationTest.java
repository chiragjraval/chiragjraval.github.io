package com.chirag.longtermbreakout;

import com.chirag.longtermbreakout.testsupport.TestPaths;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertEquals;

class LongTermBreakoutApplicationTest {

    @TempDir
    Path tempDirectory;

    @Test
    void helpReturnsZero() {
        assertEquals(0, new LongTermBreakoutApplication().run(new String[]{"--help"}));
    }

    @Test
    void missingLiveOrFixtureModeReturnsCliError() {
        assertEquals(2, new LongTermBreakoutApplication().run(new String[0]));
    }

    @Test
    void invalidOptionReturnsCliError() {
        assertEquals(2, new LongTermBreakoutApplication().run(new String[]{"--live", "--unknown"}));
    }

    @Test
    void productionWithoutConfirmReturnsCliErrorBeforeAnyRequest() {
        assertEquals(2, new LongTermBreakoutApplication().run(new String[]{"--live", "-e", "PROD"}));
    }

    @Test
    void fixturePipelineRunsEndToEndWithoutNetwork() {
        int exitCode = new LongTermBreakoutApplication().run(new String[]{
                "--fixtures",
                "--fixture-dir", TestPaths.fixtureRoot().toString(),
                "--indices-file", TestPaths.bundledIndicesConfig().toString(),
                "--output-dir", tempDirectory.resolve("out").toString()
        });

        assertEquals(0, exitCode);
    }
}
