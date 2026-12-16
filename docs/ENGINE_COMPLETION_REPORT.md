# ResiliTwin engine completion

Magesh S.'s synthetic engine and backend-side verification are complete on integration/engine-api. The starting revision was 62c0ef7. The 38 existing tests passed in 2.76 s before edits. The final evidence run passed 175 tests in 7.76 s (8.02 s including runner overhead), with zero failures, skips or collection issues. FastAPI emitted one Starlette TestClient dependency deprecation warning. No additional dependency was installed.

## Engine behavior and cost

Magesh's engine covers intervention application, dependency evaluation, hazard propagation, healthcare routing, accessibility scoring, exact portfolio search and a greedy comparison. The API adapter translates the synthetic GeoJSON and stable IDs into the engine representation. Implementation history includes e879a2c and the API integration at 01bee6a. The implementation details below follow backend/engine.

- Each scenario deep-copies the dataset, sorts selected IDs and applies changes to named target fields. Unknown and duplicate IDs, incompatible interventions and competing writes are rejected. Copying requires time and memory proportional to dataset size.
- Utilities and facilities form a directed graph. Cycle and reference checks precede a lexicographic topological traversal. ALL needs every upstream supply, ANY needs one. Backup bypasses modeled storm and supply failures for baseline-operational assets. The traversal costs up to O((A+D) log A) time and O(A+D) space for A assets and D dependencies, plus reported causes.
- Road stress is clamped flood severity times exposure times one minus active protection. Reaching tolerance closes a road. A closure counts as cascading when the configured working pump would have prevented it. A linear road scan records states, closures and reasons.
- Routing sorts roads by ID and constructs a reversed directed graph using the fastest open parallel edge per direction. Multi-source Dijkstra starts at available hospitals. Distance search costs O((V+E) log V) after O(R log R) road sorting, with R input roads and E retained edges. Storing and extracting explicit paths adds work and space proportional to path materialization, potentially quadratic in V. Sorting facilities adds O(F log F). Threshold equality is timely. Accessibility uses zone weights. The unweighted median uses only reachable travel times.
- Exact search considers all 2^k subsets of k candidates. Budget, exclusions and target-field conflicts filter simulations. It maximizes timely weighted access, then minimizes INR cost, then breaks ties by sorted ID tuple. Time includes checks on every subset plus one simulation per feasible subset. Memory retains each feasible subset's simulation and ID tuple. Greedy uses these stored results, selecting a positive gain per additional INR and breaking ties by gain, cost and IDs. It stops when no addition improves access.

## Reproduced compound checkpoint

| Fixture-v1, 15-minute threshold | Before | Backup + pump upgrade |
| --- | ---: | ---: |
| Timely / delayed / disconnected | 1 / 0 / 2 | 3 / 0 / 0 |
| Weighted timely access | 33.33% | 100% |
| A / B / C travel minutes | unreachable / unreachable / 7 | 9 / 11 / 7 |
| Direct / cascading failures | 2 / 1 | 1 / 0 |
| Failed assets | supply, pump, JH | supply |
| JH stress and state | 1.0, closed | 0.5, open |
| Median among reachable zones | 7 min | 9 min |

The higher median includes the two restored trips. At INR 2,500,000 the exact search evaluated four feasible portfolios, spent the full budget, restored A and B and gained 66.67 percentage points at INR 37,500 per point. Greedy selected nothing and stayed at 33.33%. The initial supply outage persisted. Historical Step 24 before, after and optimization responses were replayed with numeric tolerances.

## Test and performance evidence

The 175 cases comprise 38 existing and 137 new. The new modules contain 118 contract cases, 14 engine cases, three invalid-weight cases, one map case and one offline restart case. Within the contract module, 78 body-validation negatives and three malformed-JSON cases cover validation and the execution endpoints. The 27 budget cases use an independent payoff calculation and exhaustive affordable portfolio enumeration across three candidate sets. Other checks cover defaults, OpenAPI, controls, Step 24, fixture differences, ordered route geometry and state isolation with five interleaved repetitions. The 64 scenario-matrix rows are assertions within one test. All eight intervention subsets use four presets and two thresholds. The offline test checks both server starts. See evidence/step27/regression_test_summary.json for nonoverlapping module counts.

**Routing defect fixed.** Negative, NaN and infinite open-road travel times reached Dijkstra. A single edge produced an invalid distance without an error. All three tests in tests/test_routing_weights.py failed before the guard in backend/engine/routing.py and passed after it. Zero-time edges still work.

| Warm workload, 21 samples each | Median ms | Maximum ms |
| --- | ---: | ---: |
| Read and decode local engine fixture | 0.1398 | 0.3329 |
| Build representative four-road directed graph | 0.0050 | 0.0090 |
| Engine simulation | 0.0985 | 0.1289 |
| Exact optimization including greedy | 0.4536 | 0.7217 |
| In-process HTTP simulation | 5.2264 | 6.9976 |

Measurements are local, with three candidates and four feasible portfolios under the benchmark budget. The graph benchmark isolates NetworkX construction. Simulation includes the production routing path. The exponential search and retained results limit extrapolation to larger catalogs.

## Reproduction

Run from the repository root. Start the backend in one PowerShell session.

```powershell
.\.venv\Scripts\Activate.ps1
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

In a second session, these commands run verification and replay both sides of the investment decision.

```powershell
.\.venv\Scripts\python.exe -m pytest -q
$api = 'http://127.0.0.1:8000/api'
$scenario = Get-Content contracts/simulate.request.json -Raw | ConvertFrom-Json
$before = Invoke-RestMethod "$api/simulate" -Method Post -ContentType application/json -Body ($scenario | ConvertTo-Json)
$opt = Invoke-RestMethod "$api/optimize" -Method Post -ContentType application/json -InFile contracts/optimize.request.json
$scenario.selected_ids = $opt.selected_interventions
$after = Invoke-RestMethod "$api/simulate" -Method Post -ContentType application/json -Body ($scenario | ConvertTo-Json)
$before.summary
$after.summary
$opt | ConvertTo-Json -Depth 8
```

To refresh the generated Step 25–28 results explicitly, run ` .\.venv\Scripts\python.exe -m scripts.verify_engine --evidence `. Plain pytest leaves the committed evidence intact.

## Scope and remaining dependencies

The equal zone weights represent modeled zone access. H remains available. Hazard exposure, utility dependencies, restoration effects, travel times and costs in the simulation are synthetic. The engine assumes a validated dataset. There is no separate master road-node registry. An isolated node can represent a valid unreachable origin.

The local Bellandur map version is 577ae755eee0b70d. The supplied stress-v1 identifier differs from this file. Read-only checks found 3,421 valid road features, 1,603 nodes, 15 zone references and 26 facility references, with 27 weak and 50 strong components. Facility and zone road-node references resolved. All 3,421 roads lack usable exposure or tolerance. The preview lacks the utility assets, dependency definitions and intervention catalog needed for disaster simulation. The API adapter assigns synthetic-v1 and supplies synthetic assumptions. Using the preview for real scenarios requires owner-reviewed data, a version-aware adapter and a separately validated model.

Provider classification, potential duplicates and co-location, facility entrances and snapping, availability and a recalculated baseline remain data-owner tasks. The map contains one unresolved review entry. Previously reported baseline access and facility-specific reachability were outside this structural check. See evidence/step25/bellandur_map_validation.json. Proposed frontend mocks differ from the HTTP contract in request requirements, envelopes, IDs, states and summary types. Backend replay is verified. API/frontend owners retain approval and browser integration. See evidence/step26/ENGINE_API_COMPATIBILITY.md and evidence/step28/offline_dependencies.md.
