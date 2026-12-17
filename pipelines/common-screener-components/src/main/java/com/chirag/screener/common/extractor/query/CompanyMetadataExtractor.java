package com.chirag.screener.common.extractor.query;

import com.chirag.screener.common.model.ScreenerEntityRef;
import org.jsoup.nodes.Element;

import java.util.Optional;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Extracts company references from rows in a Screener query results table.
 */
public class CompanyMetadataExtractor implements Function<Element, Optional<ScreenerEntityRef>> {

    private static final Pattern COMPANY_CODE_PATTERN = Pattern.compile("/company/([^/?#]+)");

    @Override
    public Optional<ScreenerEntityRef> apply(Element row) {
        Element linkElement = row.selectFirst("a[href*=/company/]");
        if (linkElement == null) {
            return Optional.empty();
        }

        String href = linkElement.attr("href").trim();
        String companyCode = extractCompanyCode(href);
        if (companyCode == null || companyCode.isBlank()) {
            return Optional.empty();
        }

        String companyName = linkElement.text().trim();
        String screenerCompanyId = extractScreenerCompanyId(row, companyCode);
        return Optional.of(new ScreenerEntityRef(screenerCompanyId, companyCode, companyName, href));
    }

    private static String extractCompanyCode(String href) {
        Matcher matcher = COMPANY_CODE_PATTERN.matcher(href);
        return matcher.find() ? matcher.group(1) : null;
    }

    private static String extractScreenerCompanyId(Element row, String companyCode) {
        String dataId = row.attr("data-row-company-id").trim();
        return dataId.isEmpty() ? companyCode : dataId;
    }
}
