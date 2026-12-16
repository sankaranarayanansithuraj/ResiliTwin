from .optimize import optimize as optimize_portfolios
from .report import build_report
from .simulation import simulate as simulate_scenario


SUPPLY_STORM_THRESHOLD = 0.8
ASSUMPTIONS = (
    "Synthetic flood exposure and utility dependencies",
    "Backup supplies the pump through modeled outages",
    "Synthetic grid storm cutoff of 0.8 unless specified by the dataset",
)


def _dataset(network, options):
    roads = [dict(feature["properties"]) for feature in network["roads"]["features"]]
    roads_by_id = {road["id"]: road for road in roads}
    assets = []
    for item in network["assets"]:
        asset = dict(item)
        rule = asset.get("dependency_rule", "any").upper()
        asset["dependency_rule"] = "ANY" if rule == "INDEPENDENT" else rule
        if asset.get("kind") == "supply":
            asset.setdefault("storm_threshold", SUPPLY_STORM_THRESHOLD)
        for road_id in asset.get("protected_edge_ids", ()):
            road = roads_by_id[road_id]
            if road.setdefault("pump_id", asset["id"]) != asset["id"]:
                raise ValueError(f"Multiple pumps protect road {road_id}")
        assets.append(asset)

    for road in roads:
        if "travel_min" not in road:
            speed = road["speed_kmh"]
            if speed <= 0:
                raise ValueError(f"Road {road['id']} needs a positive speed")
            road["travel_min"] = 0.06 * road["length_m"] / speed

    facilities = [dict(feature["properties"]) for feature in network["facilities"]["features"]]
    for facility in facilities:
        facility.setdefault("upstream_ids", facility.get("supply_ids", ()))

    return {
        "dataset_version": "synthetic-v1",
        "roads": roads,
        "zones": [feature["properties"] for feature in network["zones"]["features"]],
        "facilities": facilities,
        "assets": assets,
        "interventions": [
            {
                "id": option["id"],
                "cost_inr": option["cost_inr"],
                "exclusions": option.get("exclusions", ()),
                "changes": [
                    {"target_id": target, "field": field, "value": value}
                    for target in option["target_ids"]
                    for field, value in option["parameter_changes"].items()
                ],
            }
            for option in options
        ],
    }


def simulate(snapshot, network, options):
    data = _dataset(network, options)
    result = simulate_scenario(data, snapshot, snapshot["selected_ids"])
    summary = dict(result["summary"])
    for key in ("timely_zones", "delayed_zones", "disconnected_zones"):
        summary[key] = len(summary[key])

    states = result["asset_states"]
    facility_states = result["facility_states"]
    summary_access = summary["accessibility_percent"]
    threshold = snapshot["access_threshold_min"]
    return {
        "assumptions": list(ASSUMPTIONS),
        "asset_states": {
            **{asset["id"]: "operational" if states[asset["id"]] == "operational" else "failed"
               for asset in data["assets"]},
            **{road["id"]: "open" if states[road["id"]] == "operational" else "closed"
               for road in data["roads"]},
        },
        "failed_assets": result["failed_assets"],
        "closed_road_ids": result["closed_road_ids"],
        "facility_states": {key: "available" if value == "operational" else "unavailable"
                            for key, value in facility_states.items()},
        "cascade_events": result["cascade_events"],
        "road_stress": result["road_stress"],
        "zone_accessibility": result["zone_accessibility"],
        "summary": summary,
        "explanation": f"{summary_access:.2f}% of modeled zone weight can reach a hospital within {threshold:g} minutes.",
    }


def optimize(snapshot, network, options):
    result = optimize_portfolios(
        _dataset(network, options), snapshot, snapshot["budget_inr"], snapshot["candidate_ids"]
    )
    report = build_report(result)
    keys = (
        "selected_interventions", "total_cost_inr", "remaining_budget_inr",
        "baseline_accessibility", "optimized_accessibility", "improvement_pp", "evaluated_portfolios",
    )
    greedy = result["greedy_comparison"]
    return {
        **{key: result[key] for key in keys},
        "assumptions": list(ASSUMPTIONS),
        "greedy_comparison": {key: greedy[key] for key in (
            "selected_interventions", "accessibility_percent", "total_cost_inr",
        )},
        "explanation": report["explanation"],
        "report": report,
    }
