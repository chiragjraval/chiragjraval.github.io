package com.chirag.screener.common.extractor.query;

import com.chirag.screener.common.http.HttpClientUtil;
import com.chirag.screener.common.model.ScreenerEntityRef;
import com.chirag.screener.common.testsupport.TestFixtures;
import okhttp3.mockwebserver.MockResponse;
import okhttp3.mockwebserver.MockWebServer;
import okhttp3.mockwebserver.RecordedRequest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class QueryResultsExtractorTest {

    private MockWebServer server;

    @AfterEach
    void tearDown() throws IOException {
        if (server != null) {
            server.shutdown();
        }
    }

    @Test
    void fetchesMultiplePagesAndDeduplicatesCompanies() throws Exception {
        server = new MockWebServer();
        server.enqueue(new MockResponse().setBody(TestFixtures.read("fixtures/query-page-1.html")));
        server.enqueue(new MockResponse().setBody(TestFixtures.read("fixtures/query-page-2.html")));
        server.start();

        QueryResultsExtractor.QueryResults results;
        try (HttpClientUtil client = new HttpClientUtil(1, 0, 0, 0)) {
            QueryResultsExtractor extractor = new QueryResultsExtractor(client, 5);
            results = extractor.apply(server.url("/screens/123/all/").toString());
        }

        assertEquals(1234, results.totalResults().totalCompanies());
        assertEquals(2, results.totalResults().totalPages());
        assertEquals(3, results.entities().size());

        ScreenerEntityRef xyz = results.entities().get(0);
        assertEquals("2726", xyz.screenerCompanyId());
        assertEquals("XYZ", xyz.companyCode());
        assertEquals("XYZ Ltd", xyz.companyName());
        assertEquals("https://www.screener.in/company/XYZ/", xyz.companyLink());
        assertTrue(xyz.weeklyPriceUrl().contains("/api/company/2726/chart/"));
        assertTrue(xyz.quarterlyResultsUrl().contains("GPM-OPM-NPM-Quarter+Sales"));

        ScreenerEntityRef abc = results.entities().get(1);
        assertEquals("ABC", abc.companyCode());
        assertEquals("ABC & Co", abc.companyName());
        assertEquals("https://www.screener.in/company/ABC/consolidated/", abc.companyLink());

        ScreenerEntityRef def = results.entities().get(2);
        assertEquals("DEF", def.companyCode());
        assertEquals("DEF", def.screenerCompanyId());

        assertEquals(List.of("XYZ", "ABC", "DEF"), results.entitiesByCode().keySet().stream().toList());

        RecordedRequest firstRequest = server.takeRequest();
        RecordedRequest secondRequest = server.takeRequest();
        assertEquals("/screens/123/all/", firstRequest.getPath());
        assertEquals("/screens/123/all/?page=2", secondRequest.getPath());
        assertEquals(2, server.getRequestCount());
    }

    @Test
    void respectsMaxPagesLimit() throws Exception {
        server = new MockWebServer();
        server.enqueue(new MockResponse().setBody(TestFixtures.read("fixtures/query-page-1.html")));
        server.start();

        QueryResultsExtractor.QueryResults results;
        try (HttpClientUtil client = new HttpClientUtil(1, 0, 0, 0)) {
            results = new QueryResultsExtractor(client, 1).apply(server.url("/screens/123/all").toString());
        }

        assertEquals(2, results.entities().size());
        assertEquals(1, server.getRequestCount());
    }

    @Test
    void buildsPageUrlsWithOrWithoutExistingQueryString() {
        assertEquals("https://www.screener.in/screens/1/", QueryResultsExtractor.pageUrl("https://www.screener.in/screens/1/", 1));
        assertEquals("https://www.screener.in/screens/1/?page=2", QueryResultsExtractor.pageUrl("https://www.screener.in/screens/1/", 2));
        assertEquals("https://www.screener.in/screens/1/?sort=desc&page=3",
                QueryResultsExtractor.pageUrl("https://www.screener.in/screens/1/?sort=desc", 3));
    }
}
