package com.chirag.longtermbreakout.service;

import com.chirag.longtermbreakout.config.IndicesConfig;
import com.chirag.longtermbreakout.config.LtbConfig;
import com.chirag.longtermbreakout.model.AnalysisBreakoutEvent;
import com.chirag.longtermbreakout.model.BenchmarkSummary;
import com.chirag.longtermbreakout.model.BreakoutEvent;
import com.chirag.longtermbreakout.model.BreakoutsDocument;
import com.chirag.longtermbreakout.model.DataQuality;
import com.chirag.longtermbreakout.model.DataQualitySummary;
import com.chirag.longtermbreakout.model.IndexData;
import com.chirag.longtermbreakout.model.IndexDetailDocument;
import com.chirag.longtermbreakout.model.IndexDetailEntity;
import com.chirag.longtermbreakout.model.IndexSummary;
import com.chirag.longtermbreakout.model.IndicatorRow;
import com.chirag.longtermbreakout.model.IndicatorSeries;
import com.chirag.longtermbreakout.model.Peak;
import com.chirag.longtermbreakout.model.QuarterlyDurabilityRow;
import com.chirag.longtermbreakout.model.QuarterlySeries;
import com.chirag.longtermbreakout.model.StockData;
import com.chirag.longtermbreakout.model.StockDetailDocument;
import com.chirag.longtermbreakout.model.StockDetailEntity;
import com.chirag.longtermbreakout.model.StockSummary;
import com.chirag.longtermbreakout.model.SummaryBreakoutEvent;
import com.chirag.longtermbreakout.model.SummaryDocument;
import com.chirag.longtermbreakout.model.WeeklySeries;
import com.chirag.screener.common.model.CompanyAttributes;
import com.chirag.screener.common.model.IndexDefinition;
import com.chirag.screener.common.model.IndexWeeklyPoint;
import com.chirag.screener.common.model.ScreenerEntityRef;
import com.chirag.screener.common.model.WeeklyPricePoint;
import com.chirag.screener.common.util.WeekDates;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

/**
 * Assembles summary, flat breakout analysis data, and per-entity detail
 * documents from collected stock and index series.
 */
public final class DatasetAssembler {

    private static final Logger LOGGER = LoggerFactory.getLogger(DatasetAssembler.class);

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

    private final DurabilityService durabilityService;
    private final IndicatorService indicatorService;
    private final PeakBreakoutAnalyzer analyzer;

    public DatasetAssembler() {
        this(new DurabilityService(), new IndicatorService());
    }

    public DatasetAssembler(DurabilityService durabilityService, IndicatorService indicatorService) {
        this.durabilityService = Objects.requireNonNull(durabilityService, "durabilityService");
        this.indicatorService = Objects.requireNonNull(indicatorService, "indicatorService");
        this.analyzer = new PeakBreakoutAnalyzer(durabilityService);
    }

    public record AssembledDataset(
            SummaryDocument summary,
            BreakoutsDocument breakouts,
            Map<String, StockDetailDocument> stockDetails,
            Map<String, IndexDetailDocument> indexDetails) {

        public AssembledDataset {
            Objects.requireNonNull(summary, "summary");
            Objects.requireNonNull(breakouts, "breakouts");
            stockDetails = Collections.unmodifiableMap(new LinkedHashMap<>(stockDetails));
            indexDetails = Collections.unmodifiableMap(new LinkedHashMap<>(indexDetails));
        }
    }

