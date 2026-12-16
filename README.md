# ResiliTwin

ResiliTwin models how flood stress and utility outages affect timely hospital access. It compares no action, greedy selection, and exact intervention portfolios under a budget. The live API uses an illustrative network of four roads, three zones, one pump, one power supply and one hospital.

## Run locally

From the repository root in PowerShell with Python 3.12 installed, create a virtual environment if one is needed and install the dependencies.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt -r requirements-data.txt
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Use the [local API explorer](http://127.0.0.1:8000/docs) to run the supplied [simulation request](contracts/simulate.request.json) and [optimization request](contracts/optimize.request.json). The optimization request gives the exact search ₹25 lakh. It selects backup power and a pump upgrade to raise timely access from 33.33% to 100% in the synthetic compound scenario.

The [engine notes](docs/algorithms.md) explain the cascade control, optimization method, sensitivity results and demo sequence. The [API contract](contracts/README.md) documents the request and response conventions. The [Bellandur data notes](docs/data.md) describe how to prepare the optional map preview and its assumptions.
