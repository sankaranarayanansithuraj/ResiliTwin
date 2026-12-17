# ResiliTwin v1.0.0 on Render

Use deployment/render-v1, based on v1.0.0 (365badcf838fb3989c83690c2536f5018457e548). Use a clean Linux checkout with the original Git line endings. See the [release report](FINAL_RELEASE_CANDIDATE.md).

## Local Docker check

From the repository root with Docker BuildKit enabled, run these PowerShell commands.

```powershell
git diff --name-status v1.0.0 HEAD
docker build -t resilitwin:render-v1 .
docker run -d --name resilitwin-check --memory 512m --memory-swap 512m -p 127.0.0.1:18241:8000 resilitwin:render-v1
docker logs resilitwin-check
Invoke-RestMethod http://127.0.0.1:18241/api/health
Start-Process http://127.0.0.1:18241
docker stats --no-stream resilitwin-check
```

Repeat stats under load. Inspect logs and run `docker inspect --format '{{.State.OOMKilled}}' resilitwin-check` before cleanup with `docker rm -f resilitwin-check`. To test port substitution, repeat with `-e PORT=10000 -p 127.0.0.1:18241:10000` replacing the original port mapping.

Node 24 builds the UI with the committed npm lockfile, contracts and sensitivity JSON. Python 3.12 runs one Uvicorn worker under UID 10001. Only requirements.txt is installed. The data preparation stack in requirements-data.txt is unnecessary for these runtime imports. FastAPI mounts frontend/dist at startup. Browser calls use same-origin /api paths. Vite's loopback proxy applies only during development.

## Render

1. In the [dashboard](https://dashboard.render.com/) select New → Blueprint. Connect sankaranarayanansithuraj/ResiliTwin and select deployment/render-v1 as the Blueprint branch. Read render.yaml from the repository root. Disable automatic Blueprint sync if offered.
2. Review the preview before applying. Require exactly one Docker web service named resilitwin, Singapore, Free, branch deployment/render-v1, root repository directory, context ., Dockerfile ./Dockerfile, health check /api/health, automatic deploys off. Leave the Docker command unset. No database, disk, secrets or paid resources. Stop if any charge or upgrade is required.
3. Apply once. For subsequent releases manually deploy the reviewed commit. Check the deployed SHA and logs. Open the actual HTTPS address shown by Render and verify the checklist below. Render supplies PORT. The default is 8000 locally. The server binds to 0.0.0.0.
4. If Blueprint branch selection is unavailable, create a Web Service manually using the same settings and branch. Do not create a duplicate service.

[Free services](https://render.com/docs/free) sleep after 15 minutes without incoming traffic. Allow roughly a minute for cold starts. Storage is ephemeral and workspace usage limits apply. Use 512 MiB as an initial test budget. One worker can still run simultaneous requests. Test two overlapping budget comparisons while watching health, memory and latency. Stop on OOM, restarts or repeated timeouts. Never upgrade automatically.

## Data and rollback

Keep all processed inputs immutable. Build-time SHA-256 checks cover five files. Never regenerate or edit the running dataset. Stop all workers before replacing inputs. For a future approved data revision, validate the whole set offline and rebuild with reviewed hashes. Metadata checks alone cannot detect every replacement.

If acceptance fails, use the Render Events page to roll back to a previously verified successful deploy and repeat health and benchmark checks. If none exists, suspend the service. Keep automatic deploys off and investigate before retrying. Leave main and the release tag intact.

## Public acceptance

- [ ] Confirm the deployed commit, HTTPS root, health JSON, JS, CSS, basemap and network responses. Check that the browser makes no loopback requests.
- [ ] Check the synthetic compound scenario at 15 minutes for 33.33% access and 100% after backup and pump_upgrade.
- [ ] In Bellandur Live mode use flood and storm 1.0 and 15 minutes. Verify Bellandur access of 66.67%, then 80%, 86.67% and 100% at INR 1M, 2.5M and 3.5M respectively. Replay selected interventions.
- [ ] Check Cascade Explorer playback, portfolio comparisons, budget comparison and all nine sensitivity configurations. Open downloaded JSON and PDF reports and compare their totals.
- [ ] Check concurrent requests, cold start recovery, service logs and memory. Health alone does not establish dataset readiness.

This public demonstration models infrastructure stress and costs. Historical evidence has not established predictive accuracy. Emergency access is simulated. Avoid sensitive inputs. Public optimization requests can consume shared capacity.