    public AssembledDataset assemble(
            IndicesConfig indicesConfig,
            List<IndexData> collectedIndices,
            List<StockData> collectedStocks,
            DataQuality dataQuality,
            Instant now) {
        Objects.requireNonNull(indicesConfig, "indicesConfig");
        Objects.requireNonNull(collectedIndices, "collectedIndices");
        Objects.requireNonNull(collectedStocks, "collectedStocks");
        Objects.requireNonNull(dataQuality, "dataQuality");
        Objects.requireNonNull(now, "now");

        IndexDefinition benchmarkDefinition = indicesConfig.benchmark();
        Map<String, IndexData> indicesById = new LinkedHashMap<>();
        for (IndexData indexData : collectedIndices) {
            indicesById.put(indexData.definition().id(), indexData);
        }
        IndexData benchmarkData = indicesById.get(benchmarkDefinition.id());
        if (benchmarkData == null) {
            throw new IllegalStateException(
                    "Collected indices do not include momentum benchmark '" + benchmarkDefinition.id() + "'");
        }

        LocalDate cutoff = WeekDates.completedWeekCutoff(now);
        List<IndexWeeklyPoint> benchmarkCompleted = WeekDates.upToDate(
                benchmarkData.weeklyPoints(), IndexWeeklyPoint::date, cutoff);
        if (benchmarkCompleted.isEmpty()) {
            throw new IllegalStateException(
                    "Benchmark index '" + benchmarkDefinition.id()
                            + "' has no completed weekly observations on or before " + cutoff);
        }
        LocalDate asOfWeek = benchmarkCompleted.get(benchmarkCompleted.size() - 1).date();
        List<LocalDate> benchmarkDates = benchmarkCompleted.stream().map(IndexWeeklyPoint::date).toList();
        List<Double> benchmarkCloses = benchmarkCompleted.stream().map(IndexWeeklyPoint::price).toList();
        String generatedAt = LocalDateTime.ofInstant(now, WeekDates.IST)
                .withNano(0)
                .format(DateTimeFormatter.ISO_LOCAL_DATE_TIME);

        List<IndexSummary> indexSummaries = new ArrayList<>();
        Map<String, IndexDetailDocument> indexDetails = new LinkedHashMap<>();
        for (IndexDefinition definition : indicesConfig.indices()) {
            IndexData indexData = indicesById.get(definition.id());
            if (indexData == null) {
                continue;
            }
            List<IndexWeeklyPoint> points = WeekDates.upToDate(
                    indexData.weeklyPoints(), IndexWeeklyPoint::date, asOfWeek);
            if (points.isEmpty()) {
                LOGGER.warn("Skipping index '{}' because it has no weekly points on or before {}",
                        definition.id(), asOfWeek);
                continue;
            }
            List<LocalDate> dates = points.stream().map(IndexWeeklyPoint::date).toList();
            List<Double> closes = points.stream().map(IndexWeeklyPoint::price).toList();
            boolean isBenchmark = definition.id().equals(benchmarkDefinition.id());
            IndicatorSeries series = indicatorService.computeSeries(
                    dates, closes, null, benchmarkDates, benchmarkCloses, isBenchmark);
            PeakBreakoutAnalyzer.AnalysisResult analysis = analyzer.analyze(
                    series, asOfWeek, "index:" + definition.id(), List.of());

            WeeklySeries weeklySeries = buildIndexWeekly(series);
            List<Peak> peaks = analysis.peaks().stream()
                    .map(peak -> new Peak(peak.date(), peak.price(), peak.status(), peak.breakoutDate()))
                    .toList();
            List<BreakoutEvent> breakouts = analysis.breakouts().stream()
                    .map(DatasetAssembler::toDetailBreakout)
                    .toList();
            IndexDetailEntity entity = new IndexDetailEntity(
                    "index:" + definition.id(),
                    "index",
                    definition.id(),
                    definition.name(),
                    definition.screenerCompanyId());
            indexDetails.put(definition.id(), new IndexDetailDocument(
                    2, generatedAt, entity, asOfWeek, weeklySeries, peaks, breakouts));

            IndicatorRow latest = series.row(series.size() - 1);
            boolean isBreakoutThisWeek = analysis.breakouts().stream()
                    .anyMatch(event -> event.breakoutDate().equals(asOfWeek));
            indexSummaries.add(new IndexSummary(
                    "index:" + definition.id(),
                    "index",
                    definition.id(),
                    definition.name(),
                    definition.screenerCompanyId(),
                    "details/indices/" + definition.id() + ".json",
                    latest.date(),
                    latest.price(),
                    latest.momentumScore(),
                    isBreakoutThisWeek,
                    analysis.breakouts().size()));
        }

        List<StockData> sortedStocks = new ArrayList<>(collectedStocks);
        sortedStocks.sort((left, right) -> {
            int byId = compareNumericIds(
                    left.entity().screenerCompanyId(), right.entity().screenerCompanyId());
            if (byId != 0) {
                return byId;
            }
            return left.entity().companyCode().compareTo(right.entity().companyCode());
        });

        List<StockSummary> stockSummaries = new ArrayList<>();
        Map<String, StockDetailDocument> stockDetails = new LinkedHashMap<>();
        List<AnalysisBreakoutEvent> flatBreakouts = new ArrayList<>();

        for (StockData stock : sortedStocks) {
            ScreenerEntityRef entityRef = stock.entity();
            List<WeeklyPricePoint> points = WeekDates.upToDate(
                    stock.weeklyPrices(), WeeklyPricePoint::date, asOfWeek);
            if (points.isEmpty()) {
                dataQuality.recordSkippedStock(
                        entityRef, "no weekly prices on or before asOfWeek " + asOfWeek);
                continue;
            }
            List<LocalDate> dates = points.stream().map(WeeklyPricePoint::date).toList();
            List<Double> closes = points.stream().map(WeeklyPricePoint::price).toList();
            List<Double> volumes = points.stream().map(WeeklyPricePoint::volume).toList();
            IndicatorSeries series = indicatorService.computeSeries(
                    dates, closes, volumes, benchmarkDates, benchmarkCloses, false);
            List<QuarterlyDurabilityRow> quarterlyRows = durabilityService.compute(stock.quarterlyResults());
            PeakBreakoutAnalyzer.AnalysisResult analysis = analyzer.analyze(
                    series, asOfWeek, "stock:" + entityRef.screenerCompanyId(), quarterlyRows);

            WeeklySeries weeklySeries = buildStockWeekly(series);
            QuarterlySeries quarterlySeries = buildQuarterly(quarterlyRows);
            List<Peak> peaks = analysis.peaks().stream()
                    .map(peak -> new Peak(peak.date(), peak.price(), peak.status(), peak.breakoutDate()))
                    .toList();
            List<BreakoutEvent> detailBreakouts = analysis.breakouts().stream()
                    .map(DatasetAssembler::toDetailBreakout)
                    .toList();

            CompanyAttributes attributes = stock.attributes();
            Double marketCap = attributes == null ? null : attributes.marketCap();
            Double peRatio = attributes == null ? null : attributes.peRatio();
            String description = attributes == null ? null : attributes.description();
            String companyId = entityRef.screenerCompanyId();
            StockDetailEntity detailEntity = new StockDetailEntity(
                    "stock:" + companyId,
                    "stock",
                    companyId,
                    entityRef.companyCode(),
                    entityRef.companyName(),
                    entityRef.companyLink(),
                    marketCap,
                    peRatio,
                    description);
            stockDetails.put(companyId, new StockDetailDocument(
                    2, generatedAt, detailEntity, asOfWeek, weeklySeries, quarterlySeries, peaks, detailBreakouts));

            List<SummaryBreakoutEvent> thisWeekBreakouts = analysis.breakouts().stream()
                    .filter(event -> event.breakoutDate().equals(asOfWeek))
                    .map(event -> new SummaryBreakoutEvent(
                            event.eventId(),
                            event.peakDate(),
                            event.peakPrice(),
                            event.breakoutDate(),
                            event.entryPrice(),
                            event.weeksToBreak(),
                            event.isLongTerm(),
                            event.isAth(),
                            event.status(),
                            event.exitDate(),
                            event.exitPrice(),
                            event.holdWeeks(),
                            event.returnPct(),
                            event.cagrPct(),
                            event.momentumScore(),
                            event.fundamentalsScore()))
                    .toList();
            boolean isLongTermBreakoutThisWeek = thisWeekBreakouts.stream()
                    .anyMatch(SummaryBreakoutEvent::isLongTerm);
            int longTermBreakoutCount = (int) analysis.breakouts().stream()
                    .filter(PeakBreakoutAnalyzer.AnalyzedBreakout::isLongTerm)
                    .count();
            int openTradeCount = (int) analysis.breakouts().stream()
                    .filter(event -> event.isLongTerm() && "OPEN".equals(event.status()))
                    .count();
            IndicatorRow latest = series.row(series.size() - 1);
            Double latestFundamentalsScore = quarterlyRows.isEmpty()
                    ? null
                    : quarterlyRows.get(quarterlyRows.size() - 1).fundamentalsScore();
            stockSummaries.add(new StockSummary(
                    "stock:" + companyId,
                    "stock",
                    companyId,
                    entityRef.companyCode(),
                    entityRef.companyName(),
                    entityRef.companyLink(),
                    "details/stocks/" + companyId + ".json",
                    marketCap,
                    peRatio,
                    latest.date(),
                    latest.price(),
                    latest.momentumScore(),
                    latestFundamentalsScore,
                    isLongTermBreakoutThisWeek,
                    thisWeekBreakouts,
                    longTermBreakoutCount,
                    openTradeCount));

            for (PeakBreakoutAnalyzer.AnalyzedBreakout event : analysis.breakouts()) {
                flatBreakouts.add(new AnalysisBreakoutEvent(
                        event.eventId(),
                        companyId,
                        entityRef.companyCode(),
                        entityRef.companyName(),
                        marketCap,
                        event.peakDate(),
                        event.peakPrice(),
                        event.breakoutDate(),
                        event.breakoutDate().getYear(),
                        event.entryPrice(),
                        event.weeksToBreak(),
                        event.isLongTerm(),
                        event.isAth(),
                        event.status(),
                        event.exitDate(),
                        event.exitPrice(),
                        event.holdWeeks(),
                        event.returnPct(),
                        event.cagrPct(),
                        event.momentumScore(),
                        event.fundamentalsScore(),
                        event.fundamentalsQuarter(),
                        event.salesDurability(),
                        event.netProfitDurability()));
            }
        }

        flatBreakouts.sort(Comparator
                .comparing(AnalysisBreakoutEvent::breakoutDate, Comparator.reverseOrder())
                .thenComparing(Comparator.comparingInt(AnalysisBreakoutEvent::weeksToBreak).reversed())
                .thenComparing(AnalysisBreakoutEvent::eventId));

        BenchmarkSummary benchmarkSummary = new BenchmarkSummary(
                benchmarkDefinition.id(),
                benchmarkDefinition.name(),
                benchmarkDefinition.screenerCompanyId());
        DataQualitySummary dataQualitySummary = new DataQualitySummary(
                dataQuality.skippedStocks(), dataQuality.stocksWithMissingFundamentals());
        SummaryDocument summary = new SummaryDocument(
                2,
                generatedAt,
                asOfWeek,
                benchmarkDates,
                benchmarkSummary,
                stockSummaries.size(),
                indexSummaries.size(),
                dataQualitySummary,
                stockSummaries,
                indexSummaries);
        BreakoutsDocument breakoutsDocument = new BreakoutsDocument(
                2, generatedAt, asOfWeek, flatBreakouts);
        return new AssembledDataset(summary, breakoutsDocument, stockDetails, indexDetails);
    }

