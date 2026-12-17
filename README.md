# ResiliTwin — Climate-Resilient Urban Infrastructure Digital Twin

**CODE4CLIMATE · Team 4 · Namma Pasanga**

Climate-Resilient Infrastructure and Urban Planning

Sankara Narayanan S. · Magesh S. · Madugundu Nanda Kishore

[One-page summary](submission/ResiliTwin_Submission_Summary.pdf) · [Technical report](submission/ResiliTwin_Project_Report.pdf) · [10-minute run sheet](submission/PRESENTATION_SCRIPT.md) · [Judge Q&A](submission/JUDGE_QA.md)

**Which infrastructure upgrades keep more neighbourhoods within 15 minutes of emergency care during a flood and power outage?**

[Open the live demo](https://resilitwin.onrender.com/) · [Judge’s guide](docs/JUDGES.md) · [API explorer](https://resilitwin.onrender.com/docs) · [v1.0.0 release](https://github.com/sankaranarayanansithuraj/ResiliTwin/releases/tag/v1.0.0)

ResiliTwin is a planning prototype for Bellandur, Bengaluru. It connects power supplies, drainage pumps and directed roads in a digital twin. A planner can change flood and storm severity, trace why a hospital route disappeared and compare investment plans under the same budget.

In the compound scenario, **₹25 lakh restores timely access to 3 additional origins**. Backup power and stronger protection for the same pump work together. At ₹35 lakh, the exact search reaches all 15 sampled origins while greedy reaches 12.

> The geography comes from mapped roads. Flood stress, utility dependencies and costs are simulated. Percentages describe 15 equally weighted origins. They cannot establish population coverage, predict an actual flood or guide emergency dispatch.

![Bellandur workspace showing the compound scenario and ₹25 lakh portfolio](evidence/frontend-final-release/browser/screenshots/02-bellandur-compound-25L.png)

## Problem and approach

A hospital can remain open while a flooded approach road cuts off the people it serves. Counting damaged assets alone misses that loss of access. ResiliTwin lets planners ask which investment reconnects origins within a time target, trace the associated power and drainage failures, and replay the recommendation against the same storm.

**What distinguishes the prototype** is the comparison of entire upgrade combinations against one-at-a-time decisions on the same network. A backup can keep a pump running yet still leave a road closed. The interface connects each recommendation to a route, a failure chain and a cost that a reviewer can check.

## What a flood map leaves open

Each row starts with a tool used on its own. The gap is the decision that remains when a planner has only that output. Integrated platforms may already cover some of these tasks.

| Tool used alone | Decision left open | How ResiliTwin helps |
|---|---|---|
| Flood maps | Which routes to emergency care disappear when exposed roads close? | Simulate closures and recalculate travel times to two emergency destinations from 15 origins. |
| Route planners | Why did a road close after a power failure? | Trace the failure from a supply to a pump and then to the roads that lost drainage protection. |
| Asset dashboards | How many neighbourhoods regain access when a critical asset recovers? | Compare routes before and after investment. Count origins that regain access within 15 minutes. |
| Upgrade rankings | Which improvements work only when purchased together? | Evaluate affordable combinations. Backup power and stronger protection together restore three origins at ₹25 lakh. |
| Single budget estimates | What does an extra ₹10 lakh buy beyond the ₹25 lakh plan? | Compare the same storm and flood at both budgets. Timely access rises from 13 to 15 origins at ₹35 lakh. |
| Fixed scenarios | Would the recommendation change under different conditions? | Check nine combinations of pump protection and travel-time threshold at ₹25 lakh. Inspect where access changes. |

## How to use the demo

1. Open **[ResiliTwin](https://resilitwin.onrender.com/) → Open Workspace → Bellandur Live**. Allow time for the free service to wake up. Select **Normal** and **Run Simulation**. All 15 origins should be timely at 15 minutes.
2. Choose **Compound**. Keep both severities at 1.00 and the threshold at 15 minutes. Run again. Expect 10 timely, 0 delayed and 5 disconnected. Select an origin to inspect its route.
3. Open **Cascade Explorer**, select a failed supply and choose **Focused chain**. Follow the loss of pump protection downstream. Playback shows calculation order, not elapsed disaster time.
4. Enter **2500000** under Capital Budget. Choose **Optimize Portfolio**, then **Before** and **After**. Look for three newly timely origins. Open **Compare portfolios** to check the alternatives.
5. Use **Compare budgets**, then try **3500000** and optimize again. Open **Sensitivity Analysis** to test how assumptions affect the recommendation. Download the JSON or PDF for review.

If the hosted demo is waking up, start with the [recorded browser walkthrough in screenshots](evidence/frontend-final-release/browser/screenshots/) or the [sample decision report](evidence/frontend-final-release/browser/downloads/Bellandur-report.pdf).

## Bellandur benchmark

Full flood and storm severity, 15-minute threshold, six candidate upgrades. One lakh is ₹100,000. Each row is a fresh decision at that budget.

| Budget | Timely origins | Timely access | Greedy | Exact selection |
|---:|---:|---:|---:|---|
| ₹0 | 10/15 | 66.67% | 66.67% | No investment |
| ₹10 lakh | 12/15 | 80% | 80% | `pump-0-backup` |
| ₹25 lakh | 13/15 | 86.67% | 80% | `pump-1-backup`, `pump-1-protection` |
| ₹35 lakh | 15/15 | 100% | 80% | `pump-0-backup`, `pump-1-backup`, `pump-1-protection` |

**Why optimize for access?** At ₹25 lakh, greedy leaves 164 directed edges closed. The exact plan leaves 174 closed but gets one more origin to emergency care in time. Which roads reconnect matters more for this objective than the number reopened. [Inspect both simulations](evidence/frontend-final-release/benchmarks/bellandur-2500000/optimize-response.json) · [Check all eight budgets](evidence/release-v1/budgets.json)

![No action, greedy and exact plans at ₹35 lakh](evidence/release-v1/09-portfolio-comparison-35L.png)

## How the system works

```mermaid
flowchart TD
    A[React + TypeScript workspace] -->|Scenario and budget| B[FastAPI]
    C[Mapped roads and reviewed destinations] --> D[Bellandur model]
    E[Illustrative hazards and utilities] --> D
    D --> B
    B --> F[Apply upgrades and evaluate power dependencies]
    F --> G[Compute road stress and remove closed edges]
    G --> H[Route origins to operating hospitals]
    H --> I[Score timely access]
    I -->|Next feasible portfolio| F
    I --> J[Compare plans]
    J --> K[MapLibre routes and cascade playback]
    J --> L[JSON and PDF reports]
```

- **Dependencies.** NetworkX evaluates the directed acyclic supply graph upstream first. The engine distinguishes direct failures from failures caused by upstream losses.
- **Routing.** Multi-source Dijkstra runs from operating hospitals over reversed open roads. This computes the fastest legal trip **to** a hospital for every origin. Ordered road IDs connect routes to map geometry.
- **Optimization.** Exact search evaluates affordable, compatible subsets. It maximizes timely access, then minimizes cost and breaks remaining ties by ID. Greedy chooses positive immediate gain per rupee. The [worked example](docs/JUDGES.md) explains why it can miss a useful pair.
- **Delivery.** FastAPI serves the compiled Vite frontend, local map assets and same-origin API. Zustand manages workspace state. ReportLab generates PDFs. The hosted service uses one Docker container without a database.

## Project workflow

```mermaid
flowchart LR
    A[Prepare roads and review hospitals] --> B[Choose hazards and time target]
    B --> C[Simulate without investment]
    C --> D[Trace lost routes]
    D --> E[Set budget and compare plans]
    E --> F[Replay upgrades and export reports]
    F -->|Change assumptions| B
```

### From geography to model inputs

1. [OSMnx preparation](scripts/prepare_data.py) extracts a drive network and preserves direction and parallel edge keys. Each edge has a stable ID. Travel time in minutes equals length in metres × 0.003 at an assumed 20 km/h.
2. Sample 15 evenly spaced entries from sorted residential node IDs. Each gets weight one. The sample does not estimate population.
3. Measure distances in projected coordinates (EPSG:32643), flag questionable snaps and duplicates, and [review service eligibility](docs/decision.md). The loader overlays two reviewed points on the archived three-site source. Representative points are 65.31 m and 51.76 m from their road nodes.
4. Validate unique IDs, road-node references and directed reachability. Join the hypothetical utility and stress overlay in memory. The packaged [inputs](data/processed/README.md) require no fresh download for the demo.

| Classification | Contents and provenance |
|---|---|
| Mapped | OpenStreetMap roads, local context layers, 26 healthcare references and sampled residential nodes |
| Reviewed | Sakra World Hospital and Manipal Hospitals Sarjapur Road, selected using [published services](docs/decision.md). Operating status, ambulance entrances and capacity remain unverified. |
| Simulated | Two supplies, three pumps, their dependencies, three 400 m stress areas, costs, thresholds and six candidate upgrades |
| Research only | Copernicus GLO-30 surface elevation and mapped hydrology. [Historical reports](data/raw/flood_history/observations/events.csv) and a [Karnataka Legislative Council reference](docs/bellandur-site.md) provide context. |

### Simulation and decision rules

Grid 0 supplies pumps 0 and 2. Grid 1 supplies pump 1. Storm thresholds are 0.70 and 0.85 respectively. Lexicographic topological sorting processes upstream states first and rejects dependency cycles. ANY needs one available input. ALL needs every input.

A road takes the exposure of the nearest pump centre within 400 m of a stored line vertex (0.8, 1.0 or 0.9). Otherwise its exposure is 0.1. Effective protection is zero offline, 0.30 when running or 0.50 after a protection upgrade on a running pump.

- **Stress** = clamp(flood severity × exposure × (1 − effective protection), 0, 1). A road closes at stress ≥ 0.60. A closure that a functioning pump would have prevented is cascading.
- **Timely access** = 100 × sum of weights reaching a destination within the threshold / sum of all origin weights. Longer routes are delayed. Unreachable times are null and excluded from the reachable median.
- **Budget** constrains total selected cost. Pump backup costs ₹10 lakh and stronger protection costs ₹15 lakh per pump. Six binary choices give at most 64 subsets. Greedy can stop with funds left if every next action has zero immediate benefit.

[Sensitivity analysis](evidence/release-v1/nine-configurations.json) crosses 5, 10 and 15 minutes with upgraded protection of 0.4, 0.5 and 0.6 at ₹25 lakh and full hazards. At 15 minutes, best access moves from 80% to 86.67% and stays there. The panel uses fixed experiments independent of the active sliders.

[Historical screening](docs/multifactor-screen.md) found 110 low-lying directed edges within 100 m of tagged lakes. These are review candidates. Independent flooded and dry road labels for training and holdout events are still missing. [Calibration](docs/flood-validation-v2.md) remains isolated from operational routing.

## Choose the right model

| Workspace mode | Purpose | Expected compound result at ₹25 lakh |
|---|---|---|
| Bellandur Live | API simulation on 3,421 directed edges, 15 origins and two emergency destinations | 66.67% → 86.67% |
| Synthetic API | Small regression example with four roads, three origins and one hospital | 33.33% → 100% with `backup` and `pump_upgrade` |
| Offline Fixtures | Inspect bundled example responses without a running simulation API | Use an API mode for new calculations |

“Live” means the backend computes the scenario on request. The app has no live rainfall, traffic or hospital feed. The 26 healthcare reference features are display-only. [Destination review](docs/decision.md) · [Data sources and assumptions](docs/JUDGES.md#data-and-scope)

## Run locally

Use Python 3.12, Node.js 24 and npm 11. The repository includes the data needed for the demo. Run from the repository root. Initial installation requires internet access.

```sh
git clone https://github.com/sankaranarayanansithuraj/ResiliTwin.git
cd ResiliTwin
```

**Windows PowerShell**

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
```

**macOS or Linux**

```sh
python3.12 -m venv .venv
source .venv/bin/activate
```

**Then on either platform**

```sh
python -m pip install -r requirements.txt -r requirements-data.txt
npm --prefix frontend ci
npm --prefix frontend run build
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Open [the local app](http://127.0.0.1:8000/) or [interactive API docs](http://127.0.0.1:8000/docs). Build before starting Uvicorn so the server mounts the dashboard. Once installed and built, the local app can run offline with the backend running. Data-processing packages are included above for research and testing.

## Reproduce the evaluation

With the virtual environment active, run these checks from the repository root.

```sh
python -m pip check
python -m pytest -q -rs
npm --prefix frontend run lint
npm --prefix frontend run build
```

The [v1.0.0 acceptance record](docs/FINAL_RELEASE_CANDIDATE.md) documents 233 passing backend tests, 13 browser cases, 42 dataset-change checks and 24 portfolio replays. These are recorded release results. They measure software behaviour, not flood prediction accuracy.

| Review question | Where to check |
|---|---|
| Can I replay the winning plan? | [API walkthrough and evaluation guide](docs/JUDGES.md#replay-the-decision) |
| How are failures and routes computed? | [Simulation engine](backend/engine/) · [Bellandur model](backend/bellandur.py) |
| How does the UI handle failure and recovery? | [Frontend audit](docs/FRONTEND_FINAL_AUDIT.md) · [Browser evidence](evidence/frontend-final-release/browser/) |
| Which assumptions change the decision? | [Nine sensitivity cases](evidence/release-v1/nine-configurations.json) |
| What historical evidence exists? | [Flood validation](docs/flood-validation-v2.md) · [Terrain screening](docs/multifactor-screen.md) |
| How do I operate or roll back the service? | [Deployment guide](https://github.com/sankaranarayanansithuraj/ResiliTwin/blob/a4fd04f2b9f8fbada1351ecf6c5eb4dd6c08df26/docs/DEPLOYMENT.md) · [Cache policy](docs/backend-cache-stabilization.md) |

## Repository and API

| Location | Responsibility |
|---|---|
| [backend](backend/) | FastAPI, Pydantic request models, NetworkX engine, cache, ReportLab exports |
| [frontend/src](frontend/src/) | React, TypeScript, Zustand, MapLibre GL JS and Tailwind CSS. Vite builds the dashboard. |
| [contracts](contracts/) and [tests](tests/) | Request examples, synthetic data and regression checks |
| [scripts](scripts/) and [data](data/processed/) | Geographical processing, audit, research and packaged inputs |
| [docs](docs/), [evidence](evidence/release-v1/) and [submission](submission/) | Methods, acceptance results and judging materials |



Use [OpenAPI](https://resilitwin.onrender.com/docs) for current field types. Requests use JSON and budgets use whole rupees.

| Method and path | Purpose |
|---|---|
| GET `/api/health` | Engine status and generic fixture metadata. Verify Bellandur separately. |
| GET `/api/network`, `/api/scenarios`, `/api/interventions` | Inspect synthetic inputs. |
| POST `/api/validate`, `/api/simulate`, `/api/optimize` | Synthetic contract. See [simulation](contracts/simulate.request.json) and [optimization](contracts/optimize.request.json). Generic optimization requires `candidate_ids`. |
| GET `/api/map/bellandur/raw-v1`, `/api/map/bellandur` | Compare the archived source with the reviewed map and modeled overlay. |
| GET `/api/bellandur/network`, `/api/bellandur/healthcare-reference` | Inspect the simulation network and the separate display layer. |
| POST `/api/bellandur/simulate`, `/api/bellandur/optimize` | Supply scenario fields plus `selected_ids` for replay or `budget_inr` for optimization. Omit generic candidate fields. |
| POST `/api/bellandur/budgets` | Pass the same scenario with `budgets_inr` as an array. |
| POST `/api/bellandur/report`, `/api/bellandur/report.pdf` | Use the optimization request to obtain JSON or PDF. |

Synthetic responses use `synthetic-v1` and `fixture-v1`. Their zone summary fields are counts. Bellandur uses `bellandur-ed-v1-stress-v1` and `stress-v1` with arrays of zone IDs. Never mix routes between datasets.


### Operations and safeguards

[Render deployment](https://github.com/sankaranarayanansithuraj/ResiliTwin/tree/deployment/render-v1) uses a non-root Docker runtime with one Uvicorn worker serving the UI and API. The free Singapore service can take time to wake. Check [health](https://resilitwin.onrender.com/api/health) and load Bellandur before judging.

Strict request models reject unknown fields and non-finite scenario values. Routing rejects negative and non-finite times. A changed routing input can trigger HTTP 503 to prevent stale results. Stop all workers before replacing the approved input pair. Metadata checks cannot detect every substitution. Keep confidential information out of this public demo.

### Impact and next steps

A planning team could use disconnected origins to prioritise drainage inspections or test backup-power investments. The prototype measures access under assumptions. It does not measure avoided flood damage, emissions, lives saved or equity across a city. Verify infrastructure, entrances, travel speeds and costs with local agencies, then evaluate population-weighted coverage and independent events. For larger catalogues, compare bounded search or mathematical programming against the current exact benchmark.

### Resource credits

[Geographical preparation](scripts/) uses OSMnx, GeoPandas, Shapely, NumPy, Pandas and Rasterio. [Elevation processing](scripts/road_elevation.py) identifies Copernicus GLO-30 tile N12 E077. [Hospital review](docs/decision.md) links the two operators. [India Today and The News Minute](data/raw/flood_history/observations/events.csv) supply corridor-level reporting. See the [frontend manifest](frontend/package.json) for libraries including Lucide and the declared Recharts dependency, and the [Python](requirements.txt) and [data](requirements-data.txt) requirements for software versions.

Mapped data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). See [processed data credits](data/processed/README.md) and [offline map sources](docs/offline-map.md).
