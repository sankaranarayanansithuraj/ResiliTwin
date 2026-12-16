# ResiliTwin Frontend Demo & Verification Guide

This guide documents local frontend startup, backend proxy configuration, the three isolated dataset modes, the end-to-end demonstration workflow, verified simulation and sensitivity results, and acceptance evidence on branch `feat/gis-final`.

---

## 1. Frontend Setup & Startup

### Prerequisites
- Python 3.12 with `.venv` dependencies installed (`requirements.txt` and `requirements-data.txt`)
- Prepared Bellandur dataset (`data/processed/bellandur.json`)
- Node.js / npm with `frontend/node_modules` installed (`npm ci` inside `frontend/`)

### Start Backend and Frontend (Development)
1. **Start the FastAPI backend** (from repository root):
   ```powershell
   .\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8001
   ```
   *(Default production/launcher port in `Start-ResiliTwin.ps1` is `8000`.)*

2. **Start the Vite development server** (from `frontend/`):
   ```powershell
   npm run dev
   ```
   Open `http://127.0.0.1:5173` and click **Launch Twin** to enter the workspace.

### Production Bundle
To build the static bundle served directly by FastAPI (`frontend/dist/`):
```powershell
cd frontend
npm run build
```
Then run `.\Start-ResiliTwin.ps1` (serves on `http://127.0.0.1:8000`).

---

## 2. Backend URL Configuration

`frontend/vite.config.ts` reads `VITE_BACKEND_URL` (or `BACKEND_URL`) via Vite's `loadEnv`, defaulting to `http://127.0.0.1:8000` when unset:

- **Default**: `http://127.0.0.1:8000`
- **Local override**: Create an ignored `frontend/.env.local` file:
  ```env
  VITE_BACKEND_URL=http://127.0.0.1:8001
  ```
- `.env.*` (excluding `.env.example`) is ignored by root `.gitignore`.

---

## 3. Dataset Modes & State Isolation

The workspace header exposes three strictly isolated modes (`DataMode = 'fixture' | 'synthetic' | 'live'`):

| Header Button | Mode | Source & Endpoints | Capabilities |
| :--- | :--- | :--- | :--- |
| **Offline Fixtures** | `fixture` | Static bundled JSON (`contracts/bellandur-v1/*.json`), no API calls | Read-only static baseline preview (`100.0%` sample baseline). |
| **Synthetic API** | `synthetic` | `GET /api/network`, `GET /api/scenarios`, `GET /api/interventions`, `POST /api/simulate`, `POST /api/optimize` | Interactive 4-road, 3-zone (`A`, `B`, `C`), 1-pump, 1-supply, 1-hospital (`H`) simulation, intervention checkboxes, optimization (`candidate_ids` from catalog), recommendation replay, 3-way portfolio comparison, and cascade explorer playback. |
| **Bellandur Live** | `live` | `GET /api/map/bellandur`, `GET /api/bellandur/network`, `GET /api/bellandur/healthcare-reference`, `POST /api/bellandur/simulate`, `POST /api/bellandur/optimize`, `POST /api/bellandur/budgets`, `POST /api/bellandur/report.pdf` | Offline OSM Bellandur cartography, 15 residential origins, 2 emergency hospitals, 26 non-routing healthcare reference sites, 3-way portfolio comparison, budget curve dialog, PDF export, progressive cascade explorer & dependency chains, and precomputed Sensitivity Analysis dialog. |

Switching modes aborts in-flight requests and resets active selections, selected interventions, scenario inputs, simulation/optimization results, cascade playback, route overlays, inspector visibility, and map sources.

---

## 4. Demonstration Workflow

### Case A — Interactive Synthetic Disaster Simulation
1. Click **Synthetic API** in the header (`dataset_version: synthetic-v1`, `model_version: fixture-v1`).
   - Baseline (`0.00 / 0.00`, `15 min`) displays **100%** timely access (`3 / 0 / 0`, `0 / 0` failures).
2. Test **Flood** (`33.33%`, `JH` closed) and **Storm** (`100%`, `supply` and `pump` failed) presets, then select **Compound** (`Flood 1.00`, `Storm 1.00`, `15 min` threshold) and set Capital Budget to **₹25L** (`₹25,00,000`).
3. Click **Run Simulation** (with no interventions selected):
   - Metrics bar shows **33.33%** access (`1 / 0 / 2`), median reachable **7 min**, failures **2 / 1** (`supply` direct failure, `pump` cascading failure, road `JH` closed).
