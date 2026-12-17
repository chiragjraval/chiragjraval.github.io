package com.chirag.longtermbreakout.model;

import com.chirag.screener.common.model.ScreenerEntityRef;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

/**
 * Tracks non-fatal data collection failures for the run summary.
 */
public final class DataQuality {

    public record SkippedStock(String screenerCompanyId, String companyCode, String reason) {
        public SkippedStock {
            if (screenerCompanyId == null || screenerCompanyId.isBlank()) {
                throw new IllegalArgumentException("screenerCompanyId must not be blank");
            }
            if (companyCode == null || companyCode.isBlank()) {
                throw new IllegalArgumentException("companyCode must not be blank");
            }
            if (reason == null || reason.isBlank()) {
                throw new IllegalArgumentException("reason must not be blank");
            }
            screenerCompanyId = screenerCompanyId.trim();
            companyCode = companyCode.trim();
            reason = reason.trim();
        }
    }

    private final List<SkippedStock> skippedStocks = new ArrayList<>();
    private int stocksWithMissingFundamentals;

    public void recordSkippedStock(ScreenerEntityRef entity, String reason) {
        Objects.requireNonNull(entity, "entity");
        recordSkippedStock(entity.screenerCompanyId(), entity.companyCode(), reason);
    }

    public void recordSkippedStock(String screenerCompanyId, String companyCode, String reason) {
        skippedStocks.add(new SkippedStock(screenerCompanyId, companyCode, reason));
    }

    public void recordMissingFundamentals() {
        stocksWithMissingFundamentals++;
    }

    public List<SkippedStock> skippedStocks() {
        return List.copyOf(skippedStocks);
    }

    public int stocksWithMissingFundamentals() {
        return stocksWithMissingFundamentals;
    }
}
