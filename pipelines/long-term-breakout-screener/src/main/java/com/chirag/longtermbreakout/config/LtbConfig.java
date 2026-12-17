package com.chirag.longtermbreakout.config;

import com.chirag.screener.common.context.PipelineEnvironment;
import com.chirag.screener.common.context.PipelineExecutionContext;

import java.nio.file.Path;
import java.util.List;
import java.util.Locale;
import java.util.Objects;

/**
 * Long-term breakout pipeline constants and validated CLI configuration.
 */
public final class LtbConfig {

    public static final int EMA_PERIOD = 50;
    public static final int SUPERTREND_ATR_PERIOD = 10;
    public static final double SUPERTREND_MULTIPLIER = 3.0;
    public static final int PEAK_NEIGHBOR_WEEKS = 5;
    public static final int LONG_TERM_MIN_WEEKS = 50;
    public static final List<Integer> MOMENTUM_WINDOWS = List.of(13, 26, 52);
    public static final int RELATIVE_MOMENTUM_WINDOW = 26;
    public static final String DEFAULT_MOMENTUM_BENCHMARK_ID = "nifty-500";

    public static final String DEFAULT_SCREENER_QUERY_LINK =
            "https://www.screener.in/screens/4162096/all-companies/";
    public static final Path DEFAULT_INDICES_FILE =
            Path.of("pipelines", "long-term-breakout-screener", "config", "indices.json");
    public static final Path DEFAULT_FIXTURE_DIRECTORY =
            Path.of("pipelines", "long-term-breakout-screener", "src", "test", "resources", "fixtures");
    public static final long DEFAULT_REQUEST_DELAY_MS = 300L;
    public static final String DATA_ROOT = "data/long-term-breakout-screener";

    private final PipelineEnvironment environment;
    private final boolean live;
    private final boolean confirmProduction;
    private final boolean fixtures;
    private final boolean help;
    private final String screenerQueryLink;
    private final Path indicesFile;
    private final int maxPagesToScan;
    private final Integer maxEntities;
    private final long requestDelayMillis;
    private final Path outputDirectory;
    private final Path fixtureDirectory;

    private LtbConfig(
            PipelineEnvironment environment,
            boolean live,
            boolean confirmProduction,
            boolean fixtures,
            boolean help,
            String screenerQueryLink,
            Path indicesFile,
            int maxPagesToScan,
            Integer maxEntities,
            long requestDelayMillis,
            Path outputDirectory,
            Path fixtureDirectory) {
        this.environment = environment;
        this.live = live;
        this.confirmProduction = confirmProduction;
        this.fixtures = fixtures;
        this.help = help;
        this.screenerQueryLink = screenerQueryLink;
        this.indicesFile = indicesFile;
        this.maxPagesToScan = maxPagesToScan;
        this.maxEntities = maxEntities;
        this.requestDelayMillis = requestDelayMillis;
        this.outputDirectory = outputDirectory;
        this.fixtureDirectory = fixtureDirectory;
    }

    public static LtbConfig parse(String[] args) {
        Objects.requireNonNull(args, "args");
        PipelineEnvironment environment = PipelineEnvironment.TEST;
        boolean live = false;
        boolean confirmProduction = false;
        boolean fixtures = false;
        boolean help = false;
        String screenerQueryLink = DEFAULT_SCREENER_QUERY_LINK;
        Path indicesFile = DEFAULT_INDICES_FILE;
        boolean maxPagesSpecified = false;
        int maxPagesToScan = 1;
        Integer maxEntities = null;
        long requestDelayMillis = DEFAULT_REQUEST_DELAY_MS;
        Path outputDirectory = null;
        Path fixtureDirectory = null;

        for (int index = 0; index < args.length; index++) {
            String option = args[index];
            switch (option) {
                case "-e", "--environment" -> {
                    String value = requireValue(args, index + 1, option);
                    index++;
                    environment = PipelineEnvironment.parse(value);
                }
                case "--live" -> live = true;
                case "--fixtures" -> fixtures = true;
                case "--confirm-prod" -> confirmProduction = true;
                case "--query-link" -> {
                    screenerQueryLink = requireNonBlank(requireValue(args, index + 1, option), option);
                    index++;
                }
                case "--indices-file" -> {
                    indicesFile = Path.of(requireNonBlank(requireValue(args, index + 1, option), option));
                    index++;
                }
                case "--max-pages" -> {
                    maxPagesToScan = parsePositiveInt(requireValue(args, index + 1, option), option);
                    maxPagesSpecified = true;
                    index++;
                }
                case "--max-entities" -> {
                    maxEntities = parsePositiveInt(requireValue(args, index + 1, option), option);
                    index++;
                }
                case "--request-delay-ms" -> {
                    requestDelayMillis = parseNonNegativeLong(requireValue(args, index + 1, option), option);
                    index++;
                }
                case "--output-dir" -> {
                    outputDirectory = Path.of(requireNonBlank(requireValue(args, index + 1, option), option));
                    index++;
                }
                case "--fixture-dir" -> {
                    fixtureDirectory = Path.of(requireNonBlank(requireValue(args, index + 1, option), option));
                    index++;
                }
                case "-h", "--help" -> help = true;
                default -> throw new IllegalArgumentException("Unknown option: " + option);
            }
        }

        if (!maxPagesSpecified) {
            maxPagesToScan = environment.isProduction() ? Integer.MAX_VALUE : 1;
        }
        if (outputDirectory == null) {
            outputDirectory = defaultOutputDirectory(environment);
        }
        if (fixtures && fixtureDirectory == null) {
            fixtureDirectory = DEFAULT_FIXTURE_DIRECTORY;
        }

        if (!help) {
            if (live && fixtures) {
                throw new IllegalArgumentException("Use either --live or --fixtures, not both");
            }
            if (!live && !fixtures) {
                throw new IllegalArgumentException(
                        "--live is required for Screener network requests (or use --fixtures for TEST-only fixture mode); "
                                + "run with --help for usage");
            }
            if (environment.isProduction()) {
                if (!live) {
                    throw new IllegalArgumentException("PROD requires --live");
                }
                if (!confirmProduction) {
                    throw new IllegalArgumentException(
                            "Production output requires --confirm-prod; this does not authorize publishing.");
                }
            }
            if (fixtures && environment != PipelineEnvironment.TEST) {
                throw new IllegalArgumentException("Fixtures can only be written to the TEST environment");
            }
        }

        return new LtbConfig(
                environment,
                live,
                confirmProduction,
                fixtures,
                help,
                screenerQueryLink,
                indicesFile,
                maxPagesToScan,
                maxEntities,
                requestDelayMillis,
                outputDirectory,
                fixtureDirectory);
    }

