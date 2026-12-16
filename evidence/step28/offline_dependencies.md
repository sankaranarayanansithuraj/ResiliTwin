# Local backend dependencies

From the repository root on Windows, use the installed environment.

```powershell
.\.venv\Scripts\Activate.ps1
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

In another shell, run ` .\.venv\Scripts\python.exe -m pytest -q tests/test_offline_backend.py `. This starts its own temporary servers. Python 3.12.6, FastAPI 0.141.1, Uvicorn 0.57.0, NetworkX 3.7 and the installed Pydantic/httpx dependencies were available locally. Backend startup reads contracts/network.json and contracts/interventions.json. Validation, graph construction, simulation and optimization run locally. Map loading additionally reads the optional data/processed/bellandur.json. Missing map data has a documented 404 response. OSMnx and GIS dependencies support data preparation and map tests.

The child process installs a Python audit hook before backend imports, checks that external DNS and TCP probes raise PermissionError, and permits loopback. Both child processes exited cleanly. Each served OpenAPI, health, network, validation, compound before/after, optimization and local preview requests. The test writes and parses local evidence. restart_verification.json records each start and exit. This verifies the tested Python network paths. The computer's network settings were unchanged.

Installing packages on a fresh machine and acquiring fresh OSM data may require network access. Frontend tiles, external GIS services, package installation and data acquisition were outside this offline run.
