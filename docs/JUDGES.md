# Evaluating ResiliTwin v1.0.0

[Live application](https://resilitwin.onrender.com/) · [README](../README.md) · [Published release](https://github.com/sankaranarayanansithuraj/ResiliTwin/releases/tag/v1.0.0)

## The decision

A planner can fund backup power or improve drainage protection. When do they need both? Hold flood and storm at 1.0, the travel threshold at 15 minutes and the budget at ₹25 lakh. Run **Bellandur Live → Compound → Run Simulation → Optimize Portfolio**.

| Plan | Spend | Timely | Disconnected | Closed directed edges | Median among reachable origins |
|---|---:|---:|---:|---:|---:|
| No action | ₹0 | 10 | 5 | 268 | 7.36 min |
| Greedy | ₹10 lakh | 12 | 3 | 164 | 7.30 min |
| Exact | ₹25 lakh | 13 | 2 | 174 | 8.29 min |

[Source response](../evidence/frontend-final-release/benchmarks/bellandur-2500000/optimize-response.json) · [Portfolio screenshot](../evidence/frontend-final-release/browser/screenshots/03-portfolio-comparison-25L.png)

Each origin has weight one. The exact plan gains 3/15 × 100 = **20 percentage points**. Its median is higher because the set of reachable origins changes. Compare individual routes before drawing conclusions about travel times. A disconnected origin has a null time and contributes no time to the median.

## Work through one failure

Consider a road assigned to pump 1. Its exposure is 1.0 and tolerance is 0.60. Grid 1 fails at storm severity 0.85 or above. The pump loses power unless it has backup.

**Road stress = flood severity × exposure × (1 − effective protection)**, clipped to the range 0 to 1. A road closes when stress reaches or exceeds its tolerance.

| Pump 1 investment | Pump operating? | Effective protection | Stress | Road |
|---|---|---:|---:|---|
| None | No | 0 | 1.00 | Closed |
| Backup only | Yes | 0.30 | 0.70 | Closed |
| Protection only | No | 0 | 1.00 | Closed |
| Both | Yes | 0.50 | 0.50 | Open |

Backup costs ₹10 lakh and protection costs ₹15 lakh. Neither action alone opens this road in the compound scenario. In contrast, pump 0 covers roads with exposure 0.8. Backup alone reduces stress there to 0.8 × 0.7 = 0.56, below tolerance.

**Why greedy stops.** It picks pump 0 backup for an immediate two-origin gain. It then sees no positive one-step gain. Exact search considers the pump 1 pair together. At ₹35 lakh it can afford the pair and pump 0 backup, giving 15/15 timely origins even though 70 directed edges remain closed.

The six Bellandur options yield at most 2⁶ = 64 subsets, including no action. The engine skips unaffordable, excluded and conflicting combinations. It evaluates feasible portfolios once and uses those results for both methods. This comparison tests selection quality. Runtime savings from a stand-alone greedy implementation have not been measured here. Exhaustive search scales exponentially.

[Model parameters](../backend/bellandur.py) · [Stress equation](../backend/engine/hazards.py) · [Selection rules](../backend/engine/optimize.py)

## Inspect the chain and route

1. In the compound run, the 166 direct and 107 cascading failures sum to 273 events. The 268 closed directed edges are part of that total. Two supplies and three pumps account for the remaining five.
2. Open **Cascade Explorer** and select a grid event. Choose **Focused chain**. The dependency graph evaluates supplies before pumps. Grid 0 feeds pumps 0 and 2. Grid 1 feeds pump 1. A closed road is direct if it would still close with its configured pump operating. Otherwise the closure is cascading.
3. Inspect a residential origin before and after investment. The router keeps the fastest open parallel edge per direction, with stable ID tie-breaking. Reversing the graph lets one multi-source Dijkstra search find routes to the hospitals without allowing illegal one-way travel. The interface matches ordered `path_edge_ids` to road feature IDs.
4. A reachable trip at or below the threshold is timely. A longer trip is delayed. No available path means disconnected. Change the scenario and check that the old recommendation disappears before running again.

[Focused chain](../evidence/frontend-final-release/browser/screenshots/06-cascade-focused-chain.png) · [Simulation](../backend/engine/simulation.py) · [Routing](../backend/engine/routing.py) · [Metrics](../backend/engine/metrics.py)

## Data and scope

| Input | How v1.0.0 uses it | What remains uncertain |
|---|---|---|
| [Roads and origins](bellandur-audit.md) | 3,421 directed edges and 1,603 graph nodes. Travel time is length in metres × 0.003 minutes at 20 km/h. Fifteen sampled residential nodes carry equal weight. | Boundary truncation, congestion, population distribution, junctions and last-mile delay |
| [Emergency destinations](decision.md) | Sakra World Hospital and Manipal Hospitals Sarjapur Road. Representative points snap to road nodes 65.31 m and 51.76 m away. The live loader overlays the reviewed pair on the archived map. | Ambulance entrances, operating status, capacity and acceptance |
| [Healthcare inventory](facility-review.csv) | 26 OSM reference features are available for inspection. Only reviewed emergency campuses participate in routes. | A mapped healthcare feature alone cannot establish emergency eligibility. |
| [Hazards and costs](../backend/bellandur.py) | Nearest model centre within 400 m of a stored road vertex determines pump assignment and exposure 0.8, 1.0 or 0.9. Other roads use 0.1. Grid thresholds are 0.70 and 0.85. | Approximate distances can miss crossing segments. Pump locations, grid links, thresholds and prices are hypothetical. |
| [Terrain and hydrology](multifactor-screen.md) | Copernicus GLO-30 surface elevation, local relative height, slope and mapped water proximity support separate exploratory screening. | Buildings and vegetation affect elevation. Proximity alone cannot establish inundation. |

**Two different experiments.** The dashboard uses [nine precomputed cases](../evidence/release-v1/nine-configurations.json) at ₹25 lakh and full compound severity. It crosses 5, 10 and 15 minutes with upgraded protection of 0.4, 0.5 and 0.6. At 10 minutes, increasing protection from 0.4 to 0.5 changes best access from 73.33% to 80%. At 15 minutes the corresponding change is 80% to 86.67%.

The historical study separately screens roads by terrain and proximity. Its 110 low-lying directed edges near lakes are candidates for review. The [reviewed labels file](../data/raw/flood_history/observations/reviewed_road_labels.csv) contains no event labels in v1.0.0. Reports that identify only a corridor cannot establish which carriageway flooded. Absence of a report cannot establish dryness. [Validation](flood-validation-v2.md) requires both wet and dry observations in independent training and holdout events. These candidates do not control live closures.

## Replay the decision

Run this Python 3.12 example after [local setup](../README.md#run-locally). To use the hosted service, change the base to `https://resilitwin.onrender.com/api/bellandur`. The script checks that a fresh simulation reproduces the selected plan under identical conditions.

```python
import httpx

base = "http://127.0.0.1:8000/api/bellandur"
scenario = dict(flood_severity=1.0, storm_severity=1.0, access_threshold_min=15)

def run(operation, **inputs):
    response = httpx.post(f"{base}/{operation}", json=scenario | inputs, timeout=120)
    response.raise_for_status()
    return response.json()

before = run("simulate", selected_ids=[])
plan = run("optimize", budget_inr=2500000)
after = run("simulate", selected_ids=plan["selected_interventions"])
assert plan["dataset_version"] == after["dataset_version"] == before["dataset_version"]
assert set(plan["selected_interventions"]) == {"pump-1-backup", "pump-1-protection"}
assert plan["total_cost_inr"] == 2500000
assert after["summary"] == plan["exact"]["simulation"]["summary"]
assert set(after["closed_road_ids"]) == set(plan["exact"]["simulation"]["closed_road_ids"])
assert len(before["summary"]["timely_zones"]) == 10
assert len(after["summary"]["timely_zones"]) == 13
print(round(plan["improvement_pp"], 2), "percentage points")
```

### API reference

Use [OpenAPI](https://resilitwin.onrender.com/docs) for current field types. Requests use JSON and budgets use whole rupees.

| Method and path | Purpose |
|---|---|
| GET `/api/health` | Engine status and generic fixture metadata. Verify Bellandur separately. |
| GET `/api/network`, `/api/scenarios`, `/api/interventions` | Inspect synthetic inputs. |
| POST `/api/validate`, `/api/simulate`, `/api/optimize` | Synthetic contract. See [simulation](../contracts/simulate.request.json) and [optimization](../contracts/optimize.request.json). Generic optimization requires `candidate_ids`. |
| GET `/api/map/bellandur/raw-v1`, `/api/map/bellandur` | Compare the archived source with the reviewed map and modeled overlay. |
| GET `/api/bellandur/network`, `/api/bellandur/healthcare-reference` | Inspect the simulation network and the separate display layer. |
| POST `/api/bellandur/simulate`, `/api/bellandur/optimize` | Supply scenario fields plus `selected_ids` for replay or `budget_inr` for optimization. Omit generic candidate fields. |
| POST `/api/bellandur/budgets` | Pass the same scenario with `budgets_inr` as an array. |
| POST `/api/bellandur/report`, `/api/bellandur/report.pdf` | Use the optimization request to obtain JSON or PDF. |

Synthetic responses use `synthetic-v1` and `fixture-v1`. Their zone summary fields are counts. Bellandur uses `bellandur-ed-v1-stress-v1` and `stress-v1` with arrays of zone IDs. Never mix routes between datasets.

### Troubleshooting and evidence

- **No dashboard at the root.** Build the frontend before starting Uvicorn, then restart it.
- **HTTP 422.** Check severity bounds, positive travel threshold, request fields and intervention IDs for the selected model.
- **HTTP 503 after input replacement.** Stop all workers, restore the approved map and emergency sites together, validate and restart. Never change inputs in a running process. See the [cache lifecycle](backend-cache-stabilization.md).
- **Hosted app slow to start.** Open it before the presentation. Keep the local build and [downloaded reports](../evidence/frontend-final-release/browser/downloads/) available.
- **Evidence scope.** The [candidate report](FINAL_RELEASE_CANDIDATE.md) records testing before publication. Its opening status describes that checkpoint. The [published release](https://github.com/sankaranarayanansithuraj/ResiliTwin/releases/tag/v1.0.0) records the final release. Software regression results do not establish real-world emergency readiness.
