package com.chirag.screener.common.model;

import okhttp3.HttpUrl;

/**
 * User-editable index definition loaded from the pipeline indices config.
 */
public record IndexDefinition(
        String id,
        String name,
        String screenerCompanyId,
        String companyPageSlug) {

    private static final String SCREENER_BASE_URL = "https://www.screener.in";

    public IndexDefinition {
        id = requireNonBlank(id, "id");
        name = requireNonBlank(name, "name");
        screenerCompanyId = requireNonBlank(screenerCompanyId, "screenerCompanyId");
        companyPageSlug = requireNonBlank(companyPageSlug, "companyPageSlug");
    }

    public String indexPriceUrl() {
        HttpUrl url = HttpUrl.parse(SCREENER_BASE_URL + "/api/company/" + screenerCompanyId + "/chart/")
                .newBuilder()
                .addQueryParameter("q", "Index Price-Index DMA50-Index DMA200")
                .addQueryParameter("days", "10000")
                .addQueryParameter("consolidated", "true")
                .build();
        return url.toString();
    }

    public String refererUrl() {
        return SCREENER_BASE_URL + "/company/" + companyPageSlug + "/";
    }

    private static String requireNonBlank(String value, String name) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException(name + " must not be blank");
        }
        return value.trim();
    }
}
