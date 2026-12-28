package com.chirag.longtermbreakout.service;

import com.chirag.longtermbreakout.config.LtbConfig;
import com.chirag.longtermbreakout.model.AnalysisBreakoutEvent;
import com.chirag.longtermbreakout.model.BenchmarkSummary;
import com.chirag.longtermbreakout.model.BreakoutEvent;
import com.chirag.longtermbreakout.model.BreakoutsDocument;
import com.chirag.longtermbreakout.model.DataQuality;
import com.chirag.longtermbreakout.model.DataQualitySummary;
import com.chirag.longtermbreakout.model.IndexDetailDocument;
import com.chirag.longtermbreakout.model.IndexDetailEntity;
import com.chirag.longtermbreakout.model.IndexSummary;
import com.chirag.longtermbreakout.model.Peak;
import com.chirag.longtermbreakout.model.QuarterlySeries;
import com.chirag.longtermbreakout.model.StockDetailDocument;
import com.chirag.longtermbreakout.model.StockDetailEntity;
import com.chirag.longtermbreakout.model.StockSummary;
import com.chirag.longtermbreakout.model.SummaryBreakoutEvent;
import com.chirag.longtermbreakout.model.SummaryDocument;
import com.chirag.longtermbreakout.model.WeeklySeries;
import com.chirag.screener.common.json.ScreenerObjectMapperFactory;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

/**
 * Validates assembled contracts before any files are written: required fields,
 * schema versions, counts, columnar row shapes, numeric finiteness, and JSON
 * serializability.
 */
public final class DatasetValidator {

    public static final int SCHEMA_VERSION = 3;

    private static final List<String> STOCK_WEEKLY_COLUMNS = List.of(
            "date", "price", "ema50", "volume", "volumeEma50", "momentumScore");
    private static final List<String> INDEX_WEEKLY_COLUMNS = List.of(
            "date", "price", "ema50", "momentumScore");
    private static final List<String> QUARTERLY_COLUMNS = List.of(
            "date", "sales", "gpm", "opm", "npm",
            "grossProfit", "operatingProfit", "netProfit",
            "salesTtm", "grossProfitTtm", "operatingProfitTtm", "netProfitTtm",
            "salesDurability", "grossProfitDurability", "operatingProfitDurability", "netProfitDurability",
            "fundamentalsScore", "priorQuarterCount");

    public void validate(DatasetAssembler.AssembledDataset dataset) {
        Objects.requireNonNull(dataset, "dataset");
        SummaryDocument summary = dataset.summary();
        validateSummary(dataset, summary);
        validateBreakoutsDocument(dataset, summary);
        validateSerializable(dataset);
    }

    private void validateSummary(DatasetAssembler.AssembledDataset dataset, SummaryDocument summary) {
        require(summary != null, "summary must not be null");
        require(summary.schemaVersion() == SCHEMA_VERSION, "summary.schemaVersion must be 3");
        requireNonBlank(summary.generatedAt(), "summary.generatedAt");
        require(summary.asOfWeek() != null, "summary.asOfWeek must not be null");
        require(summary.weeklyDates() != null && !summary.weeklyDates().isEmpty(),
                "summary.weeklyDates must not be empty");
        LocalDate previousWeeklyDate = null;
        for (LocalDate weeklyDate : summary.weeklyDates()) {
            require(weeklyDate != null, "summary.weeklyDates must not contain null");
            if (previousWeeklyDate != null) {
                require(weeklyDate.isAfter(previousWeeklyDate),
                        "summary.weeklyDates must be strictly ascending");
            }
            previousWeeklyDate = weeklyDate;
        }
        require(summary.weeklyDates().get(summary.weeklyDates().size() - 1).equals(summary.asOfWeek()),
                "summary.weeklyDates must end at asOfWeek");
        BenchmarkSummary benchmark = summary.benchmark();
        require(benchmark != null, "summary.benchmark must not be null");
        requireNonBlank(benchmark.id(), "summary.benchmark.id");
        requireNonBlank(benchmark.name(), "summary.benchmark.name");
        requireNonBlank(benchmark.screenerCompanyId(), "summary.benchmark.screenerCompanyId");
        require(summary.totalStocks() == summary.stocks().size(),
                "summary.totalStocks must equal stocks array length");
        require(summary.totalIndices() == summary.indices().size(),
                "summary.totalIndices must equal indices array length");
        DataQualitySummary dataQuality = summary.dataQuality();
        require(dataQuality != null, "summary.dataQuality must not be null");
        require(dataQuality.stocksWithMissingFundamentals() >= 0,
                "summary.dataQuality.stocksWithMissingFundamentals must be non-negative");
        Set<String> stockIds = new HashSet<>();
        for (DataQuality.SkippedStock skipped : dataQuality.skippedStocks()) {
            require(skipped != null, "summary.dataQuality.skippedStocks contains null");
            requireNonBlank(skipped.screenerCompanyId(), "skippedStock.screenerCompanyId");
            requireNonBlank(skipped.companyCode(), "skippedStock.companyCode");
            requireNonBlank(skipped.reason(), "skippedStock.reason");
        }
        for (StockSummary stock : summary.stocks()) {
            require(stock != null, "summary.stocks contains null");
            require(stockIds.add(stock.screenerCompanyId()), "Duplicate stock summary id: " + stock.screenerCompanyId());
            validateStockSummary(dataset, summary.asOfWeek(), stock);
        }
        Set<String> indexIds = new HashSet<>();
        for (IndexSummary index : summary.indices()) {
            require(index != null, "summary.indices contains null");
            require(indexIds.add(index.indexId()), "Duplicate index summary id: " + index.indexId());
            validateIndexSummary(dataset, summary.asOfWeek(), index);
        }
    }

