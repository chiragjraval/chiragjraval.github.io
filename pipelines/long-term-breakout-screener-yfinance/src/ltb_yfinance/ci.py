"""CI helpers for workflow validation, mapping reports, and test-mode smoke wiring."""

from __future__ import annotations

import argparse
import copy
import json
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Sequence

from .config import (
    DEFAULT_FIXTURE_MAPPING_FILE,
    DEFAULT_INDICES_FILE,
    DEFAULT_OVERRIDES_FILE,
    DEFAULT_SCREENER_FIXTURE_DIR,
    DEFAULT_YFINANCE_FIXTURE_DIR,
    PipelineConfig,
)
from .dataset import load_dataset
from .mapping import (
    MappingStore,
    load_mapping,
    summarize_mapping,
    validate_mapping_data,
    write_unresolved_report,
)
from .pipeline import run
from .validation import validate_output_directory

# Fields observed by a pipeline run that may be included in the silent CI commit.
# Identity and symbol-correction fields are intentionally excluded: offline users
# own those edits and the workflow must never auto-commit guessed replacements.
ALLOWED_STOCK_STATUS_FIELDS = frozenset(
    {
        "selectedSymbol",
        "selectedExchange",
        "candidateHistory",
        "status",
        "lastRunStatus",
        "lastCheckedAt",
        "lastSuccessAt",
        "lastError",
        "failureCount",
    }
)

_FIXED_TEST_NOW = datetime(2026, 12, 18, 15, 30, tzinfo=timezone.utc)
_FIXED_RETRY_NOW = datetime(2026, 12, 18, 16, 0, tzinfo=timezone.utc)


def _write_json(path: str | Path, payload: Any) -> None:
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def _field_changed(before_entry: dict[str, Any], after_entry: dict[str, Any], field: str) -> bool:
    before_has = field in before_entry
    after_has = field in after_entry
    if before_has != after_has:
        return True
    return before_entry.get(field) != after_entry.get(field)


def mapping_status_diff_violations(before: MappingStore | dict[str, Any], after: MappingStore | dict[str, Any]) -> list[str]:
    """Return guardrail violations for a mapping file updated by the CI pipeline."""
    before_data = before.to_dict() if isinstance(before, MappingStore) else copy.deepcopy(before)
    after_data = after.to_dict() if isinstance(after, MappingStore) else copy.deepcopy(after)
    validate_mapping_data(before_data)
    validate_mapping_data(after_data)

    violations: list[str] = []
    if set(before_data) != set(after_data):
        violations.append("top-level mapping fields changed")
    if before_data.get("schemaVersion") != after_data.get("schemaVersion"):
        violations.append("schemaVersion changed")

    before_stocks = before_data.get("stocks", {})
    after_stocks = after_data.get("stocks", {})
    removed_stocks = sorted(set(before_stocks) - set(after_stocks))
    for company_id in removed_stocks:
        violations.append(f"stocks[{company_id!r}] was removed")

    added_stocks = sorted(set(after_stocks) - set(before_stocks))
    for company_id in added_stocks:
        entry = after_stocks[company_id]
        code = entry.get("companyCode")
        expected_symbols = {
            "NSE": f"{code}.NS",
            "BSE": f"{code}.BO",
        } if isinstance(code, str) else None
        if expected_symbols is None or entry.get("yfinanceSymbols") != expected_symbols:
            violations.append(
                f"stocks[{company_id!r}] was added with non-deterministic candidate symbols; "
                "only Screener-derived candidate bootstrap entries may be auto-committed"
            )

    for company_id in sorted(set(before_stocks) & set(after_stocks)):
        before_entry = before_stocks[company_id]
        after_entry = after_stocks[company_id]
        for field in sorted(set(before_entry) | set(after_entry)):
            if field in ALLOWED_STOCK_STATUS_FIELDS:
                continue
            if _field_changed(before_entry, after_entry, field):
                violations.append(
                    f"stocks[{company_id!r}].{field} changed; only mapping status/failure metadata "
                    "may be auto-committed"
                )

    if before_data.get("indices") != after_data.get("indices"):
        violations.append("indices mapping changed; pipeline index-source metadata is not auto-committable")

    return violations


