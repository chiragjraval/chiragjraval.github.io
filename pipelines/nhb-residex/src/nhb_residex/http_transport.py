"""HTTP transport for NHB Residex pipeline (fixture + live)."""

from __future__ import annotations

import logging
import random
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Protocol

LOGGER = logging.getLogger(__name__)


class HttpTransport(Protocol):
    def get(self, url: str, headers: dict[str, str]) -> str: ...
    def post_form(self, url: str, headers: dict[str, str], form: dict[str, str]) -> str: ...
    def close(self) -> None: ...


class FixtureHttpTransport:
    """Serves NHB fixture files only. No Screener/index endpoints."""

    def __init__(self, fixture_root: str | Path):
        self.fixture_root = Path(fixture_root).resolve()

    def get(self, url: str, headers: dict[str, str]) -> str:
        parsed = urllib.parse.urlsplit(url)
        path = parsed.path
        if path.endswith("/ApplicationUtilities/GetState"):
            return self._read("nhb/states.json")
        if path.endswith("/ApplicationUtilities/GetCity"):
            params = dict(urllib.parse.parse_qsl(parsed.query))
            state_id = params.get("State")
            if not state_id or not state_id.replace("_", "").replace("-", "").isalnum():
                raise IOError(f"Fixture request is missing a valid State parameter: {url}")
            return self._read(f"nhb/cities-{state_id}.json")
        if "/api/company/" in path:
            raise IOError(f"No fixture for GET {url} (Screener index fetch is not allowed in NHB pipeline)")
        raise IOError(f"No fixture for GET {url}")

    def post_form(self, url: str, headers: dict[str, str], form: dict[str, str]) -> str:
        parsed = urllib.parse.urlsplit(url)
        path = parsed.path
        if not path.endswith("Get_NHBResiCersai_PriceTrend"):
            raise IOError(f"No fixture for POST {url}")
        if form.get("reporttype") != "CITY" or form.get("lookup") != "HFC" or form.get("pricemtdid") != "2":
            raise IOError("Fixture request uses unsupported NHB report parameters")
        city_id = form.get("cityid")
        if not city_id or not city_id.replace("_", "").replace("-", "").isalnum():
            raise IOError("Fixture request is missing a valid cityid")
        if "DashboardBY2024" in path:
            base_year = "2024"
        elif "DashboardBY2018" in path:
            base_year = "2018"
        elif "DashboardBY2013" in path:
            base_year = "2013"
        else:
            raise IOError(f"No NHB base-year fixture for {url}")
        return self._read(f"nhb/trend-{city_id}-{base_year}.json")

    def _read(self, relative_path: str) -> str:
        fixture = (self.fixture_root / relative_path).resolve()
        if not fixture.is_relative_to(self.fixture_root) or not fixture.is_file():
            raise IOError(f"Missing fixture: {fixture}")
        return fixture.read_text(encoding="utf-8")

    def close(self) -> None:
        return None


