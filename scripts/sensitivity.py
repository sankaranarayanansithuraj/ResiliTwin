"""Run deterministic Bellandur stress tests on the locally exported network."""
from collections import Counter
from copy import deepcopy
import json
from pathlib import Path

from backend.engine.optimize import optimize
from backend.engine.simulation import simulate


def sweep(network):
    data = deepcopy(network)
    reference = None
    rows = []
    for threshold in (15, 5, 10):
        scenario = dict(scenario_id="compound", flood_severity=1, storm_severity=1,
                        access_threshold_min=threshold)
        for protection in (0.5, 0.4, 0.6):
            for option in data["interventions"]:
                for change in option["changes"]:
                    if change["field"] == "protection":
                        change["value"] = protection
            result = optimize(data, scenario, 2500000)
            if reference is None:
                reference = result["selected_interventions"]
            fixed = simulate(data, scenario, reference)["summary"]["accessibility_percent"]
            rows.append(dict(minutes=threshold, protection=protection,
                             no_action=result["baseline_accessibility"],
                             greedy=result["greedy_comparison"]["accessibility_percent"],
                             original_plan=fixed, best=result["optimized_accessibility"],
                             gap_pp=result["optimized_accessibility"] - fixed,
                             selected=result["selected_interventions"],
                             cost_inr=result["total_cost_inr"]))
    return rows


def main():
    folder = Path(__file__).resolve().parents[1] / "data/processed"
    data = json.loads((folder / "network.json").read_text(encoding="utf-8"))
    rows = sweep(data)
    print("Minutes Protection No-action Greedy Original Best  Selected")
    for r in rows:
        print(f"{r['minutes']:7} {r['protection']:10.0%} {r['no_action']:9.2f} "
              f"{r['greedy']:6.2f} {r['original_plan']:8.2f} {r['best']:6.2f}",
              ", ".join(r["selected"]) or "none")
    counts = Counter(tuple(r["selected"]) for r in rows)
    print("Original selection repeated:", counts[tuple(rows[0]["selected"])], "of", len(rows))
    print("Largest original-plan gap (pp):", round(max(r["gap_pp"] for r in rows), 2))
    report = dict(dataset_version=data["dataset_version"], budget_inr=2500000,
                  flood_severity=1, storm_severity=1, rows=rows,
                  warnings=data.get("warnings", []) + ["Illustrative parameter grid, not probabilities."])
    output = folder / "sensitivity.json"
    output.write_text(json.dumps(report, indent=2, allow_nan=False), encoding="utf-8")
    print(output)


if __name__ == "__main__":
    main()