def build_mapping_diff_report(
    before_path: str | Path,
    after_path: str | Path,
) -> dict[str, Any]:
    before = load_mapping(before_path)
    after = load_mapping(after_path)
    violations = mapping_status_diff_violations(before, after)
    changed = before.to_dict() != after.to_dict()
    return {
        "reportSchemaVersion": 1,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "before": str(before_path),
        "after": str(after_path),
        "changed": changed,
        "valid": not violations,
        "allowedStockFields": sorted(ALLOWED_STOCK_STATUS_FIELDS),
        "violations": violations,
    }


def write_mapping_report(
    mapping_path: str | Path,
    output_path: str | Path,
    *,
    include_indices: bool = False,
    generated_at: datetime | None = None,
) -> dict[str, Any]:
    store = load_mapping(mapping_path)
    return write_unresolved_report(
        store,
        output_path,
        include_indices=include_indices,
        generated_at=generated_at,
    )


def build_validation_report(
    output_dir: str | Path,
    *,
    mapping_path: str | Path | None = None,
) -> dict[str, Any]:
    validate_output_directory(output_dir)
    dataset = load_dataset(output_dir)
    summary = dataset.summary
    applied_overrides: list[dict[str, Any]] = []
    seen_override_keys: set[tuple[str, str]] = set()
    for company_id in sorted(dataset.stock_details):
        detail = dataset.stock_details[company_id]
        for item in detail.get("appliedOverrides", []):
            key = (company_id, str(item.get("id")))
            if key in seen_override_keys:
                continue
            seen_override_keys.add(key)
            applied_overrides.append({"screenerCompanyId": company_id, **item})

    report: dict[str, Any] = {
        "reportSchemaVersion": 1,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "asOfWeek": summary.get("asOfWeek"),
        "generatedBy": summary.get("generatedBy"),
        "priceSource": summary.get("priceSource"),
        "indexPriceSource": summary.get("indexPriceSource"),
        "adjustmentMode": summary.get("adjustmentMode"),
        "totalStocks": summary.get("totalStocks"),
        "totalIndices": summary.get("totalIndices"),
        "totalBreakouts": len(dataset.breakouts.get("breakouts", [])),
        "stockDetailCount": len(dataset.stock_details),
        "indexDetailCount": len(dataset.index_details),
        "stockDailyCount": len(dataset.stock_daily_details),
        "skippedStocks": summary.get("dataQuality", {}).get("skippedStocks", []),
        "mapping": summary.get("dataQuality", {}).get("mapping"),
        "appliedOverrides": applied_overrides,
        "contractChecks": {
            "schemaVersion": summary.get("schemaVersion"),
            "stockWeeklyOhlcPresent": True,
            "stockDailyOhlcPresent": True,
        },
    }
    if mapping_path is not None:
        store = load_mapping(mapping_path)
        report["mappingFileSummary"] = summarize_mapping(store)
    return report