    private void validateStockSummary(
            DatasetAssembler.AssembledDataset dataset, LocalDate asOfWeek, StockSummary stock) {
        String ctx = "summary.stock[" + stock.screenerCompanyId() + "]";
        requireNonBlank(stock.id(), ctx + ".id");
        require(stock.id().equals("stock:" + stock.screenerCompanyId()), ctx + ".id must be stock:<screenerCompanyId>");
        require("stock".equals(stock.type()), ctx + ".type must be 'stock'");
        requireNonBlank(stock.screenerCompanyId(), ctx + ".screenerCompanyId");
        requireNonBlank(stock.companyCode(), ctx + ".companyCode");
        requireNonBlank(stock.companyName(), ctx + ".companyName");
        requireNonBlank(stock.screenerCompanyLink(), ctx + ".screenerCompanyLink");
        require(stock.detailFile().equals("details/stocks/" + stock.screenerCompanyId() + ".json"),
                ctx + ".detailFile does not match contract path");
        requireFiniteOrNull(stock.marketCap(), ctx + ".marketCap");
        requireFiniteOrNull(stock.peRatio(), ctx + ".peRatio");
        require(stock.latestDate() != null, ctx + ".latestDate must not be null");
        requireFinitePositive(stock.latestPrice(), ctx + ".latestPrice");
        requireScoreOrNull(stock.latestMomentumScore(), ctx + ".latestMomentumScore");
        requireScoreOrNull(stock.latestFundamentalsScore(), ctx + ".latestFundamentalsScore");
        require(stock.longTermBreakoutCount() >= 0, ctx + ".longTermBreakoutCount must be non-negative");
        require(stock.openTradeCount() >= 0, ctx + ".openTradeCount must be non-negative");
        require(stock.thisWeekBreakouts() != null, ctx + ".thisWeekBreakouts must not be null");
        boolean anyLongTerm = false;
        for (SummaryBreakoutEvent event : stock.thisWeekBreakouts()) {
            require(event != null, ctx + ".thisWeekBreakouts contains null");
            requireNonBlank(event.eventId(), ctx + ".thisWeekBreakouts.eventId");
            require(event.peakDate() != null, ctx + ".thisWeekBreakouts.peakDate");
            requireFinitePositive(event.peakPrice(), ctx + ".thisWeekBreakouts.peakPrice");
            require(event.breakoutDate() != null, ctx + ".thisWeekBreakouts.breakoutDate");
            require(event.breakoutDate().equals(asOfWeek),
                    ctx + ".thisWeekBreakouts event must have breakoutDate == asOfWeek");
            requireFinitePositive(event.entryPrice(), ctx + ".thisWeekBreakouts.entryPrice");
            require(event.weeksToBreak() > 0, ctx + ".thisWeekBreakouts.weeksToBreak must be positive");
            require(event.isLongTerm() == (event.weeksToBreak() >= LtbConfig.LONG_TERM_MIN_WEEKS),
                    ctx + ".thisWeekBreakouts.isLongTerm inconsistent with weeksToBreak");
            requireOpenOrClosed(event.status(), ctx + ".thisWeekBreakouts.status");
            require(event.exitDate() != null, ctx + ".thisWeekBreakouts.exitDate must not be null");
            requireFinitePositive(event.exitPrice(), ctx + ".thisWeekBreakouts.exitPrice");
            require(event.holdWeeks() != null && event.holdWeeks() >= 0,
                    ctx + ".thisWeekBreakouts.holdWeeks must be non-negative");
            require(event.returnPct() != null && Double.isFinite(event.returnPct()),
                    ctx + ".thisWeekBreakouts.returnPct must be finite");
            requireScoreOrNull(event.momentumScore(), ctx + ".thisWeekBreakouts.momentumScore");
            requireScoreOrNull(event.fundamentalsScore(), ctx + ".thisWeekBreakouts.fundamentalsScore");
            anyLongTerm |= event.isLongTerm();
        }
        require(stock.isLongTermBreakoutThisWeek() == anyLongTerm,
                ctx + ".isLongTermBreakoutThisWeek inconsistent with thisWeekBreakouts");

        StockDetailDocument detail = dataset.stockDetails().get(stock.screenerCompanyId());
        require(detail != null, ctx + " detail document is missing");
        validateStockDetail(detail, ctx + " detail", stock.screenerCompanyId());

        StockDetailEntity entity = detail.entity();
        require(stock.id().equals(entity.id()), ctx + " detail entity id mismatch");
        require(stock.companyCode().equals(entity.companyCode()), ctx + " detail companyCode mismatch");
        require(stock.companyName().equals(entity.companyName()), ctx + " detail companyName mismatch");
        require(stock.screenerCompanyLink().equals(entity.screenerCompanyLink()), ctx + " detail link mismatch");
        require(Objects.equals(stock.marketCap(), entity.marketCap()), ctx + " detail marketCap mismatch");
        require(Objects.equals(stock.peRatio(), entity.peRatio()), ctx + " detail peRatio mismatch");

        List<Object> lastWeeklyRow = detail.weekly().rows().get(detail.weekly().rows().size() - 1);
        require(stock.latestDate().toString().equals(lastWeeklyRow.get(0)),
                ctx + " latestDate does not match last weekly row");
        requireNearlyEqual(stock.latestPrice(), number(lastWeeklyRow.get(1), ctx + " last weekly price"),
                ctx + " latestPrice does not match last weekly row");
        requireScoresEqual(stock.latestMomentumScore(), nullableNumber(lastWeeklyRow.get(5), ctx + " last momentum"),
                ctx + " latestMomentumScore does not match last weekly row");

        long expectedLongTerm = detail.breakouts().stream().filter(BreakoutEvent::isLongTerm).count();
        long expectedOpen = detail.breakouts().stream()
                .filter(event -> event.isLongTerm() && "OPEN".equals(event.status()))
                .count();
        require(stock.longTermBreakoutCount() == expectedLongTerm,
                ctx + " longTermBreakoutCount does not match detail breakouts");
        require(stock.openTradeCount() == expectedOpen,
                ctx + " openTradeCount does not match detail breakouts");
        Set<String> detailThisWeekIds = detail.breakouts().stream()
                .filter(event -> event.breakoutDate().equals(asOfWeek))
                .map(BreakoutEvent::eventId)
                .collect(java.util.stream.Collectors.toSet());
        Set<String> summaryThisWeekIds = stock.thisWeekBreakouts().stream()
                .map(SummaryBreakoutEvent::eventId)
                .collect(java.util.stream.Collectors.toSet());
        require(detailThisWeekIds.equals(summaryThisWeekIds),
                ctx + " thisWeekBreakouts do not match detail this-week breakouts");
    }

