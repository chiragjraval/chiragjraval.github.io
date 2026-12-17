package com.chirag.longtermbreakout.service;

import com.chirag.screener.common.client.ScreenerChartParser;
import com.chirag.screener.common.client.ScreenerQuarterlyParser;
import com.chirag.screener.common.extractor.company.CompanyAttributesExtractor;
import com.chirag.screener.common.http.HttpTransport;
import com.chirag.screener.common.model.CompanyAttributes;
import com.chirag.screener.common.model.QuarterlyResult;
import com.chirag.screener.common.model.ScreenerEntityRef;
import com.chirag.screener.common.model.WeeklyPricePoint;
import com.chirag.longtermbreakout.model.DataQuality;
import com.chirag.longtermbreakout.model.StockData;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

/**
 * Collects company attributes, weekly prices and quarterly fundamentals for a
 * stock with per-request failure isolation.
 */
public final class StockDataCollector {

    private static final Logger LOGGER = LoggerFactory.getLogger(StockDataCollector.class);

    private final HttpTransport transport;
    private final CompanyAttributesExtractor attributesExtractor;

    public StockDataCollector(HttpTransport transport) {
        this.transport = Objects.requireNonNull(transport, "transport");
        this.attributesExtractor = new CompanyAttributesExtractor(transport);
    }

    public Optional<StockData> collect(ScreenerEntityRef entity, DataQuality dataQuality) {
        Objects.requireNonNull(entity, "entity");
        Objects.requireNonNull(dataQuality, "dataQuality");

        CompanyAttributes attributes = fetchAttributes(entity);

        List<WeeklyPricePoint> weeklyPrices;
        try {
            String weeklyJson = transport.fetch(
                    entity.weeklyPriceUrl(),
                    chartHeaders(entity.companyLink()));
            weeklyPrices = ScreenerChartParser.parseWeeklyStockResponse(weeklyJson);
        } catch (Exception exception) {
            String reason = "weekly price fetch/parse failed: " + describe(exception);
            dataQuality.recordSkippedStock(entity, reason);
            LOGGER.warn("Skipping stock {} ({}): {}", entity.companyCode(), entity.screenerCompanyId(), reason);
            return Optional.empty();
        }

        List<QuarterlyResult> quarterlyResults;
        try {
            String quarterlyJson = transport.fetch(
                    entity.quarterlyResultsUrl(),
                    chartHeaders(entity.companyLink()));
            quarterlyResults = ScreenerQuarterlyParser.parse(quarterlyJson);
            if (quarterlyResults.isEmpty()) {
                dataQuality.recordMissingFundamentals();
                LOGGER.warn("Quarterly data is empty for stock {} ({})", entity.companyCode(), entity.screenerCompanyId());
            }
        } catch (Exception exception) {
            quarterlyResults = List.of();
            dataQuality.recordMissingFundamentals();
            LOGGER.warn(
                    "Quarterly data unavailable for stock {} ({}): {}",
                    entity.companyCode(), entity.screenerCompanyId(), describe(exception));
        }

        return Optional.of(new StockData(entity, attributes, weeklyPrices, quarterlyResults));
    }

    public List<StockData> collectAll(List<ScreenerEntityRef> entities, DataQuality dataQuality) {
        Objects.requireNonNull(entities, "entities");
        Objects.requireNonNull(dataQuality, "dataQuality");
        List<StockData> collected = new ArrayList<>();
        for (ScreenerEntityRef entity : entities) {
            collect(entity, dataQuality).ifPresent(collected::add);
        }
        return List.copyOf(collected);
    }

    private CompanyAttributes fetchAttributes(ScreenerEntityRef entity) {
        try {
            return attributesExtractor.fetch(entity);
        } catch (Exception exception) {
            LOGGER.warn(
                    "Company attributes unavailable for stock {} ({}): {}",
                    entity.companyCode(), entity.screenerCompanyId(), describe(exception));
            return null;
        }
    }

    private static Map<String, String> chartHeaders(String referer) {
        return Map.of(
                "Accept", "application/json, text/javascript, */*; q=0.01",
                "X-Requested-With", "XMLHttpRequest",
                "Referer", referer);
    }

    private static String describe(Throwable throwable) {
        String message = throwable.getMessage();
        return message == null || message.isBlank()
                ? throwable.getClass().getSimpleName()
                : message;
    }
}