    private static BreakoutEvent toDetailBreakout(PeakBreakoutAnalyzer.AnalyzedBreakout event) {
        return new BreakoutEvent(
                event.eventId(),
                event.peakDate(),
                event.peakPrice(),
                event.breakoutDate(),
                event.entryPrice(),
                event.weeksToBreak(),
                event.isLongTerm(),
                event.isAth(),
                event.status(),
                event.exitDate(),
                event.exitPrice(),
                event.holdWeeks(),
                event.returnPct(),
                event.cagrPct(),
                event.momentumScore(),
                event.fundamentalsScore(),
                event.fundamentalsQuarter());
    }

    private static WeeklySeries buildStockWeekly(IndicatorSeries series) {
        List<List<Object>> rows = new ArrayList<>(series.size());
        for (IndicatorRow row : series.rows()) {
            rows.add(Arrays.asList(
                    row.date().toString(),
                    row.price(),
                    row.ema50(),
                    volumeCell(row.volume()),
                    row.volumeEma50(),
                    row.momentumScore()));
        }
        return new WeeklySeries(STOCK_WEEKLY_COLUMNS, rows);
    }

    private static WeeklySeries buildIndexWeekly(IndicatorSeries series) {
        List<List<Object>> rows = new ArrayList<>(series.size());
        for (IndicatorRow row : series.rows()) {
            rows.add(Arrays.asList(
                    row.date().toString(),
                    row.price(),
                    row.ema50(),
                    row.momentumScore()));
        }
        return new WeeklySeries(INDEX_WEEKLY_COLUMNS, rows);
    }

