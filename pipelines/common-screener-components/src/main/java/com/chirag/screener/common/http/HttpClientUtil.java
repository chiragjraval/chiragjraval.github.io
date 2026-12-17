package com.chirag.screener.common.http;

import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.time.Duration;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.LockSupport;

/**
 * Shared Screener HTTP client with pacing, retries for transient failures
 * (429/5xx/network errors) and exponential backoff with jitter.
 */
public class HttpClientUtil implements HttpTransport {

    public static final String DEFAULT_USER_AGENT =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                    + "(KHTML, like Gecko) Chrome/124.0 Safari/537.36";

    public static final int DEFAULT_MAX_ATTEMPTS = 5;
    public static final long DEFAULT_INITIAL_BACKOFF_MILLIS = 2_000L;
    public static final long DEFAULT_MAX_BACKOFF_MILLIS = 60_000L;
    public static final long DEFAULT_REQUEST_INTERVAL_MILLIS = 300L;
    private static final long RETRY_JITTER_MILLIS = 500L;

    private static final Logger logger = LoggerFactory.getLogger(HttpClientUtil.class);

    private final OkHttpClient client;
    private final int maxAttempts;
    private final long initialBackoffMillis;
    private final long maxBackoffMillis;
    private final long requestIntervalNanos;
    private final Object pacingLock = new Object();
    private boolean requestStarted;
    private long previousRequestAtNanos;

    public HttpClientUtil() {
        this(
                DEFAULT_MAX_ATTEMPTS,
                DEFAULT_INITIAL_BACKOFF_MILLIS,
                DEFAULT_MAX_BACKOFF_MILLIS,
                DEFAULT_REQUEST_INTERVAL_MILLIS);
    }

    public HttpClientUtil(
            int maxAttempts,
            long initialBackoffMillis,
            long maxBackoffMillis,
            long requestIntervalMillis) {
        if (maxAttempts < 1) {
            throw new IllegalArgumentException("maxAttempts must be positive");
        }
        if (initialBackoffMillis < 0 || maxBackoffMillis < initialBackoffMillis) {
            throw new IllegalArgumentException("Backoff durations must be non-negative and max >= initial");
        }
        if (requestIntervalMillis < 0) {
            throw new IllegalArgumentException("requestIntervalMillis must not be negative");
        }
        this.maxAttempts = maxAttempts;
        this.initialBackoffMillis = initialBackoffMillis;
        this.maxBackoffMillis = maxBackoffMillis;
        this.requestIntervalNanos = TimeUnit.MILLISECONDS.toNanos(requestIntervalMillis);
        this.client = new OkHttpClient.Builder()
                .connectTimeout(Duration.ofSeconds(15))
                .readTimeout(Duration.ofSeconds(30))
                .callTimeout(Duration.ofSeconds(45))
                .build();
    }

    /**
     * Fetches a URL using default headers.
     *
     * @throws IOException if the request fails after all retry attempts or gets a non-retryable status
     */
    @Override
    public String fetch(String url) throws IOException {
        return fetch(url, Map.of());
    }

    /**
     * Fetches a URL with optional request headers. Caller headers override defaults.
     *
     * @throws IOException if the request fails after all retry attempts or gets a non-retryable status
     */
    @Override
    public String fetch(String url, Map<String, String> headers) throws IOException {
        Objects.requireNonNull(url, "url");
        Request.Builder builder = new Request.Builder()
                .url(url)
                .get()
                .header("User-Agent", DEFAULT_USER_AGENT)
                .header("Accept", "application/json, text/html;q=0.9, */*;q=0.8")
                .header("Accept-Language", "en-US,en;q=0.9");
        if (headers != null) {
            headers.forEach(builder::header);
        }
        Request request = builder.build();

        IOException lastFailure = null;
        long backoffMillis = initialBackoffMillis;

        for (int attempt = 1; attempt <= maxAttempts; attempt++) {
            try {
                pace();
                try (Response response = client.newCall(request).execute()) {
                    if (response.isSuccessful() && response.body() != null) {
                        return response.body().string();
                    }

                    int status = response.code();
                    if (status < 200 || status >= 300) {
                        lastFailure = new IOException("HTTP " + status + " from " + request.url());
                        if (status != 429 && status < 500) {
                            throw new NonRetryableHttpException(lastFailure.getMessage());
                        }
                    } else {
                        throw new NonRetryableHttpException(
                                "Empty response body (HTTP " + status + ") from " + request.url());
                    }
                }
            } catch (NonRetryableHttpException exception) {
                logger.warn("Non-retryable HTTP failure for {}: {}", url, exception.getMessage());
                throw exception;
            } catch (IOException exception) {
                lastFailure = exception;
            }

            if (attempt < maxAttempts) {
                long jitterMillis = ThreadLocalRandom.current().nextLong(RETRY_JITTER_MILLIS);
                long retryDelayMillis = Math.min(backoffMillis + jitterMillis, maxBackoffMillis);
                logger.warn(
                        "HTTP request attempt {}/{} failed for {}; retrying after {} ms: {}",
                        attempt, maxAttempts, url, retryDelayMillis,
                        lastFailure != null ? lastFailure.getMessage() : "unknown");
                sleep(retryDelayMillis, url);
                backoffMillis = Math.min(backoffMillis * 2, maxBackoffMillis);
            }
        }

        throw new IOException(
                "Request failed after " + maxAttempts + " attempts: " + url,
                lastFailure);
    }

    private void pace() throws IOException {
        synchronized (pacingLock) {
            long now = System.nanoTime();
            long waitNanos = previousRequestAtNanos + requestIntervalNanos - now;
            while (requestStarted && waitNanos > 0) {
                LockSupport.parkNanos(waitNanos);
                if (Thread.interrupted()) {
                    Thread.currentThread().interrupt();
                    throw new IOException("Interrupted while pacing HTTP request");
                }
                now = System.nanoTime();
                waitNanos = previousRequestAtNanos + requestIntervalNanos - now;
            }
            previousRequestAtNanos = System.nanoTime();
            requestStarted = true;
        }
    }

    private static void sleep(long millis, String url) throws IOException {
        if (millis <= 0) {
            return;
        }
        try {
            TimeUnit.MILLISECONDS.sleep(millis);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new IOException("Interrupted while retrying " + url, exception);
        }
    }

    @Override
    public void close() {
        client.dispatcher().executorService().shutdown();
        client.connectionPool().evictAll();
    }

    private static final class NonRetryableHttpException extends IOException {
        private NonRetryableHttpException(String message) {
            super(message);
        }
    }
}
