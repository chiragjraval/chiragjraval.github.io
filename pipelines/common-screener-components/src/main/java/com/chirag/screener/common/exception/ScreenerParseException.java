package com.chirag.screener.common.exception;

/**
 * Raised when a Screener response cannot be parsed into the expected model.
 */
public class ScreenerParseException extends RuntimeException {

    public ScreenerParseException(String message) {
        super(message);
    }

    public ScreenerParseException(String message, Throwable cause) {
        super(message, cause);
    }
}