class RetryingHttpTransport:
    """Live HTTP transport with pacing, retries, and bounded backoff."""

    def __init__(
        self,
        *,
        max_attempts: int = 5,
        initial_backoff_ms: int = 2000,
        max_backoff_ms: int = 60000,
        request_interval_ms: int = 500,
        timeout_seconds: float = 45.0,
    ):
        if max_attempts < 1:
            raise ValueError("max_attempts must be positive")
        if initial_backoff_ms < 0 or max_backoff_ms < initial_backoff_ms:
            raise ValueError("Backoff durations must be non-negative and max >= initial")
        if request_interval_ms < 0:
            raise ValueError("request_interval_ms must not be negative")
        self.max_attempts = max_attempts
        self.initial_backoff_ms = initial_backoff_ms
        self.max_backoff_ms = max_backoff_ms
        self.request_interval_ms = request_interval_ms
        self.timeout_seconds = timeout_seconds
        self._last_request_at: float | None = None

    def get(self, url: str, headers: dict[str, str]) -> str:
        req = urllib.request.Request(url, headers=headers, method="GET")
        return self._execute(req)

    def post_form(self, url: str, headers: dict[str, str], form: dict[str, str]) -> str:
        data = urllib.parse.urlencode(form).encode("utf-8")
        req_headers = {**headers, "Content-Type": "application/x-www-form-urlencoded"}
        req = urllib.request.Request(url, data=data, headers=req_headers, method="POST")
        return self._execute(req)

    def close(self) -> None:
        return None

    def _pace(self) -> None:
        if self.request_interval_ms <= 0:
            return
        now = time.monotonic()
        if self._last_request_at is not None:
            wait = (self.request_interval_ms / 1000.0) - (now - self._last_request_at)
            if wait > 0:
                time.sleep(wait)
        self._last_request_at = time.monotonic()

    def _execute(self, request: urllib.request.Request) -> str:
        last_failure: Exception | None = None
        backoff_ms = self.initial_backoff_ms
        for attempt in range(1, self.max_attempts + 1):
            try:
                self._pace()
                with urllib.request.urlopen(request, timeout=self.timeout_seconds) as response:
                    status = getattr(response, "status", 200)
                    body = response.read()
                    if 200 <= status < 300:
                        return body.decode("utf-8")
                    last_failure = IOError(f"HTTP {status} from {request.full_url}")
                    if status != 429 and status < 500:
                        raise last_failure
            except urllib.error.HTTPError as exc:
                last_failure = IOError(f"HTTP {exc.code} from {request.full_url}")
                if exc.code != 429 and exc.code < 500:
                    raise last_failure from exc
            except Exception as exc:
                if isinstance(exc, IOError) and str(exc).startswith("HTTP ") and "429" not in str(exc) and not any(f"HTTP {c}" in str(exc) for c in range(500, 600)):
                    pass
                last_failure = exc if isinstance(exc, Exception) else Exception(str(exc))

            if attempt < self.max_attempts:
                retry_delay_ms = min(backoff_ms + random.randint(0, 500), self.max_backoff_ms)
                LOGGER.warning(
                    "HTTP request attempt %s/%s failed for %s; retrying after %s ms: %s",
                    attempt, self.max_attempts, request.full_url, retry_delay_ms, last_failure,
                )
                time.sleep(retry_delay_ms / 1000.0)
                backoff_ms = min(backoff_ms * 2, self.max_backoff_ms)

        raise IOError(f"Request failed after {self.max_attempts} attempts: {request.full_url}") from last_failure


