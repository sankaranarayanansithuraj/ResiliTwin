import pytest
from fastapi.testclient import TestClient
from backend.main import app

client = TestClient(app)
base = "/api/bellandur/"


def test_map_network_join():
    response = client.get("/api/map/bellandur")
    assert "charset=utf-8" in response.headers["content-type"]
    geo = response.json()
    assert geo["source"] == "© OpenStreetMap contributors"
    data = client.get(base + "network").json()
    assert geo["network_version"] == data["dataset_version"]
    roads = {r["id"]: r for r in data["roads"]}
    assets = {a["id"]: a for a in data["assets"]}
    assert set(assets) == {f["id"] for f in geo["utilities"]["features"]}
    for a in assets.values():
        lon, lat = a["geometry"]["coordinates"]
        assert 77.65 < lon < 77.70 and 12.90 < lat < 12.96
        assert set(a["upstream_ids"]) <= assets.keys()
        for edge in a.get("protected_edge_ids", []):
            assert roads[edge]["pump_id"] == a["id"]
    for f in geo["roads"]["features"]:
        r = roads[f["id"]]
        assert 0 <= r["exposure"] == f["properties"]["exposure"] <= 1
        assert r["tolerance"] == f["properties"]["tolerance"] == 0.6
    for option in data["interventions"]:
        assert option["cost_inr"] > 0
        assert set(option["target_ids"]) <= assets.keys()
    assert len(data["connectivity"]["origins_reaching_facility"]) == len(data["facilities"])


@pytest.mark.parametrize("flood,storm,closed,direct,cascade,timely", [
    (0,0,0,0,0,15), (1,0,164,164,0,12), (0,1,0,2,3,15), (1,1,268,166,107,10)])
def test_scenario(flood, storm, closed, direct, cascade, timely):
    result = client.post(base + "simulate", json=dict(flood_severity=flood, storm_severity=storm)).json()
    assert len(result["closed_road_ids"]) == closed
    assert result["summary"]["direct_failures"] == direct
    assert result["summary"]["cascading_failures"] == cascade
    if result["dataset_version"] == "bellandur-ed-v1-stress-v1":
        assert len(result["summary"]["timely_zones"]) == timely
    for i,event in enumerate(result["cascade_events"], 1):
        assert event["step"] == i and event["reason"] and event["cause_ids"]
        assert event["asset_id"] in result["failed_assets"]
    for route in result["zone_accessibility"]:
        assert (route["travel_min"] is None) == (route["status"] == "disconnected")
        assert all(result["asset_states"][e] == "operational" for e in route["path_edge_ids"])


def test_compound_budget():
    result = client.post(base+"optimize", json=dict(flood_severity=1,storm_severity=1,budget_inr=2500000)).json()
    assert result["total_cost_inr"] <= 2500000
    assert result["optimized_accessibility"] >= result["greedy_comparison"]["accessibility_percent"]
    if result["dataset_version"] == "bellandur-ed-v1-stress-v1":
        assert result["improvement_pp"] == pytest.approx(20)
        assert result["selected_interventions"] == ["pump-1-backup", "pump-1-protection"]


def test_emergency_destination_policy():
    data = client.get(base + "network").json()
    assert data["dataset_version"] == "bellandur-ed-v1-stress-v1"
    sites = {item["id"]: item for item in data["facilities"]}
    assert set(sites) == {"directory-HOS-BLR-7678", "way-611385979"}
    assert set(sites["directory-HOS-BLR-7678"]["aliases"]) == {"node-13666515767", "way-631580848"}
    assert all(item["service_source"].startswith("https://") for item in sites.values())
    assert data["connectivity"]["origins_reaching_facility"] == {key: 15 for key in sites}
    result = client.post(base+"simulate", json=dict(flood_severity=0, storm_severity=0)).json()
    assert result["summary"]["median_reachable_min"] == pytest.approx(4.3448841)
    assert {r["facility_id"] for r in result["zone_accessibility"]} == set(sites)
