# Bellandur exploratory screening

Run from the repository root with Python 3.12 using python -m scripts.screen_multifactor. Use --output followed by a fresh directory to repeat. No new dependencies. Requires scripts/calibrate_flood.py and data/processed/{bellandur.json,flood/lake_screen.csv}. Optional validation/corridor_review.geojson under data/processed supplies event leads only. Without this file corridor counts are null.

Default output under data/processed/validation/multifactor_v1 includes edges.csv (one row per directed edge), summary.json and sensitivity.csv (nine radius and slope combinations). Opposite directions may count twice.

Low means strictly below the 150 m local reference. Lake rule requires low and lake distance at most 100 m. Expanded requires low and at least one mapped lake, drain/ditch or channel within 100 m. Gentle subset adds surface slope at most 3 degrees. Sensitivity uses 50, 100 and 200 m and 2, 3 and 5 degrees. All thresholds are exploratory. No weights or fitted parameters. Missing distances indicate no mapped match within the 1 km search and cannot satisfy proximity. Zero can mean rounding or planar intersection. Neither proves hydraulic connectivity. Drains may reduce flooding. Surface elevation includes structures and vegetation. Check single-cell flags separately.

Event leads are corridor-level context only. Match counts cannot establish prediction quality. Never use absence of a report as a dry observation. Calibration requires independent, reviewed wet and dry labels by event. No operational exposure, routing, costs or intervention settings change.