class PlaywrightHttpTransport:
    """Live NHB transport using a real browser context to bypass WAF/bot challenges."""

    def __init__(
        self,
        *,
        max_attempts: int = 5,
        initial_backoff_ms: int = 2000,
        max_backoff_ms: int = 60000,
        request_interval_ms: int = 500,
        timeout_seconds: float = 45.0,
        headless: bool = True,
    ):
        if max_attempts < 1:
            raise ValueError("max_attempts must be positive")
        if initial_backoff_ms < 0 or max_backoff_ms < initial_backoff_ms:
            raise ValueError("Backoff durations must be non-negative and max >= initial")
        if request_interval_ms < 0:
            raise ValueError("request_interval_ms must not be negative")
        self.max_attempts = max_attempts
        self.initial_backoff_ms = initial_backoff_ms
        self.max_backoff_ms = max_backoff_ms
        self.request_interval_ms = request_interval_ms
        self.timeout_seconds = timeout_seconds
        self._last_request_at: float | None = None
        self._playwright = None
        self._browser = None
        self._context = None
        self._page = None
        self._headless = headless

    def _ensure_page(self):
        if self._page is not None:
            return self._page
        try:
            from playwright.sync_api import sync_playwright
        except Exception as exc:
            raise RuntimeError(
                "Playwright is required for live NHB collection. Install with `pip install playwright` "
                "and `python -m playwright install --with-deps chromium`."
            ) from exc
        self._playwright = sync_playwright().start()
        # Prefer bundled chromium; fall back to system edge/chrome if available.
        launch_errors = []
        for kwargs in (
            {"headless": self._headless},
            {"channel": "msedge", "headless": self._headless},
            {"channel": "chrome", "headless": self._headless},
        ):
            try:
                self._browser = self._playwright.chromium.launch(**kwargs)
                break
            except Exception as exc:
                launch_errors.append(str(exc))
        if self._browser is None:
            raise RuntimeError(f"Could not launch browser for Playwright transport: {launch_errors}")
        self._context = self._browser.new_context()
        self._page = self._context.new_page()
        # Establish session/cookies.
        self._page.goto(
            "https://residex.nhbonline.org.in/DashboardBY2024/DashboardBY2024",
            wait_until="domcontentloaded",
            timeout=int(self.timeout_seconds * 1000),
        )
        return self._page

    def get(self, url: str, headers: dict[str, str]) -> str:
        return self._request("GET", url, headers=headers, form=None)

    def post_form(self, url: str, headers: dict[str, str], form: dict[str, str]) -> str:
        return self._request("POST", url, headers=headers, form=form)

    def close(self) -> None:
        try:
            if self._context is not None:
                self._context.close()
        finally:
            try:
                if self._browser is not None:
                    self._browser.close()
            finally:
                if self._playwright is not None:
                    self._playwright.stop()
        self._page = None
        self._context = None
        self._browser = None
        self._playwright = None

    def _pace(self) -> None:
        if self.request_interval_ms <= 0:
            return
        now = time.monotonic()
        if self._last_request_at is not None:
            wait = (self.request_interval_ms / 1000.0) - (now - self._last_request_at)
            if wait > 0:
                time.sleep(wait)
        self._last_request_at = time.monotonic()

    def _request(self, method: str, url: str, *, headers: dict[str, str], form: dict[str, str] | None) -> str:
        last_failure: Exception | None = None
        backoff_ms = self.initial_backoff_ms
        for attempt in range(1, self.max_attempts + 1):
            try:
                self._pace()
                page = self._ensure_page()
                # Ensure we're on same origin before using relative/absolute fetch.
                result = page.evaluate(
                    """async ({method, url, headers, form}) => {
                        const opts = {method, headers: headers || {}};
                        if (form) {
                            const params = new URLSearchParams();
                            for (const [k,v] of Object.entries(form)) params.append(k, String(v));
                            opts.body = params.toString();
                            opts.headers = {...opts.headers, 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8'};
                        }
                        const r = await fetch(url, opts);
                        const text = await r.text();
                        return {status: r.status, text};
                    }""",
                    {"method": method, "url": url, "headers": headers, "form": form},
                )
                status = int(result["status"])
                text = str(result["text"])
                if 200 <= status < 300:
                    return text
                last_failure = IOError(f"HTTP {status} from {url}")
                if status != 429 and status < 500:
                    raise last_failure
            except Exception as exc:
                last_failure = exc

            if attempt < self.max_attempts:
                retry_delay_ms = min(backoff_ms + random.randint(0, 500), self.max_backoff_ms)
                LOGGER.warning(
                    "HTTP request attempt %s/%s failed for %s; retrying after %s ms: %s",
                    attempt, self.max_attempts, url, retry_delay_ms, last_failure,
                )
                time.sleep(retry_delay_ms / 1000.0)
                backoff_ms = min(backoff_ms * 2, self.max_backoff_ms)
                # Reset page on failure in case session died.
                try:
                    if self._page is not None:
                        self._page.goto(
                            "https://residex.nhbonline.org.in/DashboardBY2024/DashboardBY2024",
                            wait_until="domcontentloaded",
                            timeout=int(self.timeout_seconds * 1000),
                        )
                except Exception:
                    # Force full browser re-create on next attempt.
                    try:
                        self.close()
                    except Exception:
                        pass

        raise IOError(f"Request failed after {self.max_attempts} attempts: {url}") from last_failure
