package com.chirag.longtermbreakout.fixture;

import com.chirag.longtermbreakout.testsupport.TestPaths;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class FixtureHttpTransportTest {

    private final FixtureHttpTransport transport = new FixtureHttpTransport(TestPaths.fixtureRoot());

    @Test
    void mapsScreenerUrlsToFixtureFiles() throws Exception {
        assertTrue(fetch("https://www.screener.in/screens/4162096/all-companies/").contains("3 results found"));
        assertTrue(fetch("https://www.screener.in/screens/4162096/all-companies/?page=2").contains("DEF Industries"));
        assertTrue(fetch("https://www.screener.in/company/XYZ/").contains("XYZ Ltd"));
        assertTrue(fetch("https://www.screener.in/api/company/2726/chart/?q=Price-DMA50-DMA200-Volume&days=10000&consolidated=true")
                .contains("\"is_weekly\""));
        assertTrue(fetch("https://www.screener.in/api/company/2726/chart/?q=GPM-OPM-NPM-Quarter+Sales&days=10000&consolidated=true")
                .contains("Quarter Sales"));
        assertTrue(fetch("https://www.screener.in/api/company/1272615/chart/?q=Index%20Price-Index%20DMA50-Index%20DMA200&days=10000&consolidated=true")
                .contains("Index Price"));
    }

    @Test
    void failsClearlyForMissingOrInvalidFixtures() {
        assertTrue(assertThrows(
                IOException.class,
                () -> fetch("https://www.screener.in/company/MISSING/")).getMessage().contains("Missing fixture"));
        assertTrue(assertThrows(
                IOException.class,
                () -> fetch("https://www.screener.in/api/company/999999/chart/?q=Price-DMA50-DMA200-Volume"))
                .getMessage().contains("Missing fixture"));
        assertThrows(IOException.class, () -> fetch("https://www.screener.in/unknown"));
        assertThrows(IOException.class, () -> fetch("https://www.screener.in/screens/1/?page=0"));
        assertThrows(IOException.class, () -> fetch("https://www.screener.in/screens/1/?page=abc"));
        assertThrows(IOException.class, () -> fetch("not a url"));
        assertThrows(IOException.class, () -> fetch("https://www.screener.in/api/company/2726/chart/?q=Unknown-Query"));
    }

    private String fetch(String url) throws IOException {
        return transport.fetch(url, Map.of());
    }
}
