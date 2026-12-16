# Backend integration v1

The synthetic POST /api/simulate and /api/optimize use the live fixture-v1 adapter.
Generic optimization requires candidate_ids. Bellandur optimization accepts budget_inr
and city scenario fields. Replay selected_interventions as selected_ids in the city simulator.
GET /api/map/bellandur continues to return the enriched two-site emergency map.
GET /api/map/bellandur/raw-v1 serves the unmodified archived geographic input for audit only.
The original map equality test targets this separate route. Never route emergencies from the archive.
The Bellandur model remains stress-v1. Terrain screening does not alter the simulation.
Both engine-original documents preserve branch-specific historical guidance.
Run python -m pytest -q before committing. Keep the baseline evidence unchanged.