4. Click **Optimize Portfolio** (`POST /api/optimize` sends `candidate_ids` from `/api/interventions`):
   - Recommends **`backup`, `pump_upgrade`** at **₹25,00,000** (`0` remaining budget), improving timely access from **33.33% → 100%** (`+66.67 pp`, newly timely zones `A`, `B`).
5. Click **Apply Recommendation**:
   - Checks `backup` and `pump_upgrade` and replays `selected_ids: ["backup", "pump_upgrade"]` through `POST /api/simulate` under identical hazard and threshold settings.
   - Displays **100%** access (`3 / 0 / 0`), `JH` reopened, and **Before / After** toggles.
6. Open **Inspector** and select **Zone A** (or click on the map):
   - Highlights the purple restored route `AJ → JH` (`9.0 min`) to hospital `H` and provides failure cascade playback controls.

### Case B — Bellandur Live & Sensitivity Analysis
1. Switch to **Bellandur Live** (`dataset_version: bellandur-ed-v1-stress-v1`, `model_version: stress-v1`).
   - Baseline displays **100.0%** access (`15 / 0 / 0`, median `4.34 min`, `0 / 0` failures) with 2 emergency destinations and offline OSM basemap.
2. Open **Layers** and toggle **Healthcare reference** to overlay all **26** non-routing reference records.
3. Select **Compound** (`Flood 1.00`, `Storm 1.00`, `15 min`, **₹25L** or **₹35L**):
   - **Run Simulation** yields **66.7%** (`66.67%` exact API value).
   - **Optimize Portfolio** at **₹25L** yields **86.7%** (`86.67%`, `+20.0 pp`, `3 additional timely zones`, selecting `pump-1-backup` and `pump-1-protection` for `₹25,00,000`).
   - **Optimize Portfolio** at **₹35L** (`3500000`) yields **100.0%** (`100.00%`, `+33.33 pp`, `5 additional timely zones`, selecting `pump-0-backup`, `pump-1-backup`, and `pump-1-protection` for `₹35,00,000`).
   - Click **Compare portfolios** to inspect the 3-way **No action vs. Greedy vs. Exact** comparison dialog (accessibility, timely/delayed/disconnected origins, residual road closures, spent/unspent budget, and human-readable intervention labels).
   - Toggle **Before / After**, open **Compare budgets**, and click **Download PDF** (`Bellandur-report.pdf`).
   - Expand **Cascade Explorer** at the bottom of the map (or open **Inspector** — both share a single playback timer) to play, pause, replay, reset, change speed (`0.5x`–`4x`), inspect progressive MapLibre failure overlays, click failure events, inspect **Failure Cascade Chain** upstream/downstream links, and toggle **Focused chain** playback.
4. Click **Sensitivity Analysis** to open the modal dialog:
   - Displays all 9 precomputed experiments across thresholds (`5, 10, 15 min`) and pump protections (`0.40, 0.50, 0.60`), independent of active scenario sliders.

---

## 5. Verified Simulation Results

| Scenario / Mode | Flood / Storm / Threshold | Budget (INR) | Before Access | After Access | Improvement | Selected Interventions |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Synthetic Baseline | `0.00 / 0.00 / 15 min` | — | 100% | — | — | None |
| Synthetic Flood | `1.00 / 0.00 / 15 min` | — | 33.33% | — | — | None (`JH` closed) |
| Synthetic Storm | `0.00 / 1.00 / 15 min` | — | 100% | — | — | None (`supply`, `pump` failed) |
| Synthetic Compound | `1.00 / 1.00 / 15 min` | 2,500,000 | 33.33% | 100% | +66.67 pp | `backup`, `pump_upgrade` |
| Bellandur Normal | `0.00 / 0.00 / 15 min` | — | 100.0% | — | — | None (15/0/0 zones) |
| Bellandur Compound (₹25L) | `1.00 / 1.00 / 15 min` | 2,500,000 | 66.67% (`66.7%`) | 86.67% (`86.7%`) | +20.0 pp | `pump-1-backup`, `pump-1-protection` |
| Bellandur Compound (₹35L) | `1.00 / 1.00 / 15 min` | 3,500,000 | 66.67% (`66.7%`) | 100.00% (`100.0%`) | +33.33 pp | `pump-0-backup`, `pump-1-backup`, `pump-1-protection` |

---

## 6. Sensitivity Interpretation

