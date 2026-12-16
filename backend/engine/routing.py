from math import isfinite

import networkx as nx


def route_zones(roads, zones, facilities, states, threshold):
    reversed_roads = nx.DiGraph()
    reversed_roads.add_nodes_from(item["road_node"] for item in [*zones, *facilities])

    # With fixed nonnegative costs, keep the fastest OPEN edge in each direction.
    # Sorting by ID chooses a stable road ID when parallel edges have equal time.
    for road in sorted(roads, key=lambda item: item["id"]):
        if states[road["id"]] != "operational":
            continue
        source, target = road["to_node"], road["from_node"]
        travel_min = road["travel_min"]
        if not isfinite(travel_min) or travel_min < 0:
            raise ValueError(f"Road {road['id']} needs finite nonnegative travel_min")
        if reversed_roads.has_edge(source, target):
            if reversed_roads[source][target]["travel_min"] <= travel_min:
                continue
        reversed_roads.add_edge(source, target, travel_min=travel_min, id=road["id"])

    facilities_by_node = {}
    for facility in sorted(facilities, key=lambda item: item["id"]):
        if states[facility["id"]] == "operational":
            facilities_by_node.setdefault(facility["road_node"], facility["id"])

    times, paths = {}, {}
    if facilities_by_node:
        times, paths = nx.multi_source_dijkstra(
            reversed_roads, list(facilities_by_node), weight="travel_min"
        )

    result = []
    for zone in zones:
        node = zone["road_node"]
        travel_min = times.get(node)
        status = "disconnected"
        facility_id = None
        edge_ids = []
        if travel_min is not None:
            status = "timely" if travel_min <= threshold else "delayed"
            path = paths[node]
            facility_id = facilities_by_node[path[0]]
            edge_ids = [reversed_roads[u][v]["id"] for u, v in zip(path, path[1:])]
            edge_ids.reverse()
        result.append({"zone_id": zone["id"], "facility_id": facility_id,
                       "travel_min": travel_min, "path_edge_ids": edge_ids, "status": status})
    return result
