# Bellandur data and backend handoff

From the repository root install both requirements files with python -m pip install -r requirements.txt -r requirements-data.txt. Run python scripts/prepare_data.py while online. OSMnx caches requests under data/raw. Keep the processed JSON for local offline use. Record the actual retrieval date separately when using cached data. Run python -m pytest -q and python -m uvicorn backend.main:app. GET /api/map/bellandur loads the preview on demand. Restart after building frontend/dist to serve it at /.

The query selects drive roads and hospital features within a roughly 1 km buffer of 77.660–77.688 E and 12.917–12.944 N. The preview uses OSM topology and lengths, uniform assumed speed, WGS84 display geometry, UTM 43N snapping and equal weights for up to 15 sampled residential road nodes. Review disconnected origins, boundary effects, duplicate facilities and hospital entrances visually. The 250 m snap and 150 m same-name deduplication limits are screening assumptions. Hazard and utility data remain unknown. Credit © OpenStreetMap contributors on the map. ODbL terms at https://www.openstreetmap.org/copyright.

Integration proposal for Magesh
------------------------------
Register an adapter on app.state.engine with simulate(snapshot, network, options) and optimize(snapshot, network, options) returning contract dictionaries. Inputs are isolated per call. Agree model versions before enabling live runs. Test replay with contracts/*.request.json and compare against the paired responses. Nanda can use same-origin /api through a Vite proxy targeting http://127.0.0.1:8000. Display example=true results as synthetic. A 503 means the selected scenario requires the engine.
