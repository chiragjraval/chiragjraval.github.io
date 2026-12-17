package com.chirag.screener.common.http;

import okhttp3.mockwebserver.MockResponse;
import okhttp3.mockwebserver.MockWebServer;
import okhttp3.mockwebserver.RecordedRequest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class HttpClientUtilTest {

    private MockWebServer server;

    @AfterEach
    void tearDown() throws IOException {
        if (server != null) {
            server.shutdown();
        }
    }

    @Test
    void retriesTransientFailuresAndReturnsBody() throws Exception {
        server = new MockWebServer();
        server.enqueue(new MockResponse().setResponseCode(500).setBody("server error"));
        server.enqueue(new MockResponse().setResponseCode(429).setBody("rate limited"));
        server.enqueue(new MockResponse().setResponseCode(200).setBody("{\"ok\":true}"));
        server.start();

        try (HttpClientUtil client = new HttpClientUtil(3, 1, 5, 0)) {
            String body = client.fetch(
                    server.url("/data").toString(),
                    Map.of("X-Test-Header", "phase-1"));
            assertEquals("{\"ok\":true}", body);
        }

        assertEquals(3, server.getRequestCount());
        RecordedRequest firstRequest = server.takeRequest();
        assertTrue(firstRequest.getHeader("User-Agent").startsWith("Mozilla/5.0"));
        assertEquals("phase-1", firstRequest.getHeader("X-Test-Header"));
    }

    @Test
    void doesNotRetryNonRetryableClientErrors() throws Exception {
        server = new MockWebServer();
        server.enqueue(new MockResponse().setResponseCode(404).setBody("missing"));
        server.start();

        try (HttpClientUtil client = new HttpClientUtil(4, 1, 5, 0)) {
            IOException exception = assertThrows(
                    IOException.class,
                    () -> client.fetch(server.url("/missing").toString()));
            assertTrue(exception.getMessage().contains("HTTP 404"));
        }

        assertEquals(1, server.getRequestCount());
    }

    @Test
    void failsAfterExhaustingAttempts() throws Exception {
        server = new MockWebServer();
        server.enqueue(new MockResponse().setResponseCode(500));
        server.enqueue(new MockResponse().setResponseCode(503));
        server.start();

        try (HttpClientUtil client = new HttpClientUtil(2, 1, 2, 0)) {
            IOException exception = assertThrows(
                    IOException.class,
                    () -> client.fetch(server.url("/down").toString()));
            assertTrue(exception.getMessage().contains("after 2 attempts"));
        }

        assertEquals(2, server.getRequestCount());
    }

    @Test
    void pacesSequentialRequests() throws Exception {
        server = new MockWebServer();
        server.enqueue(new MockResponse().setResponseCode(200).setBody("one"));
        server.enqueue(new MockResponse().setResponseCode(200).setBody("two"));
        server.start();

        try (HttpClientUtil client = new HttpClientUtil(1, 0, 0, 60)) {
            long startedAt = System.nanoTime();
            assertEquals("one", client.fetch(server.url("/one").toString()));
            assertEquals("two", client.fetch(server.url("/two").toString()));
            long elapsedMillis = (System.nanoTime() - startedAt) / 1_000_000L;
            assertTrue(elapsedMillis >= 50, "Expected pacing delay, elapsed=" + elapsedMillis + "ms");
        }
    }

    @Test
    void rejectsInvalidConfiguration() {
        assertThrows(IllegalArgumentException.class, () -> new HttpClientUtil(0, 1, 1, 0));
        assertThrows(IllegalArgumentException.class, () -> new HttpClientUtil(1, -1, 1, 0));
        assertThrows(IllegalArgumentException.class, () -> new HttpClientUtil(1, 5, 2, 0));
        assertThrows(IllegalArgumentException.class, () -> new HttpClientUtil(1, 1, 1, -1));
    }
}
