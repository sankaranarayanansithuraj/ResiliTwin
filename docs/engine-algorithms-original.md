# ResiliTwin engine

## Model and units

The engine accepts a validated dataset of directed roads, zones, facilities, utility assets, and interventions. Road travel times and the access threshold are in minutes. When a source provides length in metres and speed in km/h, the adapter can calculate `travel_min = 0.06 × length_m / speed_kmh` with strictly positive speed. Costs and budgets are whole INR. Severities, exposure, protection and tolerance are fractions from 0 to 1.

The utility and facility dependency graph must be acyclic. The engine evaluates suppliers first. `ANY` requires at least one operational supplier and `ALL` requires every supplier. Storm severity at or above an asset cutoff causes direct failure. In this model, backup keeps a baseline-operational asset working through storm and supply outages. A pump that is unavailable contributes zero protection. For a road, stress is `clamp(flood_severity × exposure × (1 − active_protection), 0, 1)`. Stress at or above the road tolerance closes it. The engine attributes a closure to the cascade if the configured pump protection would have kept the road open.

The engine removes closed roads before selecting the fastest open edge for each directed node pair. Equal-time parallel edges use the lowest road ID. Multi-source Dijkstra starts at operating facilities on the reversed graph. Returned route edge IDs are in zone-to-facility order. Times at or below the threshold are timely, longer routes are delayed, and unreachable zones have JSON `null` travel times. Timely access is 100 times the timely zone weight divided by total zone weight. Median reachable time is unweighted.

## Portfolio selection

Each simulation starts from a fresh baseline. The no-action comparison uses the same hazards and an empty portfolio. A feasible portfolio fits the budget, respects exclusions, and has at most one edit to each target field. Greedy adds the feasible intervention with the largest positive marginal access gain per INR, preferring free beneficial interventions. Exact search maximizes timely access over every feasible subset. Ties favor lower total cost, then lexicographically ordered intervention IDs. Eight candidates produce up to 256 subsets before filtering. The report lists newly timely zones and expresses improvement in percentage points.

## Synthetic fixtures and measured results

`tests/fixtures/fixture.json` contains `fixture-v1`. The graph has four roads and three equally weighted zones. A and B share `J_H`; C takes `C_H`. The hospital H is independent. With a 15-minute threshold, normal trip times are 9, 11 and 7 minutes. Timely access was 100% under normal and storm-only conditions and 33.33% under flood-only and compound conditions. The baseline pump protection of 0.30 gives `J_H` flood-only stress of 0.70, above its tolerance of 0.60.

The cascade control is a copy of `fixture-v1` with only the pump protection raised to 0.50. Flood-only stress on `J_H` drops to 0.50 and the road stays open. Compound hazards trip `grid`, disable `pump`, and close `J_H` in that order. Backup restores access to A and B. A repeat of the compound run without backup reproduces the original closure.

At ₹25 lakh under the original compound fixture, exact search evaluated four feasible portfolios. It selected `backup` and `pump_upgrade` for INR 2,500,000. Both A and B regained timely access, increasing it from 33.33% to 100% (+66.67 percentage points). Greedy selected nothing because the two upgrades individually produced zero marginal access gain. At ₹40 lakh the road upgrade also reached 100%, so the cheaper pair won. The empty portfolio won at ₹0 and ₹24 lakh.

| `J_H` tolerance | Exact portfolio at ₹25 lakh | Timely access | Cost (INR) |
| ---: | --- | ---: | ---: |
| 0.45 | Empty | 33.33% | 0 |
| 0.60 | `backup`, `pump_upgrade` | 100% | 2,500,000 |
| 0.75 | `backup` | 100% | 1,000,000 |

Run from the repository root with Python 3.12 and an environment containing NetworkX and pytest. The commands below passed on Windows with Python 3.12.6, NetworkX 3.7 and pytest 9.2.0.

```powershell
.\.venv\Scripts\python.exe -m json.tool tests/fixtures/fixture.json
.\.venv\Scripts\python.exe -m pytest tests/test_engine.py -q
.\.venv\Scripts\python.exe -m pytest tests/test_engine.py tests/test_optimizer.py -q
.\.venv\Scripts\python.exe -m pytest tests/test_optimizer.py -k sensitivity -vv
```

The combined suite passed 18 tests. Protection levels, road thresholds, utility dependencies and intervention costs are illustrative. Equal zone weights describe the share of modeled zones with access. Population-level interpretation requires population weights and validated coverage. Bellandur GIS performance and outcomes still require a Bellandur dataset and corresponding inputs.

## API integration handoff

Use `simulate(dataset, scenario, intervention_ids=())`, `optimize(dataset, scenario, budget_inr, candidate_ids=None)` and `build_report(comparison)` from `backend.engine.simulation`, `backend.engine.optimize` and `backend.engine.report`, respectively. The engine scenario takes `scenario_id`, `flood_severity`, `storm_severity` and `access_threshold_min`. Map the HTTP `selected_ids` into the simulation argument and pass the validated integer budget and candidate IDs to optimization.

The API dataset uses road IDs `AJ`, `BJ`, `JH`, `CH` and utility ID `supply`. `backend.engine.api_adapter` preserves these IDs so returned route and closure IDs join directly to GeoJSON. It flattens feature properties, maps facility supply references, links protected roads to their pumps, and converts intervention edits into engine changes. It uses the synthetic `0.8` storm threshold for supply assets that lack an explicit threshold. The HTTP layer supplies the model metadata and warnings. Simulation responses expose zone counts and map-facing states, and optimization embeds the generated access report.

At the default pump protection of 0.30 the engine classifies `J_H` as a direct closure, including under compound hazards. The historical API example marks `JH` as a cascading failure. The live API follows the engine attribution. Use the 0.50 cascade control to show a storm-caused road closure.

## Local demo sequence

Start the integration backend with `.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000`. Verify `/api/health` reports engine mode. Post `{"scenario_id":"baseline"}` to `/api/simulate` for the three normal routes. Run the cascade-control test with `.\.venv\Scripts\python.exe -m pytest tests/test_engine.py -k cascade_control -vv` and show the `grid → pump → J_H` trace. Post `contracts/optimize.request.json` to `/api/optimize` for the ₹25 lakh portfolio and report. Change `budget_inr` to `2400000` to show the budget boundary. Use the tolerance table above for the sensitivity comparison.
