import pytest
from fastapi.testclient import TestClient
from backend.main import app


def test_bellandur_replay_between_fixture_runs():
    client = TestClient(app)
    fixture = {"scenario_id": "compound", "selected_ids": []}
    first = client.post("/api/simulate", json=fixture).raise_for_status().json()
    assert first["model_version"] == "fixture-v1" and first["example"] is False
    assert first["summary"]["accessibility_percent"] == pytest.approx(100 / 3)
    scenario = dict(flood_severity=1.0, storm_severity=1.0, access_threshold_min=15)
    url = "/api/bellandur/"
    opt = client.post(url+"optimize", json={**scenario, "budget_inr": 2500000}).raise_for_status().json()
    assert opt["model_version"] == "stress-v1"
    assert opt["baseline_accessibility"] == pytest.approx(100 * 10 / 15)
    assert opt["optimized_accessibility"] == pytest.approx(100 * 13 / 15)
    replay = client.post(url+"simulate", json={**scenario, "selected_ids": opt["selected_interventions"]}).raise_for_status().json()
    assert replay["dataset_version"] == opt["dataset_version"] == "bellandur-ed-v1-stress-v1"
    assert replay["summary"]["accessibility_percent"] == opt["optimized_accessibility"]
    assert replay["closed_road_ids"] == opt["exact"]["simulation"]["closed_road_ids"]
    assert replay["zone_accessibility"] == opt["exact"]["simulation"]["zone_accessibility"]
    assert client.post("/api/simulate", json=fixture).json() == first
