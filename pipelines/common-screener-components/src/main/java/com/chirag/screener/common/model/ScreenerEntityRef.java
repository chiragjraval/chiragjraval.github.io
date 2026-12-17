package com.chirag.screener.common.model;

import java.util.Objects;

/**
 * Basic Screener entity reference extracted from a screener query page.
 */
public record ScreenerEntityRef(
        String screenerCompanyId,
        String companyCode,
        String companyName,
        String companyLink) {

    private static final String SCREENER_BASE_URL = "https://www.screener.in";

    public ScreenerEntityRef {
        screenerCompanyId = requireNonBlank(screenerCompanyId, "screenerCompanyId");
        companyCode = requireNonBlank(companyCode, "companyCode");
        companyName = companyName == null ? "" : companyName.trim();
        companyLink = normalizeCompanyLink(companyLink, companyCode);
    }

    public String weeklyPriceUrl() {
        return SCREENER_BASE_URL + "/api/company/" + screenerCompanyId
                + "/chart/?q=Price-DMA50-DMA200-Volume&days=10000&consolidated=true";
    }

    public String quarterlyResultsUrl() {
        return SCREENER_BASE_URL + "/api/company/" + screenerCompanyId
                + "/chart/?q=GPM-OPM-NPM-Quarter+Sales&days=10000&consolidated=true";
    }

    private static String normalizeCompanyLink(String link, String companyCode) {
        if (link == null || link.isBlank()) {
            return SCREENER_BASE_URL + "/company/" + companyCode + "/";
        }
        String trimmed = link.trim();
        if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
            return trimmed;
        }
        return SCREENER_BASE_URL + (trimmed.startsWith("/") ? trimmed : "/" + trimmed);
    }

    private static String requireNonBlank(String value, String name) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException(name + " must not be blank");
        }
        return value.trim();
    }
}
