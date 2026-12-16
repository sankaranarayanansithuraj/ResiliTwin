import json
from pathlib import Path

import pytest

from backend.engine.dependencies import evaluate_assets
from backend.engine.hazards import road_stress
from backend.engine.simulation import simulate


FIXTURE = Path(__file__).parent / "fixtures" / "fixture.json"


def load_fixture():
    return json.loads(FIXTURE.read_text(encoding="utf-8"))


def scenario(name, flood=0, storm=0, threshold=15):
    return {"scenario_id": name, "flood_severity": flood,
            "storm_severity": storm, "access_threshold_min": threshold}


def test_stress_formula():
    assert road_stress(1, 1, 0.3) == pytest.approx(0.7)


def test_baseline_directions_and_path():
    result = simulate(load_fixture(), scenario("normal"))
    assert result["summary"]["accessibility_percent"] == 100
    assert [route["travel_min"] for route in result["zone_accessibility"]] == [9, 11, 7]
    assert result["zone_accessibility"][0]["path_edge_ids"] == ["A_J", "J_H"]

    data = load_fixture()
    data["facilities"][0]["road_node"] = "A"
    data["zones"].append({"id": "reverse", "road_node": "H", "weight": 1})
    result = simulate(data, scenario("normal"))
    assert result["zone_accessibility"][-1]["travel_min"] is None


@pytest.mark.parametrize(("name", "flood", "storm", "access"), [
    ("normal", 0, 0, 100), ("flood", 1, 0, 100 / 3),
    ("storm", 0, 1, 100), ("compound", 1, 1, 100 / 3),
])
def test_presets(name, flood, storm, access):
    data = load_fixture()
    inputs = scenario(name, flood, storm)
    result = simulate(data, inputs)
    assert result["summary"]["accessibility_percent"] == pytest.approx(access)
    assert simulate(data, inputs) == result
    json.dumps(result, allow_nan=False)


def test_threshold_equality_and_unreachable():
    data = load_fixture()
    data["roads"][2]["tolerance"] = 0.7
    result = simulate(data, scenario("flood", flood=1))
    assert result["closed_road_ids"] == ["J_H"]
    assert result["asset_states"]["J_H"] == "direct_failure"
    assert result["zone_accessibility"][0]["travel_min"] is None


def test_cascade_control_and_backup():
    data = load_fixture()
    data["assets"][1]["protection"] = 0.5
    assert simulate(data, scenario("flood", 1))["closed_road_ids"] == []
    inputs = scenario("compound", 1, 1)
    result = simulate(data, inputs)
    assert result["asset_states"]["J_H"] == "cascading_failure"
    assert [event["asset_id"] for event in result["cascade_events"]] == ["grid", "pump", "J_H"]
    assert result["cascade_events"][-1]["cause_ids"] == ["flood", "pump"]
    assert simulate(data, inputs, ["backup"])["closed_road_ids"] == []
    assert simulate(data, inputs) == result


def test_losing_one_supply():
    data = load_fixture()
    data["assets"].append({"id": "second_supply"})
    pump = data["assets"][1]
    pump["upstream_ids"].append("second_supply")
    states, _ = evaluate_assets(data["assets"], 1)
    assert states["pump"] == "operational"
    pump["dependency_rule"] = "ALL"
    states, _ = evaluate_assets(data["assets"], 1)
    assert states["pump"] == "cascading_failure"


def test_no_open_facilities():
    data = load_fixture()
    data["facilities"][0]["baseline_operational"] = False
    result = simulate(data, scenario("normal"))
    assert result["summary"]["accessibility_percent"] == 0
    assert result["summary"]["median_reachable_min"] is None


def test_open_parallel_edge_becomes_delayed_detour():
    data = load_fixture()
    edge = dict(data["roads"][2], id="J_H_alt", exposure=0, travel_min=12)
    data["roads"].append(edge)
    result = simulate(data, scenario("compound", 1, 1))
    a = result["zone_accessibility"][0]
    assert (a["status"], a["travel_min"], a["path_edge_ids"]) == (
        "delayed", 16, ["A_J", "J_H_alt"]
    )
