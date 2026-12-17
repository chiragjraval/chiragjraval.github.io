package com.chirag.longtermbreakout.model;

public record StockDetailEntity(
        String id,
        String type,
        String screenerCompanyId,
        String companyCode,
        String companyName,
        String screenerCompanyLink,
        Double marketCap,
        Double peRatio,
        String description) {
}
