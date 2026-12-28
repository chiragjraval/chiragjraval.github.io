package com.chirag.longtermbreakout.service;

import com.chirag.longtermbreakout.model.IndexSummary;
import com.chirag.longtermbreakout.model.SummaryDocument;
import com.chirag.longtermbreakout.testsupport.FixtureDatasetSupport;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class DatasetValidatorTest {

    private final DatasetValidator validator = new DatasetValidator();

    @Test
    void acceptsAssembledFixtureDataset() throws Exception {
        assertDoesNotThrow(() -> validator.validate(FixtureDatasetSupport.assembleFixtureDataset()));
    }

    @Test
    void rejectsWrongSchemaVersion() throws Exception {
        DatasetAssembler.AssembledDataset dataset = FixtureDatasetSupport.assembleFixtureDataset();
        SummaryDocument base = dataset.summary();
        SummaryDocument invalidSummary = new SummaryDocument(
                2,
                base.generatedAt(),
                base.asOfWeek(),
                base.weeklyDates(),
                base.benchmark(),
                base.totalStocks(),
                base.totalIndices(),
                base.dataQuality(),
                base.stocks(),
                base.indices());

        DatasetValidationException exception = assertThrows(
                DatasetValidationException.class,
                () -> validator.validate(new DatasetAssembler.AssembledDataset(
                        invalidSummary, dataset.breakouts(), dataset.stockDetails(), dataset.indexDetails())));
        assertTrue(exception.getMessage().contains("schemaVersion"));
    }

    @Test
    void rejectsNonFiniteNumbers() throws Exception {
        DatasetAssembler.AssembledDataset dataset = FixtureDatasetSupport.assembleFixtureDataset();
        SummaryDocument base = dataset.summary();
        IndexSummary original = base.indices().get(0);
        IndexSummary invalidIndex = new IndexSummary(
                original.id(),
                original.type(),
                original.indexId(),
                original.name(),
                original.screenerCompanyId(),
                original.screenerCompanyLink(),
                original.detailFile(),
                original.latestDate(),
                Double.NaN,
                original.latestMomentumScore(),
                original.isBreakoutThisWeek(),
                original.breakoutCount());
        SummaryDocument invalidSummary = new SummaryDocument(
                base.schemaVersion(),
                base.generatedAt(),
                base.asOfWeek(),
                base.weeklyDates(),
                base.benchmark(),
                base.totalStocks(),
                1,
                base.dataQuality(),
                base.stocks(),
                List.of(invalidIndex));

        DatasetValidationException exception = assertThrows(
                DatasetValidationException.class,
                () -> validator.validate(new DatasetAssembler.AssembledDataset(
                        invalidSummary, dataset.breakouts(), dataset.stockDetails(), dataset.indexDetails())));
        assertTrue(exception.getMessage().contains("latestPrice"));
    }

    @Test
    void rejectsMissingIndexScreenerLink() throws Exception {
        DatasetAssembler.AssembledDataset dataset = FixtureDatasetSupport.assembleFixtureDataset();
        SummaryDocument base = dataset.summary();
        IndexSummary original = base.indices().get(0);
        IndexSummary invalidIndex = new IndexSummary(
                original.id(),
                original.type(),
                original.indexId(),
                original.name(),
                original.screenerCompanyId(),
                " ",
                original.detailFile(),
                original.latestDate(),
                original.latestPrice(),
                original.latestMomentumScore(),
                original.isBreakoutThisWeek(),
                original.breakoutCount());
        SummaryDocument invalidSummary = new SummaryDocument(
                base.schemaVersion(),
                base.generatedAt(),
                base.asOfWeek(),
                base.weeklyDates(),
                base.benchmark(),
                base.totalStocks(),
                1,
                base.dataQuality(),
                base.stocks(),
                List.of(invalidIndex));

        DatasetValidationException exception = assertThrows(
                DatasetValidationException.class,
                () -> validator.validate(new DatasetAssembler.AssembledDataset(
                        invalidSummary, dataset.breakouts(), dataset.stockDetails(), dataset.indexDetails())));
        assertTrue(exception.getMessage().contains("screenerCompanyLink"));
    }

    @Test
    void rejectsMissingDetailDocument() throws Exception {
        DatasetAssembler.AssembledDataset dataset = FixtureDatasetSupport.assembleFixtureDataset();

        DatasetValidationException exception = assertThrows(
                DatasetValidationException.class,
                () -> validator.validate(new DatasetAssembler.AssembledDataset(
                        dataset.summary(), dataset.breakouts(), Map.of(), dataset.indexDetails())));
        assertTrue(exception.getMessage().contains("detail document is missing"));
    }
}
