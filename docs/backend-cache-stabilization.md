# Bellandur cache stabilization

## Decision and history

The fix targets GIS checkpoint 5bde148dc9e3551d46c879e1a4b76a6aabbf7ada, including backend 45325fd. This is a stale-result correctness defect under unsupported runtime replacement. Backend feature development stays frozen pending independent review.

Previously a map timestamp or size change could reload the network while the three-entry optimizer retained results under the same normalized version. Emergency destination changes were absent from the loader key. A caller could receive an earlier portfolio for a different network.

In the supplied Windows reproduction, multiplying travel times by 1,000 in an isolated map retained 66.67% before and 86.67% after optimization on a cache hit. Fresh and restarted results were both 0% with no investment. The 86.67 percentage point discrepancy was reproduced independently here using the original city optimizer in a temporary backend copy. The artificial mutation tests cache behavior only. The Windows reproduction script was absent from the published base and was left untouched.

## Operation and implementation

Follow [the offline replacement procedure](offline.md). Stop all workers before replacing files, validate the pair, restart, optimize and replay. The reviewed source allowlist is 04fd2b9c5d3f0093 and 577ae755eee0b70d. The emergency map normalizes to bellandur-ed-v1 and the engine to bellandur-ed-v1-stress-v1. These are compatibility identifiers, not file fingerprints. Review new snapshots, node references, intervention mappings, allowlist and version changes together before deployment.

backend/bellandur.py exposes one shared emergency-sites path. backend/main.py serializes the first load and subsequent checks with a process-local lock. It compares resolved paths, device, inode, size, modification and change timestamps in nanoseconds before and after map access. The pin is set only on successful validation and survives both LRU clears. No per-request content hashing. The lock ends before simulation or optimization. The optimizer still holds at most three entries keyed by effective version, flood, storm, threshold, budget and loader. Candidate restrictions belong to the uncached fixture endpoint.

A detected mismatch or inaccessible input returns 503 with restart guidance on the modeled map, network, simulation, optimization, budgets and both report formats. A missing initial map retains 404 and rejected source versions retain 422. The raw archive endpoint and display-only healthcare reference are independent file views. Synthetic operations remain independent.

Metadata is a defensive check, not an integrity guarantee. Timestamp resolution, inode support and ctime semantics vary (Windows may report creation time). Metadata-preserving edits, transient changes between checks, in-flight writes after the check and workers first loading at different times can evade detection. Protection starts at the first successful modeled load. There is no hot reload or cross-worker coordination.

## Verification

Run python -m pytest tests/test_cache_correctness.py -v then python -m pytest -q. The original 199 tests passed in 16.57 s. All nine focused cases passed in 16.53 s and all 208 tests passed in 30.33 s with zero failures or skips. Starlette/httpx and AnyIO/pytest emitted deprecation warnings. Both routing input hashes matched before and after. The new tests cover hits, eviction, parameter isolation against fresh results, synthetic candidate sets, concurrent initialization, mutation during load, both replacements and deletions, cache clearing, reports and budget replay. Process A warms the original cache and exits. Only then does the test multiply travel times in the copy. Process B reads the same version and returns 0% before and after, no selections and INR 0. Both processes replay their plans.

Compound inputs use full flood and storm, 15 minutes and INR 2,500,000. Synthetic access remains 33.33% to 100% with backup and pump_upgrade. Bellandur remains 66.67% to 86.67% (+20 points) with pump-1-backup and pump-1-protection. JSON matched replay and a separate PDF text extraction checked the values and intervention names. No browser, UI, PDF visual layout or full offline demonstration acceptance rerun.

Run python -m scripts.benchmark_api --runs 5 for the existing sequential TestClient benchmark. Fresh and cached medians were 742.27 and 39.36 ms. A separate warm-map check used seven pairs, clearing the optimizer before each fresh call, verifying one miss then one hit and comparing both JSON responses to the warmed result. Fresh median 746.330 ms (702.378–771.842), cached 41.036 ms (39.921–63.079), 18.19× speedup and 94.50% lower median response time. The supplied historical Windows single run was 1004.61 and 60.93 ms. Different machines, interpreters and sample sizes preclude a performance trend claim. These Linux Python 3.12.16 in-process measurements exclude network transit and concurrent load.

See evidence/cache-stabilization/benchmark.json for samples and verification.json for regression results, pre-fix reproduction, restart and SHA-256 checks. No engine, frontend, dependency or dataset changes.

## Handover

Magesh should fetch fix/backend-cache-correctness and repeat the focused and full tests in a clean environment, including Windows replacement checks. Nanda should verify the normal live workflow and handling of 503 in a disposable environment. After independent acceptance and team approval, review the diff against the intended integration head and use a reviewed PR. Avoid re-merging earlier feature branches.
