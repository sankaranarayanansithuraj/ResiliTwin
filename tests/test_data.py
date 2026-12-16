import json
import pytest

pytest.importorskip("osmnx")
import geopandas as gpd
import networkx as nx
from shapely.geometry import Point
from scripts.prepare_data import build


def test_directed_map():
    graph = nx.MultiDiGraph(crs="EPSG:4326")
    for i in range(3):
        graph.add_node(i, x=77.67 + i * .001, y=12.93)
    for u, v in [(0, 1), (0, 1), (1, 2)]:
        graph.add_edge(u, v, length=100, osmid=12, highway="residential")
    hospitals = gpd.GeoDataFrame({"kind": ["node"], "number": [42]},
        geometry=[Point(77.67, 12.93)], crs=4326).set_index(["kind", "number"])
    data = build(graph, hospitals)
    assert len({f["id"] for f in data["roads"]["features"]}) == 3
    assert [f["properties"]["baseline_connected"] for f in data["zones"]["features"]] == [True, False]
    json.dumps(data, allow_nan=False)


def test_hospital_fallback_and_cache(tmp_path, monkeypatch):
    import requests
    from scripts import prepare_data
    from unittest.mock import Mock

    monkeypatch.setattr(prepare_data, "ROOT", tmp_path)
    response = Mock()
    response.json.return_value = {"elements": [
        {"type": "node", "id": 1, "lon": 77.67, "lat": 12.93},
        {"type": "way", "id": 2, "center": {"lon": 77.68, "lat": 12.94}}]}
    get = Mock(side_effect=[requests.HTTPError("502"), response])
    monkeypatch.setattr(requests, "get", get)
    points = prepare_data.load_hospitals()
    assert points.loc[("way", 2), "geometry"].x == 77.68
    assert prepare_data.load_hospitals().equals(points)
    assert get.call_count == 2
