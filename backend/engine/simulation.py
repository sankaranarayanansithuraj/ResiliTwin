from .dependencies import evaluate_assets
from .hazards import road_stress
from .interventions import apply_interventions
from .metrics import summarize
from .routing import route_zones


def simulate(dataset, scenario, intervention_ids=()):
    flood = scenario["flood_severity"]
    storm = scenario["storm_severity"]
    threshold = scenario["access_threshold_min"]
    if not 0 <= flood <= 1 or not 0 <= storm <= 1 or not 0 < threshold < float("inf"):
        raise ValueError("Severities must be 0–1 and travel threshold must be positive and finite")

    selected = sorted(intervention_ids)
    data = apply_interventions(dataset, selected)
    assets = data["assets"] + data["facilities"]
    states, events = evaluate_assets(assets, storm)
    assets_by_id = {asset["id"]: asset for asset in assets}
    stresses = {}
    closed = []
    for road in data["roads"]:
        road_id = road["id"]
        pump_id = road.get("pump_id")
        configured = assets_by_id[pump_id]["protection"] if pump_id else 0
        active = configured if pump_id and states[pump_id] == "operational" else 0
        stress = road_stress(flood, road["exposure"], active)
        stresses[road_id] = stress
        states[road_id] = "operational"
        if stress >= road["tolerance"]:
            closed.append(road_id)
            protected_stress = road_stress(flood, road["exposure"], configured)
            direct = protected_stress >= road["tolerance"]
            states[road_id] = "direct_failure" if direct else "cascading_failure"
            causes = ["flood"] if direct else ["flood", pump_id]
            events.append({"asset_id": road_id, "cause_ids": causes,
                           "reason": f"Flood stress {stress:.2f} reached road tolerance {road['tolerance']:.2f}."})

    routes = route_zones(data["roads"], data["zones"], data["facilities"], states, threshold)
    return {
        "scenario_id": scenario["scenario_id"],
        "input_snapshot": dict(scenario),
        "dataset_version": data["dataset_version"],
        "selected_interventions": selected,
        "asset_states": states,
        "failed_assets": [asset_id for asset_id, status in states.items()
                          if status in {"direct_failure", "cascading_failure"}],
        "closed_road_ids": closed,
        "facility_states": {facility["id"]: states[facility["id"]] for facility in data["facilities"]},
        "cascade_events": [dict(event, step=i) for i, event in enumerate(events, 1)],
        "road_stress": stresses,
        "zone_accessibility": routes,
        "summary": summarize(data["zones"], routes, states),
    }
