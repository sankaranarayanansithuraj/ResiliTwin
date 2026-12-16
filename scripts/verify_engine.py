"""Run the repository pytest suite and optionally write reviewable local evidence."""
import argparse
from collections import Counter
from datetime import datetime, timezone
import json
from pathlib import Path
from time import perf_counter

import pytest

ROOT = Path(__file__).resolve().parents[1]


class Evidence:
    def __init__(self):
        self.tests = {}
        self.collection = []

    def pytest_collectreport(self, report):
        if not report.passed:
            self.collection.append(dict(node=report.nodeid, status=report.outcome, reason=str(report.longrepr)))

    def pytest_runtest_logreport(self, report):
        if report.when == "call" or not report.passed:
            row = dict(test=report.nodeid, status=report.outcome, phase=report.when,
                       **dict(report.user_properties))
            if not report.passed:
                row["detail"] = str(report.longrepr)
            self.tests[report.nodeid] = row

    def write(self, code, seconds):
        metadata = dict(timestamp_utc=datetime.now(timezone.utc).isoformat(),
                        fixture_model="fixture-v1", fixture_api_dataset="synthetic-v1")
        def save(path, **fields):
            destination = ROOT / "evidence" / path
            destination.parent.mkdir(parents=True, exist_ok=True)
            value = json.dumps(dict(**metadata, **fields), allow_nan=False, indent=2)
            destination.write_text(value + "\n", encoding="utf-8")
            assert json.loads(destination.read_text(encoding="utf-8")) == dict(**metadata, **fields)

        groups = {}
        counts = Counter()
        modules = Counter()
        for row in self.tests.values():
            name = row["test"]
            module = name.split("::")[0]
            counts[row["status"]] += 1
            modules[module] += 1
            if "test_offline_backend.py" in module:
                path = "step28/offline_backend_test_results.json"
            elif "test_frontend_route_replay" in name or "test_proposed_mock_differences" in name:
                path = "step26/frontend_contract_tests.json"
            elif "test_benchmark" in name:
                path = "step27/performance_benchmark.json"
            elif "test_scenario_matrix" in name:
                path = "step27/scenario_matrix.json"
            elif "test_map_compatibility" in module:
                path = "step25/bellandur_map_validation.json"
            elif "test_contract_regression" in module or module.endswith("/test_api.py"):
                path = "step25/api_test_results.json"
            else:
                path = "step27/engine_test_results.json"
            groups.setdefault(path, []).append(row)
        for path, rows in groups.items():
            save(path, results=rows)
        for row in groups.get("step28/offline_backend_test_results.json", []):
            save("step28/restart_verification.json", test=row["test"], status=row["status"],
                 starts=row.get("restarts", []), detail=row.get("detail"))
        save("step27/regression_test_summary.json", pytest_exit_code=int(code), elapsed_seconds=seconds,
             collected_test_outcomes=dict(counts), collection_issues=self.collection,
             counts_by_module=dict(modules), result_files=sorted(groups))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--evidence", action="store_true", help="refresh Steps 25-28 evidence")
    args = parser.parse_args()
    evidence = Evidence()
    start = perf_counter()
    code = pytest.main(["-q", str(ROOT / "tests")], plugins=[evidence] if args.evidence else [])
    if args.evidence:
        evidence.write(code, perf_counter() - start)
    return code


if __name__ == "__main__":
    raise SystemExit(main())
