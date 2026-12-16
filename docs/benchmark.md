# Bellandur API benchmark

Run this command from the repository root with the project environment active.

    python -m scripts.benchmark_api --runs 20

Each run starts an isolated FastAPI TestClient process with no Uvicorn dependency.
One warm-up request per case is excluded. Requests are sequential. Timing covers
request creation, application processing, response serialization and transfer
in process. Client JSON decoding and cache checks happen outside the timer.
No browser, external network, concurrent load or startup time is measured.

The compound scenario sets both severities to 1 and uses a 15-minute threshold.
Optimization uses INR 2,500,000. The budget comparison uses INR 0, 1,000,000,
2,500,000 and 3,500,000. Fresh optimization clears only the optimizer cache
before timing each request. Cached optimization repeats the identical request.
Cache hits and misses are checked on every measured optimization.

Report the machine, Python version, branch commit, dataset version and sample
count with results. The median is the middle latency and p95 uses nearest rank.
Use more samples to assess tail latency. Compare runs on the same machine.
