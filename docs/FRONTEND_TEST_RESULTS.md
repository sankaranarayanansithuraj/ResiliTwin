# ResiliTwin — Final Frontend & Combined Verification Test Results

**Verified Implementation Commit:** `a91cee726c58fce6fa13d9c05c49e827bfd92f41` (`origin/feat/gis-final`)  
**Combined Verification Commit:** `4c9d06bb2ccb6baddabdf1810634448d7d2d657b`  
**Combined Tree Hash:** `4c59e36c5678a26917b8667fce7b201b1373eb59`  
**Test Environment:** Isolated FastAPI production server (`uvicorn backend.main:app --host 127.0.0.1 --port 8010`) + headless Chromium with external network requests aborted (`route.abort('internetdisconnected')`).

---

## 1. Build & Regression Suites

| Check | Exact Command | Result | Evidence |
|---|---|---|---|
| Frontend Clean Install | `npm.cmd ci` | Exit `0` (`290` packages, `0` vulnerabilities) | `evidence/frontend-final-release/build/dependency-install.txt` |
| TypeScript | `npx.cmd tsc -b` | Exit `0` (`0` errors) | `evidence/frontend-final-release/build/typescript.txt` |
| ESLint | `npm.cmd run lint` | Exit `0` (`0` errors, `0` warnings) | `evidence/frontend-final-release/build/eslint.txt` |
| Production Bundle | `npm.cmd run build` | Exit `0` (`2731` modules transformed in `3.16s`) | `evidence/frontend-final-release/build/production-build.txt` |
| Frontend Unit Suite | `package.json` inspection | None configured (`dev`, `build`, `lint`, `preview` only) | `evidence/frontend-final-release/regression/frontend-results.txt` |
| Combined Backend `pytest` | `.venv\Scripts\python.exe -m pytest -v` (Python `3.12.10`) | `233 collected`, **233 passed, 0 failed, 0 skipped**, `1` Starlette deprecation warning (`111.37s`) | `evidence/frontend-final-release/regression/backend-results.txt` |

---

## 2. All 13 Original Browser Acceptance Cases (`13/13 PASS`)

| # | Original Case ID | Expected Result | Actual Result | Verdict | Evidence Screenshot |
|---|---|---|---|---|---|
| 1 | `bellandur_normal` | `100.0%`, 2 emergency hospitals | `100.0%` (`15/0/0`, `4.34 min`), `2` facilities | `PASS` | `01-bellandur-normal-1366x768.png` |
| 2 | `healthcare_reference_26` | `26` reference records overlayed cleanly | `26` features rendered & badge shown | `PASS` | `02-bellandur-compound-25L.png` |
| 3 | `bellandur_compound_25L` | `66.67% -> 86.67%` (`+20.0 pp`), `pump-1-backup`, `pump-1-protection` | `66.67% -> 86.67%`, `+20.0 pp`, `₹25,00,000` | `PASS` | `02-bellandur-compound-25L.png` |
| 4 | `advanced_cascade_explorer` | Bottom explorer, full/focused chain, Play/Pause/Reset/speed, Inspector sync | All interactive controls, chain sync (`11` link controls) verified | `PASS` | `05-cascade-explorer-full.png`, `06-cascade-focused-chain.png` |
| 5 | `three_way_portfolio_comparison` | `No action` vs `Greedy` vs `Exact` comparison in Bellandur 25L/35L & Synthetic | `66.67% / 80.00% / 86.67%` (25L), `100.00%` (35L), `33.33% / 33.33% / 100.00%` (Synthetic) | `PASS` | `03-portfolio-comparison-25L.png`, `09-portfolio-comparison-35L.png`, `14-synthetic-portfolio-comparison.png` |
| 6 | `report_json_and_pdf` | JSON report & downloaded PDF match live API metrics | `Bellandur-report.json` & `Bellandur-report.pdf` (`2,656` bytes) verified | `PASS` | `evidence/frontend-final-release/browser/downloads/` |
| 7 | `budget_comparison` | `/api/bellandur/budgets` HTTP `200` & modal curve shown | Dialog `"Timely access by budget"` verified | `PASS` | `04-budget-comparison.png` |
| 8 | `bellandur_compound_35L` | `100.0%`, `pump-0-backup`, `pump-1-backup`, `pump-1-protection` + replay | `100.0%` (`+33.33 pp`), `15/0/0`, `32` portfolios, replay `100.0%` | `PASS` | `08-bellandur-compound-35L.png` |
| 9 | `http_503_and_no_stale_plan` | HTTP 503 actionable guidance across endpoints, no invalid download, no stale plan, retry recovery | All 5 endpoints + retry recovery verified | `PASS` | `10-http-503-error-guidance.png` |
| 10 | `sensitivity_9_configs` | All 9 `sensitivity.json` grid values accurate | All 9 configurations matched (`5/10/15 min` x `0.4/0.5/0.6`) | `PASS` | `11-sensitivity-dialog-9-cases.png` |
| 11 | `synthetic_compound` | `33.33% -> 100%`, `backup` + `pump_upgrade`, replay + `AJ -> JH` route | `33.33% -> 100.0%`, `AJ -> JH` route (`9.0 min`) verified | `PASS` | `13-synthetic-compound-before.png`, `15-synthetic-compound-applied.png` |
| 12 | `backend_stop_restart_recovery` | Clean alert when port 8010 backend stops + recovery after restart | Alert shown (`Failed to fetch`), recovered `66.7%` sim & `86.7%` opt on restart | `PASS` | `16-real-backend-stopped-error.png`, `17-real-backend-restarted-recovered.png` |
| 13 | `responsive_overflow_px` | `0` px horizontal overflow at desktop & mobile sizes offline | `1366x768`: `0`, `1920x1080`: `0`, `390x844`: `0`, `external_requests_blocked`: `[]` | `PASS` | `18-bellandur-1920x1080.png`, `19-bellandur-390x844.png` |

