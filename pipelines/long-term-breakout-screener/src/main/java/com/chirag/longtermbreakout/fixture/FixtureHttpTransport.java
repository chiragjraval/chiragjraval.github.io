package com.chirag.longtermbreakout.fixture;

import com.chirag.screener.common.http.HttpTransport;
import okhttp3.HttpUrl;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;

/**
 * TEST-only fixture-backed HTTP transport. Fixture layout:
 *
 * <ul>
 *   <li>{@code query/page-<n>.html} — Screener universe query pages</li>
 *   <li>{@code company/<slug>.html} — Screener company attribute pages</li>
 *   <li>{@code companies/<id>/weekly.json} — weekly stock price responses</li>
 *   <li>{@code companies/<id>/quarterly.json} — quarterly fundamentals responses</li>
 *   <li>{@code indices/<screenerCompanyId>.json} — weekly index price responses</li>
 * </ul>
 */
public final class FixtureHttpTransport implements HttpTransport {

    private static final String SAFE_SEGMENT = "[A-Za-z0-9_-]+";

    private final Path fixtureRoot;

    public FixtureHttpTransport(Path fixtureRoot) {
        this.fixtureRoot = fixtureRoot.toAbsolutePath().normalize();
    }

    @Override
    public String fetch(String url, Map<String, String> headers) throws IOException {
        HttpUrl parsed = HttpUrl.parse(url);
        if (parsed == null) {
            throw new IOException("Invalid fixture request URL: " + url);
        }
        String path = parsed.encodedPath();

        if (path.startsWith("/api/company/")) {
            String[] segments = path.split("/");
            if (segments.length > 3) {
                String companyId = requireSafeSegment(segments[3], "company id", url);
                String query = parsed.queryParameter("q");
                if (query == null) {
                    query = "";
                }
                if (query.startsWith("Index ")) {
                    return read("indices/" + companyId + ".json");
                }
                if (query.startsWith("GPM-OPM-NPM")) {
                    return read("companies/" + companyId + "/quarterly.json");
                }
                if (query.startsWith("Price-DMA")) {
                    return read("companies/" + companyId + "/weekly.json");
                }
                throw new IOException("No fixture for Screener chart query: " + url);
            }
        }

        if (path.startsWith("/company/")) {
            String[] segments = path.split("/");
            if (segments.length > 2) {
                String slug = requireSafeSegment(segments[2], "company page slug", url);
                return read("company/" + slug + ".html");
            }
        }

        if (path.startsWith("/screens/")) {
            int page = 1;
            String pageParameter = parsed.queryParameter("page");
            if (pageParameter != null && !pageParameter.isBlank()) {
                try {
                    page = Integer.parseInt(pageParameter.trim());
                } catch (NumberFormatException exception) {
                    throw new IOException("Invalid fixture query page: " + pageParameter, exception);
                }
                if (page < 1) {
                    throw new IOException("Fixture query page must be positive: " + pageParameter);
                }
            }
            return read("query/page-" + page + ".html");
        }

        throw new IOException("No fixture for GET " + url);
    }

    private static String requireSafeSegment(String value, String label, String url) throws IOException {
        if (value == null || !value.matches(SAFE_SEGMENT)) {
            throw new IOException("Invalid " + label + " in fixture URL: " + url);
        }
        return value;
    }

    private String read(String relativePath) throws IOException {
        Path fixture = fixtureRoot.resolve(relativePath).normalize();
        if (!fixture.startsWith(fixtureRoot) || !Files.isRegularFile(fixture)) {
            throw new IOException("Missing fixture: " + fixture);
        }
        return Files.readString(fixture, StandardCharsets.UTF_8);
    }
}
