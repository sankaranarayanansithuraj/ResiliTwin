# ResiliTwin release candidate v1

**Passed integrated acceptance. Pending independent review of the published tip.** This is a candidate for review only. No production deployment, main merge or release tag.

## Provenance

Tested merge 35f2f2ceba6b1fc6c4b8bb041ad76fa66a424100, tree 4c59e36c5678a26917b8667fce7b201b1373eb59. One conflict-free multi-parent merge in order: GIS baseline 5bde148, cache 8f6225e, research 82d359b, approved frontend a91cee7. The baseline already contained c4aba1f and 45325fd. All three contributions had disjoint changed paths. The 47 application, research, documentation and test paths are listed in [sources.json](../evidence/release-v1/sources.json). No conflict resolutions or application edits. The follow-up commit adds only this report and release evidence.

The later frontend commit 2ee5bd296345a8fc86e156328c5328516ac365b5 contains five documentation and 52 evidence paths only. Approval named a91cee7, so we retained the later material on its source branch and reused its browser harness without importing that commit. The tested tree matches the earlier frontend manifest. Backend, contracts, processed data and dependencies match 8f6225e. Frontend matches a91cee7. Routing file hashes match the earlier cache evidence.

## Integrated checks

Linux x86-64, Python 3.12.16, Node 24.24.0, npm 11.21.3, Chromium 158.0.8127.0. The Windows worktrees were unavailable. A separate worktree used the committed requirements and npm lockfile.

- pip check clean. Cache tests 9/9, full suite 233/233, zero failed or skipped. Both input replacements returned actionable HTTP 503 across seven modeled endpoints and three cache states (42/42). Independent process restart with the artificial 1,000× travel time replacement returned zero access and zero spend. Only disposable copies were mutated.
- npm ci, TypeScript, production build and ESLint passed. No frontend test script exists. Warnings: AnyIO/pytest and Starlette/httpx deprecations, npm environment proxy configuration and Vite chunks over 500 kB.
- 13/13 browser cases including responsive checks. Landing, normal Bellandur, two destinations, 26 references, compound scenarios, exports, budget and three-way comparisons, full and focused cascade, nine sensitivity settings, synthetic replay, mode isolation and restart passed. Zero horizontal overflow at 390×844, 1366×768 and 1920×1080. Zero unexpected console, page or HTTP errors. Intentional failure windows are excluded by the harness.
- P0: budget change invalidated stale plans, superseded and failed requests recovered, injected 503s displayed restart guidance and failed JSON/PDF exports did not download. After a real Uvicorn stop and restart, the same browser recovered simulation and optimization. The browser blocked non-local requests throughout and needed no external resources. This tests local operation with a running backend, not installation without internet.
- At full flood and storm with a 15-minute threshold, synthetic access rose from 33.33% to 100% with backup and pump_upgrade. Bellandur rose from 66.67% to 86.67% (+20 points) at INR 2,500,000 with pump-1-backup and pump-1-protection. INR 3,500,000 added pump-0-backup and reached 100%. Greedy reached 80% at both budgets.
- Eight limits from zero to INR 3,500,000 in INR 500,000 steps include all four documented comparison points. Each matched individual optimization, cost and selections. All three portfolios per budget matched simulation summaries, closures and JSON summaries. Extracted PDF text contained budget, selected IDs, costs and access values. No pixel-level PDF comparison.

See [release evidence](../evidence/release-v1/). The browser result lists every capture. Only three representative screenshots are committed. The upstream runner initially missed a fast map response. For Linux, set its paths, Python, Chromium executable and approved frontend SHA, and arm the map response listener before clicking Launch Twin. No product code or acceptance assertions changed.

## Operating boundaries

The README's four-road network describes the generic fixture API (synthetic-v1, fixture-v1). Bellandur uses the separate /api/bellandur routes and bellandur-ed-v1-stress-v1 with stress-v1. See [backend handover](backend-integration-v1.md), [engine](algorithms.md), [data](data.md), [destination review](decision.md) and [demo](demo.md). Treat the proposed API examples as historical. Use the running OpenAPI requests and response tests. Generic optimization requires candidate_ids. Bellandur optimization takes budget_inr with scenario inputs.

Keep both routing files immutable. Stop all workers, replace and validate the approved pair, restart and replay before serving. See [cache policy](backend-cache-stabilization.md). Metadata checks cannot detect every in-flight or metadata-preserving change.

The research branch adds offline scripts, reports, tests, a review map and context records. No operational model changes. A government vulnerability buffer, historical reports and terrain or hydrology screening provide leads only. The reviewed label file is empty. Predictive accuracy is unknown. The two destinations have unverified operating status and entrances. Equal origin weights, assumed speed, hazard areas, utilities and costs limit interpretation. Results are simulated.

## Reproduce and review

Check out the exact published tip in a clean clone. From the root with a Python 3.12 virtual environment activated:

```sh
python -m pip install -r requirements.txt -r requirements-data.txt
python -m pip check
python -m pytest tests/test_cache_correctness.py -v
python -m pytest -q
npm --prefix frontend ci
npm --prefix frontend run build
npm --prefix frontend run lint
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Open http://127.0.0.1:8000. Magesh should repeat cache lifecycle, replay, budget and integrity checks. Nanda should repeat the 13 cases and P0 checks on the production bundle using the runner from 2ee5bd2 at evidence/frontend-final-release/browser/run_release_verification.py in a separate session on port 8010. Write outputs outside tracked evidence. Both reviewers should record the same full tip SHA and any exceptions before approving.
