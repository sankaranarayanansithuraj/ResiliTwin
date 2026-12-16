import pytest

from scripts.benchmark_api import benchmark


def test_benchmark_rejects_empty_run():
    with pytest.raises(ValueError):
        benchmark(0)


def test_benchmark_smoke():
    results = benchmark(1)["results"]
    assert set(results) == {"network", "healthcare_reference", "compound",
                            "optimize_fresh", "optimize_cached", "budgets"}
    for name, result in results.items():
        assert result["response_bytes"] > 0
        assert result["median_ms"] == result["p95_ms"]
        if name != "healthcare_reference":
            assert result["dataset_version"] == results["network"]["dataset_version"]