    private void validateIndexSummary(
            DatasetAssembler.AssembledDataset dataset, LocalDate asOfWeek, IndexSummary index) {
        String ctx = "summary.index[" + index.indexId() + "]";
        requireNonBlank(index.id(), ctx + ".id");
        require(index.id().equals("index:" + index.indexId()), ctx + ".id must be index:<indexId>");
        require("index".equals(index.type()), ctx + ".type must be 'index'");
        requireNonBlank(index.indexId(), ctx + ".indexId");
        requireNonBlank(index.name(), ctx + ".name");
        requireNonBlank(index.screenerCompanyId(), ctx + ".screenerCompanyId");
        requireNonBlank(index.screenerCompanyLink(), ctx + ".screenerCompanyLink");
        require(index.detailFile().equals("details/indices/" + index.indexId() + ".json"),
                ctx + ".detailFile does not match contract path");
        require(index.latestDate() != null, ctx + ".latestDate must not be null");
        requireFinitePositive(index.latestPrice(), ctx + ".latestPrice");
        requireScoreOrNull(index.latestMomentumScore(), ctx + ".latestMomentumScore");
        require(index.breakoutCount() >= 0, ctx + ".breakoutCount must be non-negative");

        IndexDetailDocument detail = dataset.indexDetails().get(index.indexId());
        require(detail != null, ctx + " detail document is missing");
        validateIndexDetail(detail, ctx + " detail", index.indexId());
        require(index.id().equals(detail.entity().id()), ctx + " detail entity id mismatch");
        require(index.name().equals(detail.entity().name()), ctx + " detail name mismatch");
        require(index.screenerCompanyId().equals(detail.entity().screenerCompanyId()),
                ctx + " detail screenerCompanyId mismatch");
        require(index.screenerCompanyLink().equals(detail.entity().screenerCompanyLink()),
                ctx + " detail link mismatch");
        List<Object> lastWeeklyRow = detail.weekly().rows().get(detail.weekly().rows().size() - 1);
        require(index.latestDate().toString().equals(lastWeeklyRow.get(0)),
                ctx + " latestDate does not match last weekly row");
        requireNearlyEqual(index.latestPrice(), number(lastWeeklyRow.get(1), ctx + " last weekly price"),
                ctx + " latestPrice does not match last weekly row");
        requireScoresEqual(index.latestMomentumScore(), nullableNumber(lastWeeklyRow.get(3), ctx + " last momentum"),
                ctx + " latestMomentumScore does not match last weekly row");
        require(index.breakoutCount() == detail.breakouts().size(),
                ctx + " breakoutCount does not match detail breakouts");
        boolean thisWeek = detail.breakouts().stream().anyMatch(event -> event.breakoutDate().equals(asOfWeek));
        require(index.isBreakoutThisWeek() == thisWeek,
                ctx + " isBreakoutThisWeek does not match detail breakouts");
    }

