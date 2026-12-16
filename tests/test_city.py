from fastapi.testclient import TestClient
from backend import main


def test_city(monkeypatch):
    from copy import deepcopy
    graph = deepcopy(main.NETWORK)
    graph["dataset_version"] = "test"
    for f in graph["roads"]["features"]:
        f["geometry"]["coordinates"][0] = [77.667, 12.925]
    monkeypatch.setattr(main, "map_and_model", lambda: (graph, main.city_model.prepare(graph)))
    client = TestClient(main.app)
    url = "/api/bellandur/"
    params = dict(flood_severity=1, storm_severity=1)
    assert len(client.post(url+"simulate", json=params).json()["closed_road_ids"]) == 4
    result = client.post(url+"optimize", json=dict(params, budget_inr=1000000)).json()
    assert result["selected_interventions"] == ["pump-0-backup"]
    assert client.post(url+"simulate", json=dict(params, selected_ids=["bad"])).status_code == 422


def test_report(monkeypatch):
    import json
    from pathlib import Path
    network = json.loads(Path("tests/fixtures/fixture.json").read_text())
    network["warnings"] = ["Synthetic"]
    monkeypatch.setattr(main, "city_network", lambda: network)
    client = TestClient(main.app)
    url = "/api/bellandur/report"
    params = dict(flood_severity=1, storm_severity=1, budget_inr=2500000)
    report = client.post(url, json=params).json()
    assert sorted(report["newly_timely_zone_ids"]) == ["A", "B"]
    assert report["exact"]["closed_road_count"] == 0
    assert report["no_action"]["closed_road_count"] == 1
    assert report["total_cost_inr"] == 2500000
    assert report["warnings"] == ["Synthetic"]
    params["budget_inr"] = 0
    assert client.post(url, json=params).json()["cost_inr_per_point_restored"] is None
    params["budget_inr"] = -1
    assert client.post(url, json=params).status_code == 422


def test_budget_and_pdf(monkeypatch):
    import json
    from pathlib import Path
    data = json.loads(Path("tests/fixtures/fixture.json").read_text())
    data["warnings"] = ["Synthetic"]
    monkeypatch.setattr(main, "city_network", lambda: data)
    client = TestClient(main.app)
    params = dict(flood_severity=1, storm_severity=1)
    url = "/api/bellandur/"
    points = client.post(url+"budgets", json=dict(params, budgets_inr=[2500000, 0, 0])).json()["points"]
    assert len(points) == 2 and points[1]["accessibility_percent"] == 100
    assert client.post(url+"budgets", json=dict(params, budgets_inr=[-1])).status_code == 422
    pdf = client.post(url+"report.pdf", json=dict(params, budget_inr=2500000))
    assert pdf.headers["content-type"] == "application/pdf"
    assert pdf.content.startswith(b"%PDF")