def run_test_mode_smoke(*, work_dir: str | Path, artifact_dir: str | Path) -> dict[str, Any]:
    """Run fixture full -> retry-failed flow and assemble workflow-shaped artifacts."""
    work = Path(work_dir)
    artifact = Path(artifact_dir)
    if work.exists():
        shutil.rmtree(work)
    if artifact.exists():
        shutil.rmtree(artifact)
    work.mkdir(parents=True, exist_ok=True)
    artifact.mkdir(parents=True, exist_ok=True)

    before_mapping_path = work / "mapping-before.json"
    mapping_path = work / "mapping.json"
    shutil.copyfile(DEFAULT_FIXTURE_MAPPING_FILE, before_mapping_path)
    shutil.copyfile(DEFAULT_FIXTURE_MAPPING_FILE, mapping_path)

    data = json.loads(mapping_path.read_text(encoding="utf-8"))
    data["stocks"]["100"].update(
        {
            "status": "unresolved",
            "lastRunStatus": "failed",
            "lastCheckedAt": "2026-12-18T00:00:00+05:30",
            "lastSuccessAt": None,
            "lastError": "workflow test-mode simulated unresolved mapping",
            "failureCount": 1,
        }
    )
    MappingStore.from_dict(data).save(mapping_path)

    output_dir = work / "output"
    initial_config = PipelineConfig(
        mode="fixtures",
        environment="TEST",
        output_dir=output_dir,
        mapping_file=mapping_path,
        indices_file=DEFAULT_INDICES_FILE,
        overrides_file=DEFAULT_OVERRIDES_FILE,
        fixture_dir=DEFAULT_SCREENER_FIXTURE_DIR,
        yfinance_fixture_dir=DEFAULT_YFINANCE_FIXTURE_DIR,
        fixed_now=_FIXED_TEST_NOW,
        request_delay_ms=0,
        save_mapping=True,
    )
    initial_result = run(initial_config)
    validate_output_directory(output_dir)
    initial_mapping = initial_result.dataset.summary["dataQuality"]["mapping"]
    initial_skipped = {
        item["screenerCompanyId"]
        for item in initial_result.dataset.summary["dataQuality"]["skippedStocks"]
    }
    if "100" not in initial_skipped or initial_mapping["failed"] != 1:
        raise RuntimeError("test-mode smoke expected stock 100 to be skipped due to failed mapping")

    reports_dir = artifact / "reports"
    reports_dir.mkdir(parents=True, exist_ok=True)
    write_mapping_report(mapping_path, reports_dir / "unresolved-mapping-initial.json")

    before_store = load_mapping(before_mapping_path)
    initial_violations = mapping_status_diff_violations(before_store, load_mapping(mapping_path))
    if initial_violations:
        raise RuntimeError(f"test-mode initial mapping diff invalid: {initial_violations}")

    retry_config = PipelineConfig(
        mode="fixtures",
        environment="TEST",
        output_dir=output_dir,
        mapping_file=mapping_path,
        indices_file=DEFAULT_INDICES_FILE,
        overrides_file=DEFAULT_OVERRIDES_FILE,
        fixture_dir=DEFAULT_SCREENER_FIXTURE_DIR,
        yfinance_fixture_dir=DEFAULT_YFINANCE_FIXTURE_DIR,
        fixed_now=_FIXED_RETRY_NOW,
        request_delay_ms=0,
        save_mapping=True,
        retry_failed=True,
    )
    retry_result = run(retry_config)
    validate_output_directory(output_dir)
    final_mapping = retry_result.dataset.summary["dataQuality"]["mapping"]
    if retry_result.updated_stock_ids != ["100"] or final_mapping["failed"] != 0:
        raise RuntimeError(
            "test-mode retry-failed smoke did not resolve stock 100 cleanly: "
            f"updated={retry_result.updated_stock_ids}, mapping={final_mapping}"
        )

    write_mapping_report(mapping_path, reports_dir / "unresolved-mapping-final.json")
    final_violations = mapping_status_diff_violations(before_store, load_mapping(mapping_path))
    if final_violations:
        raise RuntimeError(f"test-mode final mapping diff invalid: {final_violations}")

    validation_report = build_validation_report(output_dir, mapping_path=mapping_path)
    _write_json(reports_dir / "validation-report.json", validation_report)
    _write_json(
        reports_dir / "mapping-diff-report.json",
        {
            "reportSchemaVersion": 1,
            "generatedAt": datetime.now(timezone.utc).isoformat(),
            "changed": True,
            "valid": True,
            "allowedStockFields": sorted(ALLOWED_STOCK_STATUS_FIELDS),
            "violations": [],
            "initialMapping": initial_mapping,
            "finalMapping": final_mapping,
            "retryUpdatedStockIds": retry_result.updated_stock_ids,
        },
    )

    data_destination = artifact / "data" / "long-term-breakout-screener" / "yfinance" / "test"
    shutil.copytree(output_dir, data_destination)
    mapping_destination = (
        artifact
        / "mapping"
        / "pipelines"
        / "long-term-breakout-screener-yfinance"
        / "tests"
        / "fixtures"
        / "pipeline"
        / "yfinance-symbol-map.json"
    )
    mapping_destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(mapping_path, mapping_destination)

    return {
        "status": "ok",
        "asOfWeek": validation_report["asOfWeek"],
        "totalStocks": validation_report["totalStocks"],
        "totalIndices": validation_report["totalIndices"],
        "initialFailureRate": initial_mapping["failureRate"],
        "finalFailureRate": final_mapping["failureRate"],
        "retryUpdatedStockIds": retry_result.updated_stock_ids,
        "artifactDir": str(artifact),
    }


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="CI helpers for the yfinance LTB workflow")
    subparsers = parser.add_subparsers(dest="command", required=True)

    validate_output = subparsers.add_parser("validate-output", help="Validate a dataset output directory")
    validate_output.add_argument("--output-dir", required=True)

    validate_diff = subparsers.add_parser("validate-mapping-diff", help="Validate allowed mapping status diff")
    validate_diff.add_argument("--before", required=True)
    validate_diff.add_argument("--after", required=True)
    validate_diff.add_argument("--report-file")

    mapping_report = subparsers.add_parser("write-mapping-report", help="Write unresolved mapping report")
    mapping_report.add_argument("--mapping-file", required=True)
    mapping_report.add_argument("--output-file", required=True)
    mapping_report.add_argument("--include-indices", action="store_true")

    validation_report = subparsers.add_parser("write-validation-report", help="Write dataset validation report")
    validation_report.add_argument("--output-dir", required=True)
    validation_report.add_argument("--output-file", required=True)
    validation_report.add_argument("--mapping-file")

    test_mode = subparsers.add_parser("run-test-mode", help="Run fixture full + retry-failed workflow smoke")
    test_mode.add_argument("--work-dir", required=True)
    test_mode.add_argument("--artifact-dir", required=True)

    return parser


