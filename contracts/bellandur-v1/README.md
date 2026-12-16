# Bellandur frontend contract v1

Show “Synthetic demo” while using these files. This tiny graph has invented geometry and travel times. Responses were generated with the Bellandur engine at 09ae5ed. Replace the entire set together when switching datasets. The older root contracts use a different fixture format.

| Method | Path | Example |
|---|---|---|
| GET | /api/map/bellandur | map.json |
| GET | /api/bellandur/network | network.json |
| POST | /api/bellandur/simulate | baseline, simulate and upgraded request/response pairs |
| POST | /api/bellandur/optimize | optimize.request.json and optimize.response.json |

Use the GeoJSON FeatureCollections roads, zones and facilities from map.json. Coordinates use WGS84 [longitude, latitude]. Join feature.id to the corresponding network array item.id as strings. Network properties supply exposure, tolerance and pump_id when present. Keep parallel edges separate. Pump center is an illustrative stress-area center. Grid nodes have no mapped position. Draw grid dependencies schematically. Rebuild joins when dataset_version changes. The network version adds a stress-model suffix to the map version.

Send numeric flood_severity and storm_severity in [0,1], positive access_threshold_min (default 15). For simulation add selected_ids (array of unique intervention IDs, default empty). For optimization add budget_inr (nonnegative integer). Read IDs, cost_inr and changes from network.interventions. Display HTTP 422 detail for invalid inputs and 404 for a missing map. Use a Vite /api proxy to the local API on port 8000.

asset_states maps ID to operational, direct_failure, cascading_failure or baseline_unavailable. Road closure is membership in closed_road_ids. Read road_stress by edge ID. Sort cascade_events by step for playback. Each has asset_id, cause_ids (including flood, storm or asset IDs) and reason. Steps are evaluation order, with no elapsed time implied. A failed supply can disable a pump and close a road. Use facility_states for destinations.

summary has accessibility_percent, arrays timely_zones, delayed_zones and disconnected_zones, nullable median_reachable_min and integer direct_failures and cascading_failures. In zone_accessibility match zone_id, read facility_id, travel_min and ordered path_edge_ids. Status is timely, delayed or disconnected. For disconnected routes show unavailable with null time, null destination and empty path.

For normal conditions use baseline.response.json. For the same hazard before and after investment use no_action.simulation and exact.simulation in optimize.response.json. Match routes by zone_id and draw edges in path order. greedy_comparison.simulation gives the alternative. baseline_accessibility means stressed access before investment. optimized_accessibility is the exact result. improvement_pp uses percentage points. Show selected_interventions, total_cost_inr, remaining_budget_inr and evaluated_portfolios. Round only for display.

Show warnings and dataset_version. The live model uses assumed speeds, hazard areas, utilities and costs. Facility availability and emergency suitability are unverified. No confidence intervals are supplied. Credit OpenStreetMap contributors on the live map and link https://www.openstreetmap.org/copyright. Directory facility provenance is in facility_source when present.

Coordinate any field or type changes with all three team members before rollout.
