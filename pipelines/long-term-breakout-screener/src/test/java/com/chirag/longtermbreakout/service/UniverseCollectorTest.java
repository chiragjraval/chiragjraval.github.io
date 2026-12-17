package com.chirag.longtermbreakout.service;

import com.chirag.longtermbreakout.fixture.FixtureHttpTransport;
import com.chirag.longtermbreakout.testsupport.TestPaths;
import com.chirag.screener.common.http.HttpTransport;
import com.chirag.screener.common.model.ScreenerEntityRef;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class UniverseCollectorTest {

    private static final String QUERY_URL = "https://www.screener.in/screens/4162096/all-companies/";

    @Test
    void collectsPagesAndSortsEntitiesByScreenerId() {
        HttpTransport transport = new FixtureHttpTransport(TestPaths.fixtureRoot());
        UniverseCollector collector = new UniverseCollector(transport, 5, null);

        UniverseCollector.UniverseResult result = collector.collect(QUERY_URL);

        assertEquals(3, result.totalResults().totalCompanies());
        assertEquals(2, result.totalResults().totalPages());
        assertEquals(3, result.entities().size());
        assertEquals(
                List.of("100", "300", "2726"),
                result.entities().stream().map(ScreenerEntityRef::screenerCompanyId).toList());
        assertEquals(
                List.of("ABC", "DEF", "XYZ"),
                result.entities().stream().map(ScreenerEntityRef::companyCode).toList());
        assertEquals("XYZ Ltd", result.entities().get(2).companyName());
    }

    @Test
    void appliesMaxPagesAndMaxEntitiesBounds() {
        HttpTransport transport = new FixtureHttpTransport(TestPaths.fixtureRoot());

        UniverseCollector.UniverseResult pageLimited = new UniverseCollector(transport, 1, null)
                .collect(QUERY_URL);
        assertEquals(List.of("100", "2726"),
                pageLimited.entities().stream().map(ScreenerEntityRef::screenerCompanyId).toList());

        UniverseCollector.UniverseResult entityLimited = new UniverseCollector(transport, 5, 2)
                .collect(QUERY_URL);
        assertEquals(List.of("100", "300"),
                entityLimited.entities().stream().map(ScreenerEntityRef::screenerCompanyId).toList());
    }

    @Test
    void failsFastWhenUniverseQueryReturnsZeroEntities() {
        HttpTransport emptyTransport = (url, headers) -> """
                <html><body>
                <div>0 results found: Showing page 1 of 1</div>
                <table><tbody></tbody></table>
                </body></html>
                """;

        IllegalStateException exception = assertThrows(
                IllegalStateException.class,
                () -> new UniverseCollector(emptyTransport, 1, null).collect(QUERY_URL));
        assertTrue(exception.getMessage().contains("zero companies"));
    }

    @Test
    void rejectsInvalidConstructorArguments() {
        HttpTransport transport = (url, headers) -> Map.of().toString();
        assertThrows(IllegalArgumentException.class, () -> new UniverseCollector(transport, 0, null));
        assertThrows(IllegalArgumentException.class, () -> new UniverseCollector(transport, 1, 0));
    }
}