    private void validateBreakoutsDocument(DatasetAssembler.AssembledDataset dataset, SummaryDocument summary) {
        BreakoutsDocument breakouts = dataset.breakouts();
        require(breakouts != null, "breakouts document must not be null");
        require(breakouts.schemaVersion() == SCHEMA_VERSION, "breakouts.schemaVersion must be 3");
        requireNonBlank(breakouts.generatedAt(), "breakouts.generatedAt");
        require(breakouts.generatedAt().equals(summary.generatedAt()),
                "breakouts.generatedAt must match summary.generatedAt");
        require(breakouts.asOfWeek() != null, "breakouts.asOfWeek must not be null");
        require(breakouts.asOfWeek().equals(summary.asOfWeek()),
                "breakouts.asOfWeek must match summary.asOfWeek");
        for (AnalysisBreakoutEvent event : breakouts.breakouts()) {
            require(event != null, "breakouts.breakouts contains null");
            String ctx = "breakouts[" + event.eventId() + "]";
            requireNonBlank(event.eventId(), ctx + ".eventId");
            requireNonBlank(event.screenerCompanyId(), ctx + ".screenerCompanyId");
            requireNonBlank(event.companyCode(), ctx + ".companyCode");
            requireNonBlank(event.companyName(), ctx + ".companyName");
            requireFiniteOrNull(event.marketCap(), ctx + ".marketCap");
            require(event.peakDate() != null, ctx + ".peakDate");
            requireFinitePositive(event.peakPrice(), ctx + ".peakPrice");
            require(event.breakoutDate() != null, ctx + ".breakoutDate");
            require(event.breakoutYear() == event.breakoutDate().getYear(), ctx + ".breakoutYear mismatch");
            requireFinitePositive(event.entryPrice(), ctx + ".entryPrice");
            require(event.weeksToBreak() > 0, ctx + ".weeksToBreak must be positive");
            require(event.isLongTerm() == (event.weeksToBreak() >= LtbConfig.LONG_TERM_MIN_WEEKS),
                    ctx + ".isLongTerm inconsistent with weeksToBreak");
            requireOpenOrClosed(event.status(), ctx + ".status");
            require(event.exitDate() != null, ctx + ".exitDate must not be null");
            requireFinitePositive(event.exitPrice(), ctx + ".exitPrice");
            require(event.holdWeeks() != null && event.holdWeeks() >= 0,
                    ctx + ".holdWeeks must be non-negative");
            require(event.returnPct() != null && Double.isFinite(event.returnPct()),
                    ctx + ".returnPct must be finite");
            requireScoreOrNull(event.momentumScore(), ctx + ".momentumScore");
            requireScoreOrNull(event.fundamentalsScore(), ctx + ".fundamentalsScore");
            requireScoreOrNull(event.salesDurability(), ctx + ".salesDurability");
            requireScoreOrNull(event.netProfitDurability(), ctx + ".netProfitDurability");
        }
        Set<String> detailEventIds = new HashSet<>();
        for (StockDetailDocument detail : dataset.stockDetails().values()) {
            for (BreakoutEvent event : detail.breakouts()) {
                detailEventIds.add(event.eventId());
            }
        }
        Set<String> flatEventIds = new HashSet<>();
        for (AnalysisBreakoutEvent event : breakouts.breakouts()) {
            flatEventIds.add(event.eventId());
        }
        require(detailEventIds.equals(flatEventIds),
                "breakouts.json must include every stock breakout from detail documents (short-term and long-term)");
    }

