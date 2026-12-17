package com.chirag.screener.common.extractor.company;

import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.jsoup.select.Elements;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.function.Function;

/**
 * Extracts the company description/about text from a Screener company page.
 */
public class CompanyDescriptionExtractor implements Function<Document, String> {

    private static final Logger logger = LoggerFactory.getLogger(CompanyDescriptionExtractor.class);

    @Override
    public String apply(Document document) {
        try {
            Element descriptionElement = document.selectFirst(
                    "div[class*='description'], div[class*='about'], div[class*='overview']");
            if (descriptionElement != null) {
                String text = descriptionElement.text().trim();
                if (!text.isEmpty()) {
                    return text;
                }
            }

            for (Element paragraph : document.select("p")) {
                String text = paragraph.text().trim();
                if (text.length() > 50) {
                    return text;
                }
            }
        } catch (Exception exception) {
            logger.debug("Error extracting company description: {}", exception.getMessage());
        }
        return "";
    }
}
