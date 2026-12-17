package com.chirag.screener.common.extractor.company;

import com.chirag.screener.common.http.HttpClientUtil;
import com.chirag.screener.common.model.CompanyAttributes;
import com.chirag.screener.common.model.ScreenerEntityRef;
import com.chirag.screener.common.testsupport.TestFixtures;
import org.jsoup.Jsoup;
import org.junit.jupiter.api.Test;

import java.util.OptionalDouble;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class CompanyAttributesExtractorTest {

    private static final ScreenerEntityRef VENUS = new ScreenerEntityRef(
            "1286108", "VENUSPIPES", "Venus Pipes & Tubes Ltd", "/company/VENUSPIPES/");

    @Test
    void extractsMarketCapPeAndDescriptionFromCompanyPage() throws Exception {
        String html = TestFixtures.read("fixtures/company-page.html");
        try (HttpClientUtil client = new HttpClientUtil(1, 0, 0, 0)) {
            CompanyAttributes attributes = new CompanyAttributesExtractor(client).parse(VENUS, html);

            assertEquals("VENUSPIPES", attributes.companyCode());
            assertEquals("Venus Pipes & Tubes Ltd", attributes.companyName());
            assertEquals(2678.0, attributes.marketCap(), 0.001);
            assertEquals(28.9, attributes.peRatio(), 0.001);
            assertTrue(attributes.description().startsWith("Venus Pipes & Tubes Limited"));
        }
    }

    @Test
    void numericExtractorReturnsEmptyForMissingOrNonNumericValues() {
        var document = Jsoup.parse("""
                <ul>
                  <li><span class="name">Market Cap</span><span class="nowrap value">?</span></li>
                  <li><span class="name">Stock P/E</span><span class="nowrap value"><span class="number">18.4</span></span></li>
                </ul>
                """);
        CompanyNumericAttributeExtractor extractor = new CompanyNumericAttributeExtractor();

        assertTrue(extractor.apply(document, "Market Cap").isEmpty());
        OptionalDouble pe = extractor.apply(document, "Stock P/E");
        assertTrue(pe.isPresent());
        assertEquals(18.4, pe.getAsDouble(), 0.001);
    }

    @Test
    void returnsNullAttributesWhenFieldsAreMissing() {
        ScreenerEntityRef entity = new ScreenerEntityRef("1", "MISSING", "Missing Ltd", "/company/MISSING/");
        try (HttpClientUtil client = new HttpClientUtil(1, 0, 0, 0)) {
            CompanyAttributes attributes = new CompanyAttributesExtractor(client).parse(
                    entity, "<html><body><p>tiny</p></body></html>");
            assertNull(attributes.marketCap());
            assertNull(attributes.peRatio());
            assertEquals("", attributes.description());
        }
    }
}