    private void validateStockDetail(StockDetailDocument detail, String ctx, String expectedId) {
        require(detail.schemaVersion() == SCHEMA_VERSION, ctx + ".schemaVersion must be 3");
        requireNonBlank(detail.generatedAt(), ctx + ".generatedAt");
        require(detail.asOfWeek() != null, ctx + ".asOfWeek must not be null");
        require(detail.entity() != null, ctx + ".entity must not be null");
        StockDetailEntity entity = detail.entity();
        require("stock".equals(entity.type()), ctx + ".entity.type must be 'stock'");
        require(expectedId.equals(entity.screenerCompanyId()), ctx + ".entity.screenerCompanyId mismatch");
        require(("stock:" + expectedId).equals(entity.id()), ctx + ".entity.id mismatch");
        requireNonBlank(entity.companyCode(), ctx + ".entity.companyCode");
        requireNonBlank(entity.companyName(), ctx + ".entity.companyName");
        requireNonBlank(entity.screenerCompanyLink(), ctx + ".entity.screenerCompanyLink");
        requireFiniteOrNull(entity.marketCap(), ctx + ".entity.marketCap");
        requireFiniteOrNull(entity.peRatio(), ctx + ".entity.peRatio");
        validateWeekly(detail.weekly(), STOCK_WEEKLY_COLUMNS, ctx + ".weekly");
        validateQuarterly(detail.quarterly(), ctx + ".quarterly");
        validatePeaks(detail.peaks(), ctx + ".peaks");
        validateBreakouts(detail.breakouts(), ctx + ".breakouts");
    }

    private void validateIndexDetail(IndexDetailDocument detail, String ctx, String expectedId) {
        require(detail.schemaVersion() == SCHEMA_VERSION, ctx + ".schemaVersion must be 3");
        requireNonBlank(detail.generatedAt(), ctx + ".generatedAt");
        require(detail.asOfWeek() != null, ctx + ".asOfWeek must not be null");
        require(detail.entity() != null, ctx + ".entity must not be null");
        IndexDetailEntity entity = detail.entity();
        require("index".equals(entity.type()), ctx + ".entity.type must be 'index'");
        require(expectedId.equals(entity.indexId()), ctx + ".entity.indexId mismatch");
        require(("index:" + expectedId).equals(entity.id()), ctx + ".entity.id mismatch");
        requireNonBlank(entity.name(), ctx + ".entity.name");
        requireNonBlank(entity.screenerCompanyId(), ctx + ".entity.screenerCompanyId");
        requireNonBlank(entity.screenerCompanyLink(), ctx + ".entity.screenerCompanyLink");
        validateWeekly(detail.weekly(), INDEX_WEEKLY_COLUMNS, ctx + ".weekly");
        validatePeaks(detail.peaks(), ctx + ".peaks");
        validateBreakouts(detail.breakouts(), ctx + ".breakouts");
    }

