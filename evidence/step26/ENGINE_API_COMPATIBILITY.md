# Frontend contract verification

The replay and geometry joins in frontend_contract_tests.json exercise the engine-backed HTTP surface. contracts/README.md and the live OpenAPI request schemas describe this implementation. docs/api-contract/v1 marks its mocks as proposed and awaiting approval. The repository contains a frontend placeholder. Browser behavior and approval of a common version remain open.

| Consumer need | Live field or operation | Difference from proposed mocks |
| --- | --- | --- |
| Draw roads and zones | GET /api/network returns roads, facilities and zones as separate GeoJSON collections. Join feature.id to properties.id. Read utilities from assets. | Mock network.network combines features. Road AJ and supply use A_J and grid in the proposed engine fixture. Never join across these datasets. |
| Display closures and failures | Use closed_road_ids, failed_assets and ordered cascade_events. asset_states gives open/closed for roads and operational/failed for utilities. | Mock states report failure attribution directly. In the live default compound case JH closes from flood stress even with the original powered pump. |
| Draw routes | Join each path_edge_ids array to road LineStrings in order. zone_id and facility_id join to their own collections. Unreachable returns null facility/time and an empty path. | Route semantics coincide when used with the matching network. |
| Summarize access | summary.timely_zones, delayed_zones and disconnected_zones are integer counts. For IDs filter zone_accessibility by status. | Mocks put ID arrays in those summary fields. |
| Select and price investments | GET /api/interventions returns options. POST /api/optimize requires candidate_ids and integer budget_inr. POST /api/simulate accepts selected_ids. | The proposed optimization request omits candidate_ids and returns HTTP 422 with detail locating that field. Its proposed intervention_ids simulation field is forbidden by the live model. |
| Compare investments | Send the same hazard and threshold twice, first with empty selected_ids, then with the optimizer's selected_interventions. Read improvement_pp and report.newly_timely_zone_ids. | Proposed optimization includes nested no_action and exact simulations. Live greedy_comparison contains a portfolio summary. |
| Interpret versions | The live schema_version is 1.0, model_version fixture-v1, dataset_version synthetic-v1. Read example, warnings and assumptions. | Mocks use data_mode and uncertainty. The separate Bellandur endpoint uses its own version and geometry. |

**Reproduction** from the repository root uses the existing environment.

```powershell
.\.venv\Scripts\python.exe -m pytest -q tests/test_contract_regression.py -k "frontend or proposed"
```

For example, POST the body from docs/api-contract/v1/optimization-request.json to /api/optimize to reproduce the missing-field response in the evidence. Posting contracts/optimize.request.json supplies candidate_ids and returns backup and pump_upgrade. The API owner and frontend consumer can use the table to align the request and display code or approve a versioned adapter. No frontend or API implementation was edited.
