"""Sequential Bellandur API benchmark in an isolated Python process."""
import argparse
import json
import platform
from math import ceil
from statistics import median
from time import perf_counter_ns

from fastapi.testclient import TestClient

from backend.main import app, cached_optimization


def measure(client, endpoint, payload, runs, cache=None):
    samples = []
    path = "/api/bellandur/" + endpoint
    for index in range(runs + 1):
        if cache == "miss":
            cached_optimization.cache_clear()
        previous = cached_optimization.cache_info()
        start = perf_counter_ns()
        response = client.post(path, json=payload) if payload else client.get(path)
        elapsed = (perf_counter_ns() - start) / 1e6
        response.raise_for_status()
        data = response.json()
        if index == 0:
            continue  # warm up the endpoint and map first
        if cache:
            current = cached_optimization.cache_info()
            delta = (current.hits - previous.hits if cache == "hit"
                     else current.misses - previous.misses)
            if delta != 1:
                raise RuntimeError(f"Unexpected optimizer cache behavior for {cache}")
        samples.append(elapsed)
    return dict(dataset_version=data["dataset_version"], median_ms=round(median(samples), 2),
                p95_ms=round(sorted(samples)[ceil(.95 * runs) - 1], 2),
                response_bytes=len(response.content))


def benchmark(runs):
    if runs < 1:
        raise ValueError("runs must be positive")
    scenario = dict(flood_severity=1, storm_severity=1, access_threshold_min=15)
    investment = dict(**scenario, budget_inr=2500000)
    cases = [
        ("network", "network", None, None),
        ("healthcare_reference", "healthcare-reference", None, None),
        ("compound", "simulate", dict(**scenario, selected_ids=[]), None),
        ("optimize_fresh", "optimize", investment, "miss"),
        ("optimize_cached", "optimize", investment, "hit"),
        ("budgets", "budgets", dict(**scenario, budgets_inr=[0, 1000000, 2500000, 3500000]), None),
    ]
    with TestClient(app) as client:
        results = {name: measure(client, endpoint, body, runs, cache)
                   for name, endpoint, body, cache in cases}
    return dict(mode="FastAPI TestClient, sequential, warm map", runs_per_case=runs,
                python=platform.python_version(), system=platform.system(),
                scenario=investment, results=results)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--runs", type=int, default=20)
    args = parser.parse_args()
    if args.runs < 1:
        parser.error("--runs must be positive")
    print(json.dumps(benchmark(args.runs), indent=2))