    public static Path defaultOutputDirectory(PipelineEnvironment environment) {
        return Path.of("data", "long-term-breakout-screener", environment.name().toLowerCase(Locale.ROOT));
    }

    public PipelineExecutionContext toExecutionContext() {
        return PipelineExecutionContext.builder()
                .environment(environment)
                .screenerQueryLink(screenerQueryLink)
                .maxPagesToScan(maxPagesToScan)
                .maxEntities(maxEntities)
                .outputDirectory(outputDirectory)
                .requestDelayMillis(requestDelayMillis)
                .indicesFile(indicesFile)
                .fixtureDirectory(fixtures ? fixtureDirectory : null)
                .build();
    }

    public static String usage() {
        return """
                Usage: LongTermBreakoutApplication --live|--fixtures [-e TEST|DEV|PROD]
                       [--confirm-prod] [--query-link URL] [--indices-file PATH]
                       [--max-pages N] [--max-entities N] [--request-delay-ms MS]
                       [--output-dir PATH] [--fixture-dir PATH] [--help]

                  --live              Fetch live Screener data (required for network requests)
                  --fixtures          Use TEST-only fixture data (requires --fixture-dir or default)
                  -e, --environment   TEST (default), DEV, or PROD
                  --confirm-prod      Required with -e PROD (does not deploy/publish)
                  --query-link        Screener universe query URL
                  --indices-file      Path to indices.json
                  --max-pages N       Max Screener universe pages to fetch
                                      (default: 1 for TEST/DEV, unlimited for PROD)
                  --max-entities N    Optional cap on stock entities after sorting
                  --request-delay-ms  Delay between Screener requests (default: 300)
                  --output-dir        Output directory (default: data/long-term-breakout-screener/<env>)
                  --fixture-dir       Fixture root for --fixtures mode
                  -h, --help          Show this help

                Local live example (install modules first; exec:java must run only on the app module):
                  mvn -B -pl pipelines/long-term-breakout-screener -am install -DskipTests
                  mvn -B -pl pipelines/long-term-breakout-screener exec:java \\
                    -Dexec.args="--live -e TEST --max-pages 1"
                """;
    }

    public PipelineEnvironment getEnvironment() {
        return environment;
    }

    public boolean isLive() {
        return live;
    }

    public boolean isConfirmProduction() {
        return confirmProduction;
    }

    public boolean usesFixtures() {
        return fixtures;
    }

    public boolean isHelp() {
        return help;
    }

    public String getScreenerQueryLink() {
        return screenerQueryLink;
    }

    public Path getIndicesFile() {
        return indicesFile;
    }

    public int getMaxPagesToScan() {
        return maxPagesToScan;
    }

    public Integer getMaxEntities() {
        return maxEntities;
    }

    public long getRequestDelayMillis() {
        return requestDelayMillis;
    }

    public Path getOutputDirectory() {
        return outputDirectory;
    }

    public Path getFixtureDirectory() {
        return fixtureDirectory;
    }

    private static String requireValue(String[] args, int index, String option) {
        if (index >= args.length) {
            throw new IllegalArgumentException("Missing value for " + option);
        }
        return args[index];
    }

    private static String requireNonBlank(String value, String option) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException(option + " must not be blank");
        }
        return value.trim();
    }

    private static int parsePositiveInt(String value, String option) {
        try {
            int parsed = Integer.parseInt(value.trim());
            if (parsed < 1) {
                throw new IllegalArgumentException(option + " must be a positive integer");
            }
            return parsed;
        } catch (NumberFormatException exception) {
            throw new IllegalArgumentException(option + " must be a positive integer", exception);
        }
    }

    private static long parseNonNegativeLong(String value, String option) {
        try {
            long parsed = Long.parseLong(value.trim());
            if (parsed < 0) {
                throw new IllegalArgumentException(option + " must be non-negative");
            }
            return parsed;
        } catch (NumberFormatException exception) {
            throw new IllegalArgumentException(option + " must be a non-negative integer", exception);
        }
    }
}
