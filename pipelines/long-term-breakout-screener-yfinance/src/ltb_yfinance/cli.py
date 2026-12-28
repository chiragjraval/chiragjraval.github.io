"""Command-line entry point for the yfinance Long-Term Breakout pipeline."""

from __future__ import annotations

import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Sequence

from .config import (
    DEFAULT_INDICES_FILE,
    DEFAULT_MAPPING_FILE,
    DEFAULT_OVERRIDES_FILE,
    DEFAULT_QUERY_LINK,
    DEFAULT_REQUEST_DELAY_MS,
    DEFAULT_SCREENER_FIXTURE_DIR,
    DEFAULT_YFINANCE_FIXTURE_DIR,
    PipelineConfig,
    default_output_dir,
)
from .pipeline import run
from .timeutils import log_message


def usage() -> str:
    return """Usage: python -m ltb_yfinance --live|--fixtures [-e TEST|DEV|PROD]
       [--confirm-prod] [--query-link URL] [--indices-file PATH]
       [--mapping-file PATH] [--overrides-file PATH]
       [--max-pages N] [--max-entities N] [--request-delay-ms MS]
       [--output-dir PATH] [--fixture-dir PATH] [--yfinance-fixture-dir PATH]
       [--cache-dir PATH] [--retry-failed] [--save-mapping|--no-save-mapping]
       [--now ISO_TIMESTAMP] [--min-bars N] [--shared-data-dir PATH] [--help]

  --live                  Fetch live Screener data and live yfinance daily history
  --fixtures              Use TEST-only fixture data (Screener HTML/JSON + yfinance CSVs)
  -e, --environment       TEST (default), DEV, or PROD
  --confirm-prod          Required with -e PROD (does not deploy/publish)
  --query-link            Screener universe query URL
  --indices-file          Path to existing indices.json (default: Java pipeline config)
  --mapping-file          Path to yfinance symbol mapping JSON
  --overrides-file        Path to corporate-action-overrides.json
  --max-pages N           Max Screener universe pages (default: 1 TEST/DEV, unlimited PROD)
  --max-entities N        Optional cap on stock entities
  --request-delay-ms MS   Delay between non-profile Screener requests
                          (default: 1000 ms; profile pages use 2000 ms)
  --output-dir PATH       Output directory (default: data/long-term-breakout-screener/yfinance/<env>)
  --fixture-dir PATH      Screener fixture root for --fixtures
  --yfinance-fixture-dir  yfinance daily CSV fixture root for --fixtures
  --cache-dir PATH        Optional yfinance normalized-daily cache directory
  --retry-failed          Retry failed/unresolved stock mappings and merge into existing output
  --save-mapping          Persist mapping status updates (default: on for --live, off for --fixtures)
  --no-save-mapping       Do not persist mapping status updates
  --now ISO_TIMESTAMP     Deterministic run timestamp (testing/reproduction)
  --min-bars N            Minimum usable daily bars per yfinance exchange candidate (default: 2)
  --shared-data-dir PATH  Run strategy only from a shared yfinance-screener-data artifact (no live fetch)
  -h, --help              Show this help
"""


