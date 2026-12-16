"""Build a local Bellandur map from OpenStreetMap, retaining directed parallel edges."""
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

import networkx as nx
import osmnx as ox
from shapely.geometry import LineString, box, mapping

ROOT = Path(__file__).resolve().parents[1]
CORE = (77.660, 12.917, 77.688, 12.944)
BUFFER = (77.6505, 12.9078, 77.6975, 12.9532)
TAGS = {"amenity": "hospital", "healthcare": "hospital"}
SOURCE = "© OpenStreetMap contributors"


def feature(key, geom, **fields):
    return dict(type="Feature", id=key, geometry=mapping(geom),
                properties=dict(id=key, source=SOURCE, **fields))


def build(graph, hospitals):
    nodes = ox.graph_to_gdfs(graph, edges=False).to_crs(32643)
    roads, facilities, zones, flagged = [], [], [], []
    origins = set()
    for u, v, key, edge in graph.edges(keys=True, data=True):
        a, b = graph.nodes[u], graph.nodes[v]
        geom = edge.get("geometry") or LineString([(a["x"], a["y"]), (b["x"], b["y"])])
        length = float(edge["length"])
        roads.append(feature(f"{u}-{v}-{key}", geom, from_node=str(u), to_node=str(v),
                             parallel_key=str(key), osm_way=str(edge["osmid"]), length_m=length,
                             speed_kmh=20, travel_min=length * 0.003, exposure=None, tolerance=None))
        if "residential" in str(edge["highway"]) and box(*CORE).covers(ox_node_point(graph, u)):
            origins.add(u)

    destinations = set()
    names = []
    for (kind, number), row in hospitals.to_crs(32643).iterrows():
        ident = f"{kind}-{number}"
        if row.geometry is None or row.geometry.is_empty:
            flagged.append([ident, "missing geometry"])
            continue
        point = row.geometry.representative_point()
        distances = nodes.geometry.distance(point)
        nearest = distances.idxmin()
        distance = float(distances.min())
        name = str(row.get("name", "")).strip()
        if name in ("nan", "None", "<NA>"):
            name = ""
        if distance > 250 or any(name and name.casefold() == n and point.distance(p) < 150 for n, p in names):
            flagged.append([ident, "review distance or duplicate", distance])
            continue
        names.append((name.casefold(), point))
        destinations.add(nearest)
        facilities.append(feature(ident, hospitals.loc[(kind, number), "geometry"], name=name,
                                  road_node=str(nearest), snap_m=distance, service_assumption="unverified"))
    if not destinations or not origins:
        raise ValueError("Insufficient hospital or residential coverage. Inspect the extract.")
    reachable = nx.multi_source_dijkstra_path_length(graph.reverse(copy=False), destinations, weight="length")
    ordered = sorted(origins)
    count = min(15, len(ordered))
    for index in range(count):
        node = ordered[index * len(ordered) // count]
        zones.append(feature(f"zone-{node}", ox_node_point(graph, node), road_node=str(node),
                             weight=1, weight_basis="equal residential node sample",
                             baseline_connected=node in reachable))
    layers = {"roads": roads, "facilities": facilities, "zones": zones}
    return {**{k: dict(type="FeatureCollection", features=v) for k, v in layers.items()},
            "review": flagged, "core": CORE, "buffer": BUFFER, "hospital_filter": TAGS,
            "source": SOURCE, "license": "https://www.openstreetmap.org/copyright",
            "warnings": ["Map preview only. Speed assumed 20 km/h. Exposure and tolerance unknown.",
                         "Facility access, snapping, operating status and emergency capability require review."]}


def ox_node_point(graph, node):
    from shapely.geometry import Point
    return Point(graph.nodes[node]["x"], graph.nodes[node]["y"])


def load_hospitals():
    import geopandas as gpd
    import requests
    from shapely.geometry import Point

    west, south, east, north = BUFFER
    bounds = f"({south},{west},{north},{east})"
    query = (f'[out:json][timeout:25];(nwr["amenity"="hospital"]{bounds};'
             f'nwr["healthcare"="hospital"]{bounds};);out center;')
    cache = ROOT / "data/raw/bellandur-hospitals-v1.json"

    def parse(payload):
        if payload.get("remark"):
            raise ValueError(payload["remark"])
        rows = []
        for element in payload["elements"]:
            location = element.get("center", element)
            rows.append(dict(kind=element["type"], number=element["id"],
                             name=element.get("tags", {}).get("name", ""),
                             geometry=Point(location["lon"], location["lat"])))
        if not rows:
            raise ValueError("No hospitals returned")
        return gpd.GeoDataFrame(rows, crs=4326).set_index(["kind", "number"])

    if cache.exists():
        return parse(json.loads(cache.read_text(encoding="utf-8")))
    for host in ("overpass.private.coffee", "overpass-api.de"):
        print(f"Requesting hospital points from {host}", flush=True)
        try:
            response = requests.get(f"https://{host}/api/interpreter",
                                    params={"data": query}, timeout=(8, 40))
            response.raise_for_status()
            payload = response.json()
            hospitals = parse(payload)
        except (requests.RequestException, ValueError, KeyError, TypeError) as exc:
            print(f"{host}: {exc}", flush=True)
            continue
        cache.parent.mkdir(parents=True, exist_ok=True)
        temp = cache.with_suffix(".tmp")
        temp.write_text(json.dumps(payload), encoding="utf-8")
        temp.replace(cache)
        return hospitals
    raise SystemExit("Hospital download failed. Retry with --directory or export raw JSON from Overpass Turbo to "
                     f"{cache} and rerun. Query:\n{query}")


DIRECTORY = "https://www.dredge-india.com/files/vidal-hosp-list.pdf"


def directory_points():
    import geopandas as gpd

    rows = [
        ("HOS-BLR-7678", "Sakra World Hospital", 77.685176, 12.932136),
        ("HOS-BLR-015340", "Cloudnine Hospital - Bellandur", 77.6762463, 12.9260308),
        ("HOS-BLR-7680", "The Eye Foundation Ltd", 77.672428, 12.92351),
    ]
    frame = gpd.GeoDataFrame(rows, columns=["number", "name", "lon", "lat"])
    frame["kind"] = "directory"
    frame = frame.set_geometry(gpd.points_from_xy(frame.lon, frame.lat), crs=4326)
    return frame.set_index(["kind", "number"])


def main():
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--directory", action="store_true", help="Use three published Bellandur facility points")
    args = parser.parse_args()
    ox.settings.cache_folder = ROOT / "data/raw/osm-cache"
    ox.settings.requests_timeout = 60
    print("Loading roads using the OSMnx cache", flush=True)
    graph = ox.graph_from_bbox(BUFFER, network_type="drive", retain_all=True)
    print("Road graph ready", flush=True)
    hospitals = directory_points() if args.directory else load_hospitals()
    result = build(graph, hospitals)
    result["hospital_geometry"] = "OSM nodes or bounding-box centers, not verified entrances"
    if args.directory:
        result.pop("hospital_filter")
        result["hospital_geometry"] = "Vidal directory coordinates"
        result["facility_source"] = DIRECTORY
        result["warnings"].append("Three selected sites including specialty care. Service suitability unknown.")
        for site in result["facilities"]["features"]:
            site["properties"]["source"] = DIRECTORY
    result["dataset_version"] = hashlib.sha256(json.dumps(result, sort_keys=True).encode()).hexdigest()[:16]
    result["prepared_utc"] = datetime.now(timezone.utc).isoformat()
    path = ROOT / "data/processed/bellandur.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(result, allow_nan=False), encoding="utf-8")
    temp.replace(path)
    print(path, {k: len(result[k]["features"]) for k in ("roads", "zones", "facilities")})
    print("Review flags", result["review"])


if __name__ == "__main__":
    main()
