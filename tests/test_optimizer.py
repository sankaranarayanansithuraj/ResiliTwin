import json
from pathlib import Path

import pytest

from backend.engine.optimize import optimize
from backend.engine.report import build_report
from backend.engine.simulation import simulate


def load_case():
    fixture = Path(__file__).parent / "fixtures" / "fixture.json"
    return json.loads(fixture.read_text(encoding="utf-8")), {
        "scenario_id": "compound", "flood_severity": 1, "storm_severity": 1,
        "access_threshold_min": 15,
    }


@pytest.mark.parametrize(("budget", "expected", "cost"), [
    (0, [], 0), (2400000, [], 0),
    (2500000, ["backup", "pump_upgrade"], 2500000),
    (4000000, ["backup", "pump_upgrade"], 2500000),
])
def test_budget_boundaries(budget, expected, cost):
    data, inputs = load_case()
    result = optimize(data, inputs, budget)
    assert result["selected_interventions"] == expected
    assert result["total_cost_inr"] == cost
    assert result["optimized_accessibility"] >= result["greedy_comparison"]["accessibility_percent"]
    json.dumps(result, allow_nan=False)


def test_exact_beats_greedy_and_resets():
    data, inputs = load_case()
    result = optimize(data, inputs, 2500000)
    assert result["greedy_comparison"]["selected_interventions"] == []
    assert result["baseline_accessibility"] == pytest.approx(100 / 3)
    assert result["optimized_accessibility"] == 100
    assert result["improvement_pp"] == pytest.approx(200 / 3)
    assert result["evaluated_portfolios"] == 4
    assert build_report(result)["newly_timely_zone_ids"] == ["A", "B"]
    assert optimize(data, inputs, 2500000) == result


def test_sensitivity_changes_winner():
    data, inputs = load_case()
    for tolerance, expected in [
        (0.45, []), (0.60, ["backup", "pump_upgrade"]), (0.75, ["backup"]),
    ]:
        data["roads"][2]["tolerance"] = tolerance
        assert optimize(data, inputs, 2500000)["selected_interventions"] == expected


def test_bad_inputs():
    data, inputs = load_case()
    with pytest.raises(ValueError):
        optimize(data, inputs, -1)
    with pytest.raises(ValueError):
        optimize(data, inputs, 2500000, ["backup", "backup"])
    with pytest.raises(ValueError):
        simulate(data, dict(inputs, storm_severity=1.5))
