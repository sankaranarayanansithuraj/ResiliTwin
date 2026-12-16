# ResiliTwin contract v1.0 for team review

From the root run python -m pip install -r requirements.txt, python -m pytest -q and python -m uvicorn backend.main:app. Open http://127.0.0.1:8000/docs.

GET /api/network returns roads, zones and facilities as GeoJSON collections plus assets. WGS84 coordinates use longitude first. Use string IDs, metres, minutes, whole INR and percentages from 0 to 100. Treat all coordinates, costs and exposures as synthetic. GET /api/scenarios and /api/interventions supply controls. POST either request to /api/validate to resolve defaults. Presets fill omitted severities before schema validation. Explicit values override presets.

Nanda can load the response JSON files directly with a visible sample banner. Magesh can check the directed graph against A 9, B 11 and C 7 minutes to H. POST to /api/simulate and /api/optimize with the corresponding request files for hand-calculated fixture replay. Other valid inputs return 503 until the engine is connected. The optimizer counts affordable portfolios including the empty set. Baseline accessibility in optimization means stressed access before upgrades. Review selected_ids, failure attribution and portfolio counting together before integration.

Fixture derived from section 6 of the team handbook. AI assistance from OpenAI Codex for API scaffolding, example files and tests.