---

## 3. Release Corrections & Benchmarks

- **Correction A (Stale Optimization):** `PASS` (`old_plan_invalidated_on_budget_edit: true`, `pending_25L_blocked_after_midflight_edit_to_35L: true`, `fresh_35L_optimized_accessibility: 100.0`). See `evidence/frontend-final-release/release-corrections/stale-recommendations.json`.
- **Correction B (Async Pending & Race Recovery):** `PASS` (`superseded_aborted_slow_did_not_overwrite_newer: true`, `controls_recovered_unlocked: true`). See `evidence/frontend-final-release/release-corrections/asynchronous-recovery.json`.
- **Correction C (HTTP 503 & Real Restart):** `PASS` across `simulate`, `optimize`, `budgets`, `report` JSON, and `report.pdf` (no invalid downloads, actionable restart guidance on generic HTML/plain 503s), plus real server stop/restart recovery. See `evidence/frontend-final-release/release-corrections/http-503-recovery.json`.
- **Benchmarks (`evidence/frontend-final-release/benchmarks/`):**
  - **Synthetic Compound (`synthetic-v1`, `fixture-v1`, ₹25L, F1.0/S1.0/15m):** `33.33%` → `100.0%` (`+66.67 pp`, `backup`, `pump_upgrade`, ₹25,00,000 spent, ₹0 remaining, `4` portfolios, replay `100.0%`, `3` timely).
  - **Bellandur Compound ₹25L (`bellandur-ed-v1-stress-v1`, `stress-v1`, F1.0/S1.0/15m):** `66.67%` → `86.67%` (`+20.0 pp`, `pump-1-backup`, `pump-1-protection`, ₹25,00,000 spent, ₹0 remaining, `19` portfolios, replay `86.67%`, `13` timely).
  - **Bellandur Compound ₹35L (`bellandur-ed-v1-stress-v1`, `stress-v1`, F1.0/S1.0/15m):** `66.67%` → `100.0%` (`+33.33 pp`, `pump-0-backup`, `pump-1-backup`, `pump-1-protection`, ₹35,00,000 spent, ₹0 remaining, `32` portfolios, `15` timely / `0` delayed / `0` disconnected, replay `100.0%`). *(Note: Verified as `100.0%` under budget `3500000`; does not establish `3500000` as a proved continuous lower bound without separate budget-sweep granularity.)*

---

## 4. Nine-Configuration Sensitivity Matrix (`9/9 PASS`)

All nine cells matched `data/processed/sensitivity.json` (`bellandur-ed-v1-stress-v1`, ₹25,00,000, Flood 1.0, Storm 1.0); see `evidence/frontend-final-release/sensitivity/nine-configurations.json`.
