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
def test_replay_is_exact(operation):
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

    monkeypatch.setattr(app.state, "engine", Adapter(), raising=False)
    response = client.post("/api/simulate", json={"scenario_id": "baseline"}).json()
    assert response["example"] is False
    assert client.get("/api/network").json()["roads"]["features"]
    assert client.get("/api/interventions").json()["options"]
