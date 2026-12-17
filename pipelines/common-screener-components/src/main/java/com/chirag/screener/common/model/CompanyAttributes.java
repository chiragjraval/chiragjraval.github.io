package com.chirag.screener.common.model;

/**
 * Attributes scraped from a Screener company page. Failed/unavailable fields
 * are represented as null (description may be empty).
 */
public record CompanyAttributes(
        String companyCode,
        String companyName,
        Double marketCap,
        Double peRatio,
        String description) {

    public CompanyAttributes {
        companyCode = companyCode == null ? "" : companyCode.trim();
        companyName = companyName == null ? "" : companyName.trim();
        if (marketCap != null && !Double.isFinite(marketCap)) {
            throw new IllegalArgumentException("marketCap must be finite when provided");
        }
        if (peRatio != null && !Double.isFinite(peRatio)) {
            throw new IllegalArgumentException("peRatio must be finite when provided");
        }
        description = description == null ? "" : description;
    }
}
