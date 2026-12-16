# ResiliTwin contract v1.0 for team review

From the root run python -m pip install -r requirements.txt, python -m pytest -q and python -m uvicorn backend.main:app. Open http://127.0.0.1:8000/docs.

GET /api/network returns roads, zones and facilities as GeoJSON collections plus assets. WGS84 coordinates use longitude first. Use string IDs, metres, minutes, whole INR and percentages from 0 to 100. Treat all coordinates, costs and exposures as synthetic. GET /api/scenarios and /api/interventions supply controls. POST either request to /api/validate to resolve defaults. Presets fill omitted severities before schema validation. Explicit values override presets.

The response JSON files are hand-calculated examples for the dashboard. POST their paired request files to `/api/simulate` and `/api/optimize` to run the synthetic network through the engine. `/api/health` reports `mode: engine` and live results carry `example: false`. The normal paths to H take 9, 11 and 7 minutes for A, B and C. The optimizer counts affordable compatible portfolios including the empty set. Baseline accessibility in optimization means stressed access before upgrades. The optimization response includes the report and the newly timely zone IDs.

The engine uses a synthetic storm cutoff of 0.8 for `supply`. Under default compound inputs, `JH` would close at 0.30 pump protection even with power, so the live response counts it as a direct flood closure. Its timely access matches the historical example, which attributes the closure to the cascade.

Fixture derived from section 6 of the team handbook. AI assistance from OpenAI Codex for API scaffolding, example files and tests.