    private void validateWeekly(WeeklySeries weekly, List<String> expectedColumns, String ctx) {
        require(weekly != null, ctx + " must not be null");
        require(expectedColumns.equals(weekly.columns()), ctx + ".columns do not match contract");
        require(!weekly.rows().isEmpty(), ctx + ".rows must not be empty");
        boolean stockColumns = STOCK_WEEKLY_COLUMNS.equals(expectedColumns);
        LocalDate previousDate = null;
        for (List<Object> row : weekly.rows()) {
            require(row.size() == expectedColumns.size(), ctx + " row width mismatch");
            String date = requireDateText(row.get(0), ctx + ".date");
            if (previousDate != null) {
                require(parseDate(date, ctx + ".date").isAfter(previousDate),
                        ctx + " dates must be strictly ascending");
            }
            previousDate = parseDate(date, ctx + ".date");
            requireFinitePositive(number(row.get(1), ctx + ".price"), ctx + ".price");
            Double ema = nullableNumber(row.get(2), ctx + ".ema50");
            requireFiniteOrNull(ema, ctx + ".ema50");
            int momentumIndex;
            if (stockColumns) {
                Double volume = nullableNumber(row.get(3), ctx + ".volume");
                if (volume != null) {
                    require(Double.isFinite(volume) && volume >= 0, ctx + ".volume must be finite and non-negative");
                }
                requireFiniteOrNull(nullableNumber(row.get(4), ctx + ".volumeEma50"), ctx + ".volumeEma50");
                momentumIndex = 5;
            } else {
                momentumIndex = 3;
            }
            requireScoreOrNull(nullableNumber(row.get(momentumIndex), ctx + ".momentumScore"), ctx + ".momentumScore");
        }
    }

    private void validateQuarterly(QuarterlySeries quarterly, String ctx) {
        require(quarterly != null, ctx + " must not be null");
        require(QUARTERLY_COLUMNS.equals(quarterly.columns()), ctx + ".columns do not match contract");
        LocalDate previousDate = null;
        for (List<Object> row : quarterly.rows()) {
            require(row.size() == QUARTERLY_COLUMNS.size(), ctx + " row width mismatch");
            String date = requireDateText(row.get(0), ctx + ".date");
            LocalDate parsed = parseDate(date, ctx + ".date");
            if (previousDate != null) {
                require(parsed.isAfter(previousDate), ctx + " dates must be strictly ascending");
            }
            previousDate = parsed;
            for (int i = 1; i <= 16; i++) {
                // Columns 1..16 are nullable numeric fields; 12..16 are scores.
                Double value = nullableNumber(row.get(i), ctx + "." + QUARTERLY_COLUMNS.get(i));
                if (i >= 12 && i <= 16) {
                    requireScoreOrNull(value, ctx + "." + QUARTERLY_COLUMNS.get(i));
                } else {
                    requireFiniteOrNull(value, ctx + "." + QUARTERLY_COLUMNS.get(i));
                }
            }
            int priorCount = integer(row.get(17), ctx + ".priorQuarterCount");
            require(priorCount >= 0, ctx + ".priorQuarterCount must be non-negative");
        }
    }

    private void validatePeaks(List<Peak> peaks, String ctx) {
        for (Peak peak : peaks) {
            require(peak != null, ctx + " contains null");
            require(peak.peakDate() != null, ctx + ".peakDate must not be null");
            requireFinitePositive(peak.peakPrice(), ctx + ".peakPrice");
            require("BROKEN".equals(peak.status()) || "UNBROKEN".equals(peak.status()),
                    ctx + ".status must be BROKEN or UNBROKEN");
            if ("BROKEN".equals(peak.status())) {
                require(peak.breakoutDate() != null, ctx + ".breakoutDate must be present when BROKEN");
                require(peak.breakoutDate().isAfter(peak.peakDate()),
                        ctx + ".breakoutDate must be after peakDate");
            } else {
                require(peak.breakoutDate() == null, ctx + ".breakoutDate must be null when UNBROKEN");
            }
        }
    }

