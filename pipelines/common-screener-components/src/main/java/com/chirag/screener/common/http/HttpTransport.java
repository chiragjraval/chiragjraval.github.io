package com.chirag.screener.common.http;

import java.io.IOException;
import java.util.Map;

/**
 * Minimal HTTP transport abstraction shared by live and fixture-backed pipelines.
 */
public interface HttpTransport extends AutoCloseable {

    String fetch(String url, Map<String, String> headers) throws IOException;

    default String fetch(String url) throws IOException {
        return fetch(url, Map.of());
    }

    @Override
    default void close() {
    }
}
