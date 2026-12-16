import json

import pytest
from fastapi.testclient import TestClient

from backend.main import ROOT, app

client = TestClient(app)


@pytest.mark.parametrize("path", ["health", "network", "interventions", "scenarios"])
def test_get(path):
    assert client.get("/api/" + path).status_code == 200


@pytest.mark.parametrize("path", ["simulate", "optimize"])
def test_examples(path):
    request = json.loads((ROOT / f"{path}.request.json").read_text())
    response = json.loads((ROOT / f"{path}.response.json").read_text())
    assert client.post("/api/validate", json=request).json()["input_snapshot"] == response["input_snapshot"]


@pytest.mark.parametrize("fields", [
    {"budget_inr": -1, "candidate_ids": []}, {"selected_ids": ["missing"]},
    {"selected_ids": ["backup", "backup"]}, {"storm_severity": 1.1},
    {"access_threshold_min": 0}, {"flood_severity": -1}
])
def test_invalid(fields):
    assert client.post("/api/validate", json={"scenario_id": "compound", **fields}).status_code == 422


def test_network():
    data = client.get("/api/network").json()
    edges = {f["id"]: f["properties"] for f in data["roads"]["features"]}
    assert len(edges) == 4
    assert [sum(edges[e]["travel_min"] for e in path) for path in
            [["AJ", "JH"], ["BJ", "JH"], ["CH"]]] == [9, 11, 7]
    ids = set(edges) | {asset["id"] for asset in data["assets"]}
    for asset in data["assets"]:
        assert set(asset["upstream_ids"] + asset["protected_edge_ids"]) <= ids
    for option in client.get("/api/interventions").json()["options"]:
        assert set(option["target_ids"]) <= ids


def test_override():
    result = client.post("/api/validate", json={"scenario_id": "compound", "storm_severity": 0})
    assert result.json()["input_snapshot"]["storm_severity"] == 0
    assert result.json()["input_snapshot"]["flood_severity"] == 1


@pytest.mark.parametrize("operation", ["simulate", "optimize"])
def test_replay_is_exact(operation, monkeypatch):
    monkeypatch.setitem(app.state._state, "engine", None)
    request = json.loads((ROOT / f"{operation}.request.json").read_text())
    result = client.post("/api/" + operation, json=request)
    assert result.json() == json.loads((ROOT / f"{operation}.response.json").read_text())
    request["access_threshold_min"] = 5
    assert client.post("/api/" + operation, json=request).status_code == 503


def test_adapter_isolation(monkeypatch):
    class Adapter:
        def simulate(self, snapshot, graph, options):
            graph.clear()
            options.clear()
            return {"summary": {"accessibility_percent": 100}}

    monkeypatch.setitem(app.state._state, "engine", Adapter())
    response = client.post("/api/simulate", json={"scenario_id": "baseline"}).json()
    assert response["example"] is False
    assert client.get("/api/network").json()["roads"]["features"]
    assert client.get("/api/interventions").json()["options"]


def test_live_simulation_recovers_and_paths_match_network():
    assert client.get("/api/health").json()["mode"] == "engine"
    request = json.loads((ROOT / "simulate.request.json").read_text())
    compound = client.post("/api/simulate", json=request).json()
    assert compound["example"] is False
    assert compound["closed_road_ids"] == ["JH"]
    assert compound["asset_states"]["JH"] == "closed"
    assert [event["cause_ids"] for event in compound["cascade_events"]] == [
        ["storm"], ["supply"], ["flood"],
    ]
    assert compound["summary"]["direct_failures"] == 2
    assert compound["summary"]["cascading_failures"] == 1
    assert compound["summary"]["accessibility_percent"] == pytest.approx(100 / 3)
    assert compound["summary"]["timely_zones"] == 1
    assert [row["travel_min"] for row in compound["zone_accessibility"]] == [None, None, 7]

    baseline = client.post("/api/simulate", json={"scenario_id": "baseline"}).json()
    assert baseline["closed_road_ids"] == []
    assert baseline["summary"]["accessibility_percent"] == 100
    network_ids = {road["id"] for road in client.get("/api/network").json()["roads"]["features"]}
    paths = [row["path_edge_ids"] for row in baseline["zone_accessibility"]]
    assert paths == [["AJ", "JH"], ["BJ", "JH"], ["CH"]]
    assert {edge for path in paths for edge in path} <= network_ids
    assert client.post("/api/simulate", json=request).json() == compound


def test_live_optimization_budget_and_report():
    request = json.loads((ROOT / "optimize.request.json").read_text())
    result = client.post("/api/optimize", json=request).json()
    assert result["example"] is False
    assert result["selected_interventions"] == ["backup", "pump_upgrade"]
    assert type(result["total_cost_inr"]) is int
    assert result["total_cost_inr"] == 2500000
    assert result["baseline_accessibility"] == pytest.approx(100 / 3)
    assert result["optimized_accessibility"] == 100
    assert result["greedy_comparison"]["selected_interventions"] == []
    assert result["evaluated_portfolios"] == 4
    assert result["report"]["newly_timely_zone_ids"] == ["A", "B"]

    result = client.post("/api/optimize", json={**request, "budget_inr": 2400000}).json()
    assert result["selected_interventions"] == []
    assert result["optimized_accessibility"] == pytest.approx(100 / 3)
    assert result["report"]["cost_inr_per_point_restored"] is None
