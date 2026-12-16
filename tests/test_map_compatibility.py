import json
import math
from pathlib import Path

import networkx as nx
import pytest
from fastapi.testclient import TestClient

from backend.main import app


def test_local_map_contract(record_property):
    client = TestClient(app)
    response = client.get("/api/map/bellandur/raw-v1")
    path = Path(__file__).resolve().parents[1] / "data/processed/bellandur.json"
    if not path.exists():
        assert response.status_code == 404 and "prepare_data" in response.json()["detail"]
        pytest.skip("Optional local Bellandur preview absent; verified the documented 404")
    assert response.status_code == 200
    shape = pytest.importorskip("shapely.geometry", reason="Geometry checks use requirements-data.txt").shape
    data = response.json()
    assert data == json.loads(path.read_text(encoding="utf-8"))
    assert data["dataset_version"] != client.get("/api/network").json()["dataset_version"]
    assert data["source"] and data["license"] and data["warnings"] and data["prepared_utc"]
    graph = nx.DiGraph()
    seen = set()
    missing_hazards = 0
    counts = {}
    for group, types in [("roads", {"LineString"}), ("zones", {"Point"}), ("facilities", {"Point", "Polygon", "MultiPolygon"})]:
        collection = data[group]
        assert collection["type"] == "FeatureCollection"
        counts[group] = len(collection["features"])
        for feature in collection["features"]:
            props = feature["properties"]
            assert feature["type"] == "Feature" and feature["id"] == props["id"]
            assert props["id"] not in seen
            seen.add(props["id"])
            geometry = shape(feature["geometry"])
            assert geometry.geom_type in types and geometry.is_valid and not geometry.is_empty
            west, south, east, north = geometry.bounds
            assert 77 < west <= east < 78 and 12 < south <= north < 14
            if group == "roads":
                assert props["from_node"] and props["to_node"]
                assert math.isfinite(props["travel_min"]) and props["travel_min"] >= 0
                graph.add_edge(props["from_node"], props["to_node"])
                missing_hazards += props.get("exposure") is None or props.get("tolerance") is None
            else:
                assert props["road_node"] in graph
    record_property("actual", dict(counts=counts, graph_nodes=len(graph), dataset_version=data["dataset_version"],
                    weak_components=nx.number_weakly_connected_components(graph),
                    strong_components=nx.number_strongly_connected_components(graph),
                    roads_missing_hazard_parameters=missing_hazards,
                    missing_engine_sections=sorted({"assets", "interventions"} - data.keys()),
                    warnings=data["warnings"], review_count=len(data["review"])))
