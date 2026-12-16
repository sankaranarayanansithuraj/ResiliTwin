import csv
from collections import Counter

import pytest
from fastapi.testclient import TestClient

from backend import main

client = TestClient(main.app)
base = "/api/bellandur/"
sites = {"directory-HOS-BLR-7678", "way-611385979"}


def test_reference_layer():
    response = client.get(base + "healthcare-reference")
    assert response.status_code == 200
    layer = response.json()
    assert layer["type"] == "FeatureCollection" and layer["routing_enabled"] is False
    assert layer["source"] == "© OpenStreetMap contributors"
    assert layer["source_dataset_version"] == "577ae755eee0b70d"
    features = layer["features"]
    assert Counter(f["geometry"]["type"] for f in features) == {"Point": 17, "Polygon": 9}
    with (main.ROOT.parent / "docs/facility-review.csv").open(encoding="utf-8") as stream:
        reviewed = {row["id"] for row in csv.DictReader(stream)
                    if row["decision"] != "hold" and row["id"].startswith(("node-", "way-"))}
    assert {f["id"] for f in features} == reviewed
    assert len(reviewed) == 26
    assert all(f["id"] == f["properties"]["id"] for f in features)
    assert layer["review"][0][0] == "node-4448133411"
    assert "node-4448133411" not in reviewed
    geo = client.get("/api/map/bellandur").json()
    assert {f["id"] for f in geo["facilities"]["features"]} == sites


@pytest.mark.parametrize("contents", [None, "{"])
def test_reference_failure_isolated(monkeypatch, tmp_path, contents):
    path = tmp_path / "layer.geojson"
    if contents:
        path.write_text(contents)
    monkeypatch.setattr(main, "HEALTHCARE_REFERENCE", path)
    assert client.get(base + "healthcare-reference").status_code == 503
    assert {s["id"] for s in client.get(base + "network").json()["facilities"]} == sites


@pytest.mark.parametrize("flood,storm,ids,timely", [
    (0, 0, [], 15), (1, 0, [], 12), (0, 1, [], 15), (1, 1, [], 10),
    (1, 1, ["pump-1-backup", "pump-1-protection"], 13),
])
def test_directed_routes_and_causes(flood, storm, ids, timely):
    network = client.get(base + "network").json()
    origins = {z["id"]: z["road_node"] for z in network["zones"]}
    destinations = {f["id"]: f["road_node"] for f in network["facilities"]}
    roads = {r["id"]: r for r in network["roads"]}
    assert set(destinations) == sites
    result = client.post(base + "simulate", json=dict(
        flood_severity=flood, storm_severity=storm, selected_ids=ids, access_threshold_min=15
    )).json()
    assert result["dataset_version"] == network["dataset_version"]
    assert len(result["summary"]["timely_zones"]) == timely
    if not flood and not storm:
        assert result["summary"]["median_reachable_min"] == pytest.approx(4.344884, abs=0.00001)
    routes = result["zone_accessibility"]
    assert len(routes) == len(origins) == 15
    assert {r["zone_id"] for r in routes} == set(origins)
    for route in routes:
        if route["status"] == "disconnected":
            assert route["facility_id"] is None and route["travel_min"] is None
            assert route["path_edge_ids"] == []
            continue
        node, minutes = origins[route["zone_id"]], 0
        for edge in route["path_edge_ids"]:
            assert roads[edge]["from_node"] == node
            assert edge not in result["closed_road_ids"]
            node = roads[edge]["to_node"]
            minutes += roads[edge]["travel_min"]
        assert node == destinations[route["facility_id"]]
        assert minutes == pytest.approx(route["travel_min"])
    seen = set()
    for event in result["cascade_events"]:
        assert event["asset_id"] not in seen
        assert set(event["cause_ids"]) <= seen | {"storm", "flood"}
        seen.add(event["asset_id"])
    assert seen == set(result["failed_assets"])
