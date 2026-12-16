"""Prepare illustrative stress tests on the user's local road graph."""
from math import hypot
from .engine.simulation import simulate

CENTERS = [(77.667, 12.925), (77.675, 12.933), (77.683, 12.927)]
WARNING = ("Hypothetical 400 m stress areas, utilities and upgrade costs. Equal-weight origins, "
           "20 km/h assumed speed. Directory sites include specialist care. Operating status, "
           "entrances and suitability for emergencies are unverified.")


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
                           source="synthetic") for i, cutoff in enumerate((0.7, 0.85))]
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
                assumption_source="synthetic", changes=[dict(target_id=pump, field=field, value=value)]))
    return data


def baseline(data):
    return simulate(data, dict(scenario_id="baseline", flood_severity=0, storm_severity=0,
                               access_threshold_min=15))
