package com.chirag.longtermbreakout.model;

import java.time.LocalDate;

/**
 * Strict 5-week neighbor peak classified as BROKEN or UNBROKEN.
 */
public record Peak(
        LocalDate peakDate,
        double peakPrice,
        String status,
        LocalDate breakoutDate) {
}
