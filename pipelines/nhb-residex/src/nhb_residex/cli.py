"""Command-line entry point for the NHB Residex pipeline."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from .config import APPROVED_BENCHMARK_IDS
from .shared_input import SharedIndexInputError, load_shared_index_dataset


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="nhb_residex",
        description=(
            "NHB Residex pipeline. Reads approved benchmark indices from a shared "
            "yfinance-screener-data dataset. Full NHB collection/output is implemented in later phases."
        ),
    )
    parser.add_argument("--shared-data-dir", type=Path, help="Path to shared yfinance-screener-data root (required for index loading/validation)")
    parser.add_argument("--validate-shared-indices-only", action="store_true", help="Validate and print approved shared index series summary, then exit")
    parser.add_argument("-e", "--environment", choices=["TEST", "DEV", "PROD"], default="TEST")
    parser.add_argument("--fixtures", action="store_true", help="Fixture mode (no network).")
    parser.add_argument("--live", action="store_true", help="Live mode (network) - not implemented in Phase 1")
    parser.add_argument("--max-cities", type=int, default=None)
    parser.add_argument("--confirm-prod", action="store_true")
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    if args.live:
        parser.error("Live NHB collection is not implemented yet (Phase 2). Use --validate-shared-indices-only with --shared-data-dir.")

    if args.validate_shared_indices_only or args.shared_data_dir:
        if not args.shared_data_dir:
            parser.error("--shared-data-dir is required")
        try:
            dataset = load_shared_index_dataset(args.shared_data_dir)
        except SharedIndexInputError as exc:
            parser.error(str(exc))
        summary = {
            "sharedDataDir": str(dataset.root),
            "asOfWeek": dataset.as_of_week,
            "approvedBenchmarkIds": list(APPROVED_BENCHMARK_IDS),
            "benchmarks": [
                {
                    "id": series.definition.id,
                    "name": series.definition.name,
                    "observationCount": len(series.observations),
                    "firstDate": series.observations[0].date.isoformat(),
                    "lastDate": series.observations[-1].date.isoformat(),
                }
                for series in dataset.benchmarks
            ],
        }
        print(json.dumps(summary, indent=2))
        return 0

    parser.print_help()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
