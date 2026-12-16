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
