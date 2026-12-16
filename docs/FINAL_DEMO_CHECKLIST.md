# ResiliTwin — Final Demo Checklist

Pre-flight check before launching `.\Start-ResiliTwin.ps1` on the combined integration build (`http://127.0.0.1:8000`, external internet off):

- [ ] Verify `.venv\Scripts\python.exe`, `data\processed\bellandur.json`, and `frontend\dist\index.html` exist.
- [ ] Run `.\Start-ResiliTwin.ps1` and open `http://127.0.0.1:8000` in Chromium.
- [ ] Confirm **Landing Page** renders and **Launch Twin** enters **Bellandur Live** baseline (`100.0%`, `15 / 0 / 0`, `2` emergency hospitals, offline basemap).
- [ ] Open **Layers** → toggle **Healthcare reference** → confirm `Healthcare reference (26)`.
- [ ] Select **Compound** (`Flood 1.00`, `Storm 1.00`, `15 min`) and run simulation → confirm `66.7%` (`66.67%`).
- [ ] Optimize at **₹25L** (`2500000`) → confirm `66.7% → 86.7%` (`+20.0 pp`, `pump-1-backup`, `pump-1-protection`).
- [ ] Click **Before**, expand **Cascade Explorer**, test **Play** / **Pause** / **2x**, click event `#1 grid-0` to inspect **FAILURE CASCADE CHAIN** and **Focused chain**.
- [ ] Click **Compare portfolios** (`66.67%` vs `80.00%` vs `86.67%`), **Compare budgets**, **Download PDF**, and **Download JSON**.
- [ ] Update budget to `3500000` → confirm prior 25L card invalidates immediately → click **Optimize Portfolio** → confirm `100.0%` (`15 / 0 / 0`).
- [ ] Open **Sensitivity Analysis** → inspect heatmap cells across `5 / 10 / 15 min` and `0.40 / 0.50 / 0.60`.
- [ ] Switch to **Offline Fixtures** (`Static`) then **Synthetic API** → **Compound** (`₹25L`) → `33.33%` → **Optimize Portfolio** → **Apply Recommendation** → `100%` & Zone A route `AJ → JH`.