def main(argv: Sequence[str] | None = None) -> int:
    parser = _build_parser()
    args = parser.parse_args(list(argv) if argv is not None else None)
    try:
        if args.command == "validate-output":
            validate_output_directory(args.output_dir)
            print(f"Validated dataset output: {args.output_dir}")
            return 0
        if args.command == "validate-mapping-diff":
            report = build_mapping_diff_report(args.before, args.after)
            if args.report_file:
                _write_json(args.report_file, report)
            if report["violations"]:
                for violation in report["violations"]:
                    print(f"Mapping diff violation: {violation}", file=sys.stderr)
                return 1
            print(f"Mapping status diff valid (changed={report['changed']})")
            return 0
        if args.command == "write-mapping-report":
            report = write_mapping_report(
                args.mapping_file,
                args.output_file,
                include_indices=args.include_indices,
            )
            print(
                f"Wrote mapping report: {args.output_file} "
                f"(retryable={len(report['entries'])}, failureRate={report['summary']['failureRate']})"
            )
            return 0
        if args.command == "write-validation-report":
            report = build_validation_report(args.output_dir, mapping_path=args.mapping_file)
            _write_json(args.output_file, report)
            print(
                f"Wrote validation report: {args.output_file} "
                f"(asOfWeek={report['asOfWeek']}, stocks={report['totalStocks']}, "
                f"indices={report['totalIndices']}, breakouts={report['totalBreakouts']})"
            )
            return 0
        if args.command == "run-test-mode":
            summary = run_test_mode_smoke(work_dir=args.work_dir, artifact_dir=args.artifact_dir)
            print(json.dumps(summary, indent=2))
            return 0
        parser.error(f"unknown command: {args.command}")
    except Exception as exc:
        print(f"CI helper failed: {exc}", file=sys.stderr)
        return 1
    return 1


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
