package com.chirag.longtermbreakout.service;

/**
 * Raised when an assembled dataset violates the JSON data contracts or cannot
 * be serialized safely.
 */
public final class DatasetValidationException extends RuntimeException {

    public DatasetValidationException(String message) {
        super(message);
    }

    public DatasetValidationException(String message, Throwable cause) {
        super(message, cause);
    }
}
