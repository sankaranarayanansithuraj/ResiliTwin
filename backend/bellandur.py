"""Prepare illustrative stress tests on the user's local road graph."""
from pathlib import Path
from math import hypot, isfinite
import networkx as nx
from .engine.simulation import simulate

EMERGENCY_SITES = Path(__file__).resolve().parents[1] / "data/processed/emergency-sites.json"
CENTERS = [(77.667, 12.925), (77.675, 12.933), (77.683, 12.927)]
WARNING = ("Hypothetical 400 m stress areas, utilities and upgrade costs. Equal-weight origins, "
           "20 km/h assumed speed. Emergency destinations use published service descriptions. Operating status, "
           "entrances and suitability for emergencies are unverified.")


GRID_POINTS = [(77.662, 12.929), (77.679, 12.939)]
UNCERTAINTY = {
    "mode": "mixed",
    "assumed": ["20 km/h constant speed", "equal origin weights", "all destinations available"],
    "synthetic": ["utilities and coordinates", "stress areas", "thresholds", "costs", "effectiveness"],
    "unknown": ["emergency suitability", "entrances", "traffic", "actual flood depth"],
}


def audit(data):
    graph = nx.DiGraph()
    for road in data["roads"]:
        if not isfinite(road["travel_min"]) or road["travel_min"] < 0:
            raise ValueError(f"Invalid travel time for {road['id']}")
        graph.add_edge(road["from_node"], road["to_node"])
    origins = {z["id"]: z["road_node"] for z in data["zones"]}
    connected = set()
    counts = {}
    for facility in data["facilities"]:
        node = facility["road_node"]
        upstream = nx.ancestors(graph, node) | {node}
        reachable = {key for key, start in origins.items() if start in upstream}
        counts[facility["id"]] = len(reachable)
        connected.update(reachable)
        facility.setdefault("service_assumption", "unverified")
        facility["availability_assumed"] = True
    return dict(node_count=len(graph), weak_components=nx.number_weakly_connected_components(graph),
                strong_components=nx.number_strongly_connected_components(graph),
                origins_reaching_facility=counts, unreachable_origins=sorted(set(origins)-connected),
                unnamed_facilities=[f["id"] for f in data["facilities"] if not f.get("name")])


def prepare(source):
    data = {"dataset_version": source["dataset_version"] + "-stress-v1"}
    for layer in ("roads", "zones", "facilities"):
        data[layer] = [dict(f["properties"]) for f in source[layer]["features"]]
        ids = [item["id"] for item in data[layer]]
        if not ids or len(ids) != len(set(ids)):
            raise ValueError(f"Empty or duplicate IDs in {layer}")
    nodes = {r[k] for r in data["roads"] for k in ("from_node", "to_node")}
    if any(item["road_node"] not in nodes for item in data["zones"] + data["facilities"]):
        raise ValueError("Unknown road node in destinations or origins")
    data["connectivity"] = audit(data)
    data["uncertainty"] = UNCERTAINTY
    groups = [[] for _ in CENTERS]
    for edge, feature in zip(data["roads"], source["roads"]["features"]):
        points = feature["geometry"]["coordinates"]
        distances = [min(hypot((x-lon)*108500, (y-lat)*110600) for x,y in points)
                     for lon,lat in CENTERS]
        index = distances.index(min(distances))
        edge.update(exposure=0.1, tolerance=0.6)
        if distances[index] <= 400:
            edge.update(exposure=(0.8, 1.0, 0.9)[index], pump_id=f"pump-{index}")
            groups[index].append(edge["id"])
    data["assets"] = [dict(id=f"grid-{i}", kind="supply", storm_threshold=cutoff,
                           center=GRID_POINTS[i], upstream_ids=[], source="synthetic") for i, cutoff in enumerate((0.7, 0.85))]
    data["interventions"] = []
    for index, edges in enumerate(groups):
        if not edges:
            continue
        pump = f"pump-{index}"
        data["assets"].append(dict(id=pump, kind="pump", upstream_ids=[f"grid-{index%2}"],
                                   dependency_rule="ALL", protection=0.3, protected_edge_ids=edges,
                                   center=CENTERS[index], source="synthetic"))
        for field, value, cost in [("backup", True, 1000000), ("protection", 0.5, 1500000)]:
            data["interventions"].append(dict(id=f"{pump}-{field}", cost_inr=cost,
                target_ids=[pump], exclusions=[], parameter_changes={field: value},
                assumption_source="synthetic", changes=[dict(target_id=pump, field=field, value=value)]))
    for item in data["assets"]:
        item["geometry"] = dict(type="Point", coordinates=list(item["center"]))
    return data


def baseline(data):
    return simulate(data, dict(scenario_id="baseline", flood_severity=0, storm_severity=0,
                               access_threshold_min=15))


def emergency_map(source):
    """Apply reviewed points only to the two matched road snapshots."""
    import json
    if source["dataset_version"] not in {"04fd2b9c5d3f0093", "577ae755eee0b70d"}:
        raise ValueError("Review the new map and facility snaps before enabling emergency routing.")
    sites = json.loads(EMERGENCY_SITES.read_text(encoding="utf-8"))
    result = dict(source, facilities=sites, dataset_version="bellandur-ed-v1",
                  source_version=source["dataset_version"], hospital_geometry="Representative points",
                  facility_source="See each feature's source and service_source",
                  warnings=[WARNING], uncertainty=UNCERTAINTY)
    result.pop("hospital_filter", None)
    return result
