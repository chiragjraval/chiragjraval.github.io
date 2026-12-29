"""Command-line entry point for the NHB Residex pipeline."""

from __future__ import annotations

import argparse
import json
import logging
from pathlib import Path

from .config import APPROVED_BENCHMARK_IDS
from .pipeline import PipelineOptions, run
from .shared_input import SharedIndexInputError, load_shared_index_dataset


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="nhb_residex",
        description="NHB Residex pipeline. Collects NHB city data and reads approved benchmark indices from shared yfinance-screener-data.",
    )
    parser.add_argument("-e", "--environment", choices=["TEST", "DEV", "PROD"], default="TEST")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--fixtures", action="store_true", help="Use fixture inputs (default). No network.")
    mode.add_argument("--live", action="store_true", help="Use live NHB APIs.")
    parser.add_argument("--max-cities", type=int, default=None, help="Max cities to collect (default: 1 for TEST/DEV, all for PROD)")
    parser.add_argument("--confirm-prod", action="store_true", help="Required for PROD output writes")
    parser.add_argument("--shared-data-dir", type=Path, required=False, help="Path to shared yfinance-screener-data root (required)")
    parser.add_argument("--output-dir", type=Path, default=None, help="Output directory (default: data/nhb-residex/<env>)")
    parser.add_argument("--fixture-root", type=Path, default=Path("pipelines/nhb-residex/sample-data"), help="NHB fixture root (fixture mode)")
    parser.add_argument("--validate-shared-indices-only", action="store_true", help="Validate and print approved shared index series summary, then exit")
    parser.add_argument("--log-level", default="INFO")
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    logging.basicConfig(level=getattr(logging, str(args.log_level).upper(), logging.INFO), format="%(message)s")

    fixtures = not args.live
    environment = args.environment.upper()
    max_cities = args.max_cities
    if max_cities is None:
        max_cities = 0 if environment == "PROD" else 1
    if max_cities < 0:
        parser.error("--max-cities must not be negative")
    if args.max_cities is not None and max_cities < 1:
        parser.error("--max-cities must be a positive integer")

    if args.validate_shared_indices_only:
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
                    "id": s.definition.id,
                    "name": s.definition.name,
                    "observationCount": len(s.observations),
                    "firstDate": s.observations[0].date.isoformat(),
                    "lastDate": s.observations[-1].date.isoformat(),
                }
                for s in dataset.benchmarks
            ],
        }
        print(json.dumps(summary, indent=2))
        return 0

    if not args.shared_data_dir:
        parser.error("--shared-data-dir is required")

    options = PipelineOptions(
        environment=environment,
        fixtures=fixtures,
        max_cities=max_cities,
        confirm_prod=args.confirm_prod,
        shared_data_dir=args.shared_data_dir,
        output_dir=args.output_dir,
        fixture_root=args.fixture_root,
    )
    try:
        result = run(options)
    except (SharedIndexInputError, ValueError, IOError) as exc:
        parser.error(str(exc))
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