def parse_args(argv: Sequence[str]) -> PipelineConfig:
    environment = "TEST"
    mode: str | None = None
    confirm_prod = False
    help_flag = False
    query_link = DEFAULT_QUERY_LINK
    indices_file = DEFAULT_INDICES_FILE
    mapping_file: Path | None = None
    overrides_file = DEFAULT_OVERRIDES_FILE
    max_pages: int | None = None
    max_entities: int | None = None
    request_delay_ms = DEFAULT_REQUEST_DELAY_MS
    output_dir: Path | None = None
    fixture_dir = DEFAULT_SCREENER_FIXTURE_DIR
    yfinance_fixture_dir = DEFAULT_YFINANCE_FIXTURE_DIR
    retry_failed = False
    cache_dir: Path | None = None
    save_mapping: bool | None = None
    fixed_now: datetime | None = None
    min_bars = 2
    yfinance_max_attempts = 3
    yfinance_backoff_seconds = 1.0
    shared_data_dir: Path | None = None

    def require_value(index: int, option: str) -> str:
        if index >= len(argv):
            raise ValueError(f"Missing value for {option}")
        return str(argv[index])

    index = 0
    while index < len(argv):
        option = argv[index]
        if option in {"-e", "--environment"}:
            value = require_value(index + 1, option).strip().upper()
            if value not in {"TEST", "DEV", "PROD"}:
                raise ValueError("--environment must be TEST, DEV, or PROD")
            environment = value
            index += 2
        elif option == "--live":
            if mode == "fixtures":
                raise ValueError("Use either --live or --fixtures, not both")
            mode = "live"
            index += 1
        elif option == "--fixtures":
            if mode == "live":
                raise ValueError("Use either --live or --fixtures, not both")
            mode = "fixtures"
            index += 1
        elif option == "--confirm-prod":
            confirm_prod = True
            index += 1
        elif option == "--query-link":
            value = require_value(index + 1, option).strip()
            if not value:
                raise ValueError("--query-link must not be blank")
            query_link = value
            index += 2
        elif option == "--indices-file":
            indices_file = Path(require_value(index + 1, option).strip())
            index += 2
        elif option == "--mapping-file":
            mapping_file = Path(require_value(index + 1, option).strip())
            index += 2
        elif option == "--overrides-file":
            overrides_file = Path(require_value(index + 1, option).strip())
            index += 2
        elif option == "--max-pages":
            max_pages = _positive_int(require_value(index + 1, option), option)
            index += 2
        elif option == "--max-entities":
            max_entities = _positive_int(require_value(index + 1, option), option)
            index += 2
        elif option == "--request-delay-ms":
            request_delay_ms = _nonnegative_int(require_value(index + 1, option), option)
            index += 2
        elif option == "--output-dir":
            value = require_value(index + 1, option).strip()
            if not value:
                raise ValueError("--output-dir must not be blank")
            output_dir = Path(value)
            index += 2
        elif option == "--fixture-dir":
            fixture_dir = Path(require_value(index + 1, option).strip())
            index += 2
        elif option == "--yfinance-fixture-dir":
            yfinance_fixture_dir = Path(require_value(index + 1, option).strip())
            index += 2
        elif option == "--cache-dir":
            cache_dir = Path(require_value(index + 1, option).strip())
            index += 2
        elif option == "--retry-failed":
            retry_failed = True
            index += 1
        elif option == "--save-mapping":
            save_mapping = True
            index += 1
        elif option == "--no-save-mapping":
            save_mapping = False
            index += 1
        elif option == "--now":
            fixed_now = _parse_datetime(require_value(index + 1, option))
            index += 2
        elif option == "--min-bars":
            min_bars = _positive_int(require_value(index + 1, option), option)
            index += 2
        elif option in {"-h", "--help"}:
            help_flag = True
            index += 1
        else:
            raise ValueError(f"Unknown option: {option}")

    if not help_flag:
        if mode is None:
            raise ValueError(
                "--live is required for network requests (or use --fixtures for TEST-only fixture mode); "
                "run with --help for usage"
            )
        if environment == "PROD":
            if mode != "live":
                raise ValueError("PROD requires --live")
            if not confirm_prod:
                raise ValueError("Production output requires --confirm-prod; this does not authorize publishing.")
        if mode == "fixtures" and environment != "TEST":
            raise ValueError("Fixtures can only be written to the TEST environment")

    if max_pages is None:
        max_pages = 2_147_483_647 if environment == "PROD" else 1
    if output_dir is None:
        output_dir = default_output_dir(environment)

    return PipelineConfig(
        mode=mode or "fixtures",
        environment=environment,
        confirm_prod=confirm_prod,
        help=help_flag,
        query_link=query_link,
        indices_file=indices_file,
        mapping_file=mapping_file,
        overrides_file=overrides_file,
        output_dir=output_dir,
        max_pages=max_pages,
        max_entities=max_entities,
        request_delay_ms=request_delay_ms,
        fixture_dir=fixture_dir,
        yfinance_fixture_dir=yfinance_fixture_dir,
        retry_failed=retry_failed,
        cache_dir=cache_dir,
        save_mapping=save_mapping,
        fixed_now=fixed_now,
        min_bars=min_bars,
        yfinance_max_attempts=yfinance_max_attempts,
        yfinance_backoff_seconds=yfinance_backoff_seconds,
    )