    private static QuarterlySeries buildQuarterly(List<QuarterlyDurabilityRow> rows) {
        List<List<Object>> result = new ArrayList<>(rows.size());
        for (QuarterlyDurabilityRow row : rows) {
            result.add(Arrays.asList(
                    row.date().toString(),
                    row.sales(),
                    row.gpm(),
                    row.opm(),
                    row.npm(),
                    row.grossProfit(),
                    row.operatingProfit(),
                    row.netProfit(),
                    row.salesTtm(),
                    row.grossProfitTtm(),
                    row.operatingProfitTtm(),
                    row.netProfitTtm(),
                    row.salesDurability(),
                    row.grossProfitDurability(),
                    row.operatingProfitDurability(),
                    row.netProfitDurability(),
                    row.fundamentalsScore(),
                    row.priorQuarterCount()));
        }
        return new QuarterlySeries(QUARTERLY_COLUMNS, result);
    }

    private static Object volumeCell(Double volume) {
        if (volume == null) {
            return null;
        }
        if (volume == Math.rint(volume)
                && volume >= Long.MIN_VALUE
                && volume <= Long.MAX_VALUE) {
            return volume.longValue();
        }
        return volume;
    }

    private static int compareNumericIds(String left, String right) {
        try {
            return Long.compare(Long.parseLong(left), Long.parseLong(right));
        } catch (NumberFormatException ignored) {
            return left.compareTo(right);
        }
    }

}

