from fastapi.testclient import TestClient
from backend import main


def test_city(monkeypatch):
    from copy import deepcopy
    graph = deepcopy(main.NETWORK)
    graph["dataset_version"] = "test"
    for f in graph["roads"]["features"]:
        f["geometry"]["coordinates"][0] = [77.667, 12.925]
    monkeypatch.setattr(main, "bellandur", lambda: graph)
    client = TestClient(main.app)
    url = "/api/bellandur/"
    params = dict(flood_severity=1, storm_severity=1)
    assert len(client.post(url+"simulate", json=params).json()["closed_road_ids"]) == 4
    result = client.post(url+"optimize", json=dict(params, budget_inr=1000000)).json()
    assert result["selected_interventions"] == ["pump-0-backup"]
    assert client.post(url+"simulate", json=dict(params, selected_ids=["bad"])).status_code == 422