def _positive_int(value: str, option: str) -> int:
    try:
        parsed = int(str(value).strip())
    except ValueError as exc:
        raise ValueError(f"{option} must be a positive integer") from exc
    if parsed < 1:
        raise ValueError(f"{option} must be a positive integer")
    return parsed


def _nonnegative_int(value: str, option: str) -> int:
    try:
        parsed = int(str(value).strip())
    except ValueError as exc:
        raise ValueError(f"{option} must be a non-negative integer") from exc
    if parsed < 0:
        raise ValueError(f"{option} must be a non-negative integer")
    return parsed


def _parse_datetime(value: str) -> datetime:
    text = value.strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    try:
        parsed = datetime.fromisoformat(text)
    except ValueError as exc:
        raise ValueError("--now must be an ISO-8601 timestamp") from exc
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed


def main(argv: Sequence[str] | None = None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)
    # Strategy-only mode: consume a precomputed shared yfinance-screener-data artifact.
    if "--shared-data-dir" in args:
        i = args.index("--shared-data-dir")
        if i + 1 >= len(args):
            log_message("Missing value for --shared-data-dir", file=sys.stderr)
            return 2
        shared_data_dir = Path(args[i + 1])
        remaining = args[:i] + args[i + 2:]
        output_dir = None
        indices_file = None
        fixed_now = None
        help_flag = "--help" in remaining or "-h" in remaining
        if help_flag:
            print(usage())
            return 0
        j = 0
        while j < len(remaining):
            opt = remaining[j]
            if opt == "--output-dir":
                output_dir = Path(remaining[j + 1]); j += 2
            elif opt == "--indices-file":
                indices_file = Path(remaining[j + 1]); j += 2
            elif opt == "--now":
                fixed_now = _parse_datetime(remaining[j + 1]); j += 2
            elif opt in {"--fixtures", "--live", "--confirm-prod", "--retry-failed", "--save-mapping", "--no-save-mapping"}:
                j += 1
            elif opt in {"-e", "--environment", "--query-link", "--mapping-file", "--overrides-file", "--max-pages", "--max-entities", "--request-delay-ms", "--fixture-dir", "--yfinance-fixture-dir", "--cache-dir", "--min-bars"}:
                j += 2
            else:
                j += 1
        try:
            from .strategy_from_shared import run_strategy_from_shared_data
            result = run_strategy_from_shared_data(
                shared_data_dir,
                output_dir or (Path.cwd() / "data/long-term-breakout-screener/yfinance/test"),
                indices_file=indices_file or DEFAULT_INDICES_FILE,
                fixed_now=fixed_now,
            )
        except Exception as exc:
            log_message(f"Pipeline failed: {exc}", file=sys.stderr)
            return 1
        log_message(f"Strategy complete from shared data: outputDir={result.output_dir}")
        return 0
    try:
        config = parse_args(args)
    except ValueError as exc:
        log_message(str(exc), file=sys.stderr)
        log_message(usage(), file=sys.stderr)
        return 2
    if config.help:
        print(usage())
        return 0
    try:
        result = run(config)
    except Exception as exc:
        log_message(f"Pipeline failed: {exc}", file=sys.stderr)
        return 1
    summary = result.dataset.summary
    mapping = result.mapping_stats
    mode_label = "retry-failed" if result.retry_mode else config.mode
    log_message(
        f"Pipeline complete ({mode_label}, {config.environment}): "
        f"asOfWeek={summary['asOfWeek']}, totalStocks={summary['totalStocks']}, "
        f"totalIndices={summary['totalIndices']}, skippedStocks={len(summary['dataQuality']['skippedStocks'])}, "
        f"missingFundamentals={summary['dataQuality']['stocksWithMissingFundamentals']}, "
        f"mapping={mapping['verified']}/{mapping['total']} verified "
        f"(failureRate={mapping['failureRate']}, retryable={mapping['lastRetryableCount']}), "
        f"outputDir={result.output_dir}"
    )
    if result.retry_mode:
        log_message(f"Retry updated stocks: {', '.join(result.updated_stock_ids) or '(none)'}")
    if config.is_live:
        for warning in result.warnings:
            log_message(f"Warning: {warning}", file=sys.stderr)
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
