# Bellandur demo

With Python 3.12 in .venv, run .\.venv\Scripts\python.exe -m pip install -r requirements.txt from the root. Once the GIS frontend is integrated, run npm ci and npm run build inside frontend with its lockfile. Bundle the map styles, fonts and other assets locally. Return to the root and run .\Start-ResiliTwin.ps1. Open http://127.0.0.1:8000 and test with Wi-Fi disabled. The launcher checks for a built dashboard before starting. For API-only operation run .\.venv\Scripts\python.exe -m uvicorn backend.main:app.

POST /api/bellandur/report.pdf takes the report JSON request and returns application/pdf. Use response.blob() to download. POST /api/bellandur/budgets accepts flood_severity, storm_severity, access_threshold_min and budgets_inr (1–32 whole nonnegative INR amounts). Use points in ascending unique budget order for charts. Each point contains budget_inr, total_cost_inr, accessibility_percent, selected_interventions and closed_road_count. Preserve warnings. Repeated report and optimization requests share an in-process cache of three recent inputs. Restart after replacing model or map files.

## Replacing Bellandur routing inputs

Keep data/processed/bellandur.json and data/processed/emergency-sites.json immutable while any worker is running. The first successful modeled load pins both file identities per process. Detected changes or loss of either input return HTTP 503 on modeled routes. Clearing caches is not a recovery procedure.

1. Drain requests and stop every backend worker before changing either file.
2. Install both reviewed inputs as one compatible set. Verify checksums, source snapshot approval, destination node references, directed reachability and version policy. Never relabel an unreviewed file to pass the allowlist.
3. Restart all workers. Check the modeled map and network, run a fresh optimization and replay selected interventions through simulation before restoring traffic. Compare against the reviewed release expectations.
4. If checks fail, stop all workers, restore the approved pair and repeat validation and restart.

See [backend cache stabilization](backend-cache-stabilization.md) for the version policy, limits and regression procedure.