- The sensitivity matrix evaluates a **precomputed offline sweep** (`data/processed/sensitivity.json`, `bellandur-ed-v1-stress-v1`, ₹25,00,000 budget, Flood `1.0`, Storm `1.0`) across `5 / 10 / 15 min` access thresholds and `0.40 / 0.50 / 0.60` pump protection levels.
- Results remain **fixed when workspace sliders move** and carry no probabilistic forecast.
- The original `15 min / 0.50 protection` plan (`Pump 1 backup power + Pump 1 protection upgrade`) stays selected in **4 of 9 cases** (`10/0.50`, `10/0.60`, `15/0.50`, `15/0.60`).
- Under tighter `5 min` thresholds or lower `0.40` protection, recommendations shift (`Pump 2` pair at `5 min` with `+20.00 pp` opportunity gap; `Pump 0 backup power` at `10/0.40` and `15/0.40` with `+13.33 pp` gap).

---

## 7. Browser Acceptance Results

Verified via Playwright Chromium (`reconcile_acceptance.py` and `audit_acceptance.py`) against both the Vite dev server (`127.0.0.1:5173` proxying to `127.0.0.1:8001`) and the FastAPI-served production bundle (`frontend/dist/` on an isolated `127.0.0.1:8009` test server), with all non-local network requests blocked (`offline` route guard):

- **Errors**: `0` console errors, `0` uncaught page errors, `0` unexpected HTTP `>= 400` responses, `0` external network requests attempted.
- **Responsive Viewports**: `0 px` horizontal overflow at `1366x768`, `1920x1080`, and `390x844`.
- **Functional & Resilience Checks**:
  - All 3 modes isolated and verified; `Sensitivity Analysis` restricted to `Bellandur Live`.
  - **Cascade Explorer & Focused Chains**: Full sequence and focused chain playback (`Play`, `Pause`, `Next`, `Reset`, `2x` speed), progressive MapLibre `cascade-roads`/`cascade-points`/`cascade-chain-links` overlays, and single shared playback state synchronized with `AssetInspector`.
  - **Portfolio Comparison**: 3-way (`No action` vs `Greedy` vs `Exact`) comparison verified in Bellandur Compound at **₹25L** (`66.67%` vs `80.00%` vs `86.67%`) and **₹35L** (`66.67%` vs `80.00%` vs `100.00%`), and in Synthetic Compound (`33.33%` vs `33.33%` vs `100.00%` without fabricated per-portfolio zone counts).
  - All 9 sensitivity experiments matched `data/processed/sensitivity.json` (`Tab`/`Enter`/`Escape` keyboard navigation + focus restoration verified).
  - `/api/bellandur/report` JSON and downloaded `Bellandur-report.pdf` (`2,656` bytes) verified for consistent metrics (`66.67%`, `86.67%`, `2,500,000`, `pump-1-backup`, `pump-1-protection`, `bellandur-ed-v1-stress-v1`).
  - **Production Bundle & Backend Restart Recovery**: Loaded production FastAPI-served `frontend/dist/` on `127.0.0.1:8009`, stopped the isolated backend server to trigger a clean `role="alert"` error, restarted the server, and verified simulation (`66.7%`) and optimization (`66.7% → 86.7%`) recovered cleanly.

---

## 8. Known Limitations

- **Illustrative utilities & hazards**: Power supply nodes, drainage pump placements, protection values, intervention costs, and hazard exposures are synthetic modeling inputs; emergency hospital availability and entrances are assumed rather than field-verified.
- **No dedicated frontend unit test suite**: `frontend/package.json` contains `dev`, `build` (`tsc -b && vite build`), `lint` (`eslint .`), and `preview` scripts without a Jest/Vitest suite; frontend runtime verification relies on TypeScript, ESLint, production bundling, and Playwright Chromium acceptance runs.
- **Sensitivity dataset version lock**: `SensitivityPanel` validates `networkData.dataset_version === "bellandur-ed-v1-stress-v1"` and displays a version-mismatch message if paired with any other dataset version.

---

## 9. Evidence Locations

- **Precomputed sensitivity dataset**: `data/processed/sensitivity.json`
- **Reconciliation verification scripts & evidence** (conversation scratch directory):
  - `C:\Users\NANDU\.gemini\antigravity\brain\7d808883-2708-471c-8cfe-3a4ece1d9ed1\scratch\reconcile_acceptance.py`
  - `C:\Users\NANDU\.gemini\antigravity\brain\7d808883-2708-471c-8cfe-3a4ece1d9ed1\scratch\reconcile_evidence\downloads\Bellandur-report.pdf`
  - `C:\Users\NANDU\.gemini\antigravity\brain\7d808883-2708-471c-8cfe-3a4ece1d9ed1\scratch\reconcile_evidence\screenshots\` (`01-portfolio-comparison-25L.png` through `08-production-restart-recovered.png`)
  - Earlier audit evidence: `scratch\audit_acceptance.py` and `scratch\audit_evidence\`
