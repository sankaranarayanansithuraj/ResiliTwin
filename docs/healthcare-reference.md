# Bellandur healthcare reference layer

GET /api/bellandur/healthcare-reference returns a GeoJSON FeatureCollection as UTF-8 JSON.
Use it as an optional layer in the GIS workspace. Render 17 Points and 9 Polygon
footprints separately using longitude, latitude coordinates. These are 26 records,
including overlapping campuses and specialist sites. Keep the layer off by default.
If it returns HTTP 503, omit the overlay and continue using the live network.

The bundled data/processed/healthcare-reference.geojson preserves the facilities
collection from bellandur_original.json (source snapshot 577ae755eee0b70d).
The layer has its own dataset_version, source_dataset_version, prepared_utc,
source, license, warnings, review and routing_enabled=false. The review tuple
for node-4448133411 records an excluded candidate, not a 27th feature.
See [review decisions](facility-review.csv) and [selection policy](decision.md).
Display © OpenStreetMap contributors with https://www.openstreetmap.org/copyright
for the ODbL data.

Use GET /api/map/bellandur and GET /api/bellandur/network for the two modeled
destinations. Never append the reference collection to the routing graph.
The Manipal footprint and routing point share way-611385979. Namespace display
selections by layer and feature ID. The Sakra aliases identify the same campus.
Neither endpoint establishes real-time availability or entrance access.

Run python -m pytest tests/test_healthcare_reference.py -q from the repository root.
