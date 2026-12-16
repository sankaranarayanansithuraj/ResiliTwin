from statistics import median


def summarize(zones, routes, states):
    weights = {zone["id"]: zone["weight"] for zone in zones}
    if any(weight < 0 for weight in weights.values()) or sum(weights.values()) <= 0:
        raise ValueError("Zone weights must be nonnegative with a positive total")
    groups = {"timely": [], "delayed": [], "disconnected": []}
    for route in routes:
        groups[route["status"]].append(route["zone_id"])
    reachable = [route["travel_min"] for route in routes if route["travel_min"] is not None]
    return {
        "accessibility_percent": 100 * sum(weights[z] for z in groups["timely"]) / sum(weights.values()),
        "timely_zones": groups["timely"],
        "delayed_zones": groups["delayed"],
        "disconnected_zones": groups["disconnected"],
        "median_reachable_min": median(reachable) if reachable else None,
        "direct_failures": list(states.values()).count("direct_failure"),
        "cascading_failures": list(states.values()).count("cascading_failure"),
    }