    private void validateBreakouts(List<BreakoutEvent> breakouts, String ctx) {
        for (BreakoutEvent event : breakouts) {
            require(event != null, ctx + " contains null");
            String eventCtx = ctx + "[" + event.eventId() + "]";
            requireNonBlank(event.eventId(), eventCtx + ".eventId");
            require(event.peakDate() != null, eventCtx + ".peakDate must not be null");
            requireFinitePositive(event.peakPrice(), eventCtx + ".peakPrice");
            require(event.breakoutDate() != null, eventCtx + ".breakoutDate must not be null");
            require(event.breakoutDate().isAfter(event.peakDate()),
                    eventCtx + ".breakoutDate must be after peakDate");
            requireFinitePositive(event.entryPrice(), eventCtx + ".entryPrice");
            require(event.weeksToBreak() > 0, eventCtx + ".weeksToBreak must be positive");
            require(event.isLongTerm() == (event.weeksToBreak() >= LtbConfig.LONG_TERM_MIN_WEEKS),
                    eventCtx + ".isLongTerm inconsistent with weeksToBreak");
            requireOpenOrClosed(event.status(), eventCtx + ".status");
            require(event.exitDate() != null, eventCtx + ".exitDate must not be null");
            requireFinitePositive(event.exitPrice(), eventCtx + ".exitPrice");
            require(event.holdWeeks() != null && event.holdWeeks() >= 0,
                    eventCtx + ".holdWeeks must be non-negative");
            require(event.returnPct() != null && Double.isFinite(event.returnPct()),
                    eventCtx + ".returnPct must be finite");
            requireScoreOrNull(event.momentumScore(), eventCtx + ".momentumScore");
            requireScoreOrNull(event.fundamentalsScore(), eventCtx + ".fundamentalsScore");
        }
    }

    private void validateSerializable(DatasetAssembler.AssembledDataset dataset) {
        ObjectMapper mapper = ScreenerObjectMapperFactory.createPretty();
        try {
            mapper.readTree(mapper.writeValueAsBytes(dataset.summary()));
            mapper.readTree(mapper.writeValueAsBytes(dataset.breakouts()));
            for (StockDetailDocument detail : dataset.stockDetails().values()) {
                mapper.readTree(mapper.writeValueAsBytes(detail));
            }
            for (IndexDetailDocument detail : dataset.indexDetails().values()) {
                mapper.readTree(mapper.writeValueAsBytes(detail));
            }
        } catch (IOException | RuntimeException exception) {
            throw new DatasetValidationException(
                    "Dataset is not safely JSON serializable: " + exception.getMessage(), exception);
        }
    }

    private static String requireDateText(Object value, String field) {
        require(value instanceof String text && !text.isBlank(), field + " must be a non-blank date string");
        return (String) value;
    }

    private static LocalDate parseDate(String value, String field) {
        try {
            return LocalDate.parse(value);
        } catch (DateTimeParseException exception) {
            throw new DatasetValidationException(field + " is not a valid YYYY-MM-DD date: " + value);
        }
    }

    private static Double nullableNumber(Object value, String field) {
        if (value == null) {
            return null;
        }
        require(value instanceof Number, field + " must be a number or null");
        return ((Number) value).doubleValue();
    }

    private static double number(Object value, String field) {
        require(value instanceof Number, field + " must be a number");
        return ((Number) value).doubleValue();
    }

    private static int integer(Object value, String field) {
        require(value instanceof Number, field + " must be a number");
        double asDouble = ((Number) value).doubleValue();
        require(asDouble == Math.rint(asDouble), field + " must be an integer");
        return ((Number) value).intValue();
    }

    private static void requireNearlyEqual(double left, double right, String message) {
        require(Double.isFinite(left) && Double.isFinite(right) && Math.abs(left - right) <= 1e-6, message);
    }

    private static void requireScoresEqual(Double left, Double right, String message) {
        if (left == null || right == null) {
            require(left == null && right == null, message);
            return;
        }
        requireNearlyEqual(left, right, message);
    }

    private static void requireFiniteOrNull(Double value, String field) {
        if (value != null) {
            require(Double.isFinite(value), field + " must be finite");
        }
    }

    private static void requireFinitePositive(double value, String field) {
        require(Double.isFinite(value) && value > 0, field + " must be finite and positive");
    }

    private static void requireScoreOrNull(Double value, String field) {
        if (value != null) {
            require(Double.isFinite(value) && value >= 0 && value <= 100,
                    field + " must be finite and within 0..100");
        }
    }

    private static void requireOpenOrClosed(String status, String field) {
        require("OPEN".equals(status) || "CLOSED".equals(status), field + " must be OPEN or CLOSED");
    }

    private static void requireNonBlank(String value, String field) {
        require(value != null && !value.isBlank(), field + " must be a non-blank string");
    }

    private static void require(boolean condition, String message) {
        if (!condition) {
            throw new DatasetValidationException(message);
        }
    }
}
