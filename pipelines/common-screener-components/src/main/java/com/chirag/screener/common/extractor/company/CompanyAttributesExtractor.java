package com.chirag.screener.common.extractor.company;

import com.chirag.screener.common.http.HttpClientUtil;
import com.chirag.screener.common.model.CompanyAttributes;
import com.chirag.screener.common.model.ScreenerEntityRef;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;

import java.io.IOException;
import java.util.Objects;
import java.util.OptionalDouble;

/**
 * Fetches a Screener company page and extracts market cap, P/E and description.
 */
public class CompanyAttributesExtractor {

    private final HttpClientUtil httpClientUtil;
    private final CompanyNumericAttributeExtractor numericAttributeExtractor;
    private final CompanyDescriptionExtractor descriptionExtractor;

    public CompanyAttributesExtractor(HttpClientUtil httpClientUtil) {
        this.httpClientUtil = Objects.requireNonNull(httpClientUtil, "httpClientUtil");
        this.numericAttributeExtractor = new CompanyNumericAttributeExtractor();
        this.descriptionExtractor = new CompanyDescriptionExtractor();
    }

    /**
     * Fetches and parses the company page.
     *
     * @throws IOException if the company page cannot be fetched
     */
    public CompanyAttributes fetch(ScreenerEntityRef entity) throws IOException {
        Objects.requireNonNull(entity, "entity");
        String html = httpClientUtil.fetch(entity.companyLink());
        return parse(entity, html);
    }

    public CompanyAttributes parse(ScreenerEntityRef entity, String html) {
        Objects.requireNonNull(entity, "entity");
        Objects.requireNonNull(html, "html");
        Document document = Jsoup.parse(html);

        OptionalDouble marketCap = numericAttributeExtractor.apply(document, "Market Cap");
        OptionalDouble peRatio = numericAttributeExtractor.apply(document, "Stock P/E");
        String description = descriptionExtractor.apply(document);

        return new CompanyAttributes(
                entity.companyCode(),
                entity.companyName(),
                marketCap.isPresent() ? marketCap.getAsDouble() : null,
                peRatio.isPresent() ? peRatio.getAsDouble() : null,
                description);
    }
}
