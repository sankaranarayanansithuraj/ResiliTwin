# ResiliTwin

**Which infrastructure upgrades keep more neighbourhoods within 15 minutes of emergency care during a flood and power outage?**

[Open the live demo](https://resilitwin.onrender.com/) · [Judge’s guide](docs/JUDGES.md) · [API explorer](https://resilitwin.onrender.com/docs) · [v1.0.0 release](https://github.com/sankaranarayanansithuraj/ResiliTwin/releases/tag/v1.0.0)

ResiliTwin is a planning prototype for Bellandur, Bengaluru. It connects power supplies, drainage pumps and directed roads in a digital twin. A planner can change flood and storm severity, trace why a hospital route disappeared and compare investment plans under the same budget.

In the compound scenario, **₹25 lakh restores timely access to 3 additional origins**. Backup power and stronger protection for the same pump work together. At ₹35 lakh, the exact search reaches all 15 sampled origins while greedy reaches 12.

> The geography comes from mapped roads. Flood stress, utility dependencies and costs are simulated. Percentages describe 15 equally weighted origins. They cannot establish population coverage, predict an actual flood or guide emergency dispatch.

![Bellandur workspace showing the compound scenario and ₹25 lakh portfolio](evidence/frontend-final-release/browser/screenshots/02-bellandur-compound-25L.png)

## Evaluate in three minutes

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

## Team

| Contributor | Responsibility |
|---|---|
| Sankara Narayanan S. | Geographical backend, historical flood research, cache stabilization and final integration |
| Magesh S. | Simulation and optimization engines, independent backend acceptance |
| Madugundu Nanda Kishore | Frontend, geospatial visualization and independent browser acceptance |

Mapped data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). See [processed data credits](data/processed/README.md) and [offline map sources](docs/offline-map.md).
