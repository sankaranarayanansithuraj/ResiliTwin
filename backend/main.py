import json
from functools import lru_cache
from fastapi import Response, Request
from .export import decision_pdf
from .engine import api_adapter
from .engine.optimize import evaluate_portfolios, best_ids
from pathlib import Path
from threading import Lock
from copy import deepcopy
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, model_validator

ROOT = Path(__file__).resolve().parents[1] / "contracts"
NETWORK = json.loads((ROOT / "network.json").read_text())
OPTIONS = json.loads((ROOT / "interventions.json").read_text())
VERSIONS = dict(schema_version="1.0", model_version="fixture-v1", dataset_version="synthetic-v1")
WARNING = "Synthetic example only. Coordinates and travel times are illustrative."
PRESETS = {
    "baseline": (0, 0), "flood": (1, 0), "storm": (0, 1), "compound": (1, 1)
}
app = FastAPI(title="ResiliTwin", version="1.0")
app.state.engine = api_adapter


class Scenario(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    scenario_id: Literal["baseline", "flood", "storm", "compound"]
    flood_severity: float = Field(ge=0, le=1)
    storm_severity: float = Field(ge=0, le=1)
    access_threshold_min: float = Field(default=15, gt=0)
    model_version: Literal["fixture-v1"] = "fixture-v1"

    @model_validator(mode="before")
    @classmethod
    def apply_preset(cls, values):
        if isinstance(values, dict) and isinstance(values.get("scenario_id"), str):
            flood, storm = PRESETS.get(values["scenario_id"], (0, 0))
            return {"flood_severity": flood, "storm_severity": storm, **values}
        return values

    @model_validator(mode="after")
    def validate_options(self):
        ids = getattr(self, "candidate_ids", getattr(self, "selected_ids", []))
        if len(ids) != len(set(ids)):
            raise ValueError("Remove duplicate intervention IDs")
        unknown = set(ids) - {item["id"] for item in OPTIONS}
        if unknown:
            raise ValueError(f"Unknown intervention IDs: {sorted(unknown)}")
        return self


class Simulation(Scenario):
    selected_ids: list[str] = Field(default_factory=list)


class Optimization(Scenario):
    budget_inr: int = Field(ge=0)
    candidate_ids: list[str]
    objective: Literal["max_access"] = "max_access"


@app.get("/api/health")
def health():
    return dict(status="ok", mode="engine" if getattr(app.state, "engine", None) is not None else "fixture", **VERSIONS)


@app.get("/api/network")
def network():
    return dict(**VERSIONS, warnings=[WARNING], **NETWORK)


@app.get("/api/scenarios")
def scenarios():
    return dict(presets=[Scenario(scenario_id=k).model_dump() for k in PRESETS],
                severity_range=[0, 1], warnings=[WARNING])


@app.get("/api/interventions")
def interventions():
    return dict(options=OPTIONS, warnings=[WARNING])


@app.post("/api/validate")
def validate(request: Simulation | Optimization):
    return dict(**VERSIONS, input_snapshot=request.model_dump(), warnings=[WARNING])


def run_case(operation, request):
    """Accept an engine adapter or replay exactly one reviewed input per operation."""
    snapshot = request.model_dump()
    adapter = getattr(app.state, "engine", None)
    if adapter is not None:
        result = getattr(adapter, operation)(deepcopy(snapshot), deepcopy(NETWORK), deepcopy(OPTIONS))
        return {**result, **validate(request), "example": False, "scenario_id": request.scenario_id}
    example = json.loads((ROOT / f"{operation}.response.json").read_text())
    if snapshot != example["input_snapshot"]:
        raise HTTPException(503, f"Engine pending. Fixture mode accepts contracts/{operation}.request.json only.")
    return example


@app.post("/api/simulate")
def simulate(request: Simulation):
    return run_case("simulate", request)


@app.post("/api/optimize")
def optimize(request: Optimization):
    return run_case("optimize", request)


@app.get("/api/map/bellandur")
def bellandur():
    return map_and_model()[0]


@app.get("/api/map/bellandur/raw-v1")
def raw_bellandur():
    """Archived geographic input for audits only. Never used for emergency routing."""
    path = ROOT.parent / "data/processed/bellandur.json"
    if not path.is_file():
        raise HTTPException(404, "Run python scripts/prepare_data.py first.")
    return json.loads(path.read_text(encoding="utf-8-sig"))


# A process pin is independent of both LRUs. Never adopt a second generation.
_map_lock = Lock()
_pinned_inputs = None
_RESTART = "Bellandur inputs changed or unavailable. Restore validated files and restart the backend."


def _identity(path):
    resolved = path.resolve(strict=True)
    info = resolved.stat()
    return (resolved, info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns)


def map_and_model():
    global _pinned_inputs
    path = ROOT.parent / "data/processed/bellandur.json"

    def inputs():
        return _identity(path), _identity(city_model.EMERGENCY_SITES)

    with _map_lock:
        if _pinned_inputs is None and not path.exists():
            raise HTTPException(404, "Run python scripts/prepare_data.py first.")
        try:
            current = inputs()
            if _pinned_inputs is not None and current != _pinned_inputs:
                raise HTTPException(503, _RESTART)
            try:
                result = read_map(path, current)
            finally:
                # A partial read may also have raised a parser/validation error.
                if inputs() != current:
                    raise HTTPException(503, _RESTART)
        except OSError as exc:
            raise HTTPException(503, _RESTART) from exc
        _pinned_inputs = current
        return result


@lru_cache(maxsize=1)
def read_map(path, identity):
    source = json.loads(path.read_text(encoding="utf-8-sig"))
    try:
        source = city_model.emergency_map(source)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    for item in [source, *(f["properties"] for layer in ("roads", "zones", "facilities")
                            for f in source[layer]["features"])]:
        if "OpenStreetMap contributors" in item.get("source", ""):
            item["source"] = "© OpenStreetMap contributors"
    model = city_model.prepare(source)
    for feature, edge in zip(source["roads"]["features"], model["roads"]):
        feature["properties"].update(exposure=edge["exposure"], tolerance=edge["tolerance"],
                                     pump_id=edge.get("pump_id"), hazard_source="synthetic")
    source["utilities"] = dict(type="FeatureCollection", features=[
        dict(type="Feature", id=a["id"], geometry=a["geometry"],
             properties=dict(id=a["id"], kind=a["kind"], source="synthetic"))
        for a in model["assets"]])
    source["uncertainty"] = city_model.UNCERTAINTY
    source["warnings"] = [city_model.WARNING]
    source["network_version"] = model["dataset_version"]
    return source, model


from . import bellandur as city_model
from .engine.simulation import simulate as run_simulation
from .engine.report import build_report
from .engine.optimize import optimize as run_optimization


class CityScenario(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    flood_severity: float = Field(ge=0, le=1)
    storm_severity: float = Field(ge=0, le=1)
    access_threshold_min: float = Field(default=15, gt=0)


class CitySimulation(CityScenario):
    selected_ids: list[str] = Field(default_factory=list)


class CityOptimization(CityScenario):
    budget_inr: int = Field(ge=0)


HEALTHCARE_REFERENCE = ROOT.parent / "data/processed/healthcare-reference.geojson"


@app.get("/api/bellandur/healthcare-reference")
def healthcare_reference():
    """Return original OSM points and footprints for display only, separate from routing."""
    try:
        return json.loads(HEALTHCARE_REFERENCE.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise HTTPException(503, "Healthcare reference layer unavailable.") from exc


@app.get("/api/bellandur/network")
def city_network():
    _, data = map_and_model()
    return {**data, "warnings": [city_model.WARNING]}


@lru_cache(maxsize=3)
def cached_optimization(version, flood, storm, threshold, budget, loader):
    scenario = dict(scenario_id="bellandur-custom", flood_severity=flood,
                    storm_severity=storm, access_threshold_min=threshold)
    return run_optimization(loader(), scenario, budget)


def city_run(request):
    data = city_network()
    scenario = request.model_dump(include=set(CityScenario.model_fields))
    scenario["scenario_id"] = "bellandur-custom"
    try:
        if isinstance(request, CityOptimization):
            result = cached_optimization(data["dataset_version"], request.flood_severity,
                                         request.storm_severity, request.access_threshold_min,
                                         request.budget_inr, city_network)
        else:
            result = run_simulation(data, scenario, request.selected_ids)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    return {**result, "dataset_version": data["dataset_version"], "warnings": data["warnings"],
            "uncertainty": city_model.UNCERTAINTY, "input_snapshot": request.model_dump(), "model_version": "stress-v1"}


@app.post("/api/bellandur/simulate")
def city_simulate(request: CitySimulation):
    return city_run(request)


@app.post("/api/bellandur/optimize")
def city_optimize(request: CityOptimization):
    return city_run(request)


@app.post("/api/bellandur/report")
def city_report(request: CityOptimization):
    """Compare no action, greedy selection and maximum timely access for one scenario."""
    result = city_run(request)
    report = build_report(result)
    report["uncertainty"] = city_model.UNCERTAINTY
    for field in ("dataset_version", "model_version", "input_snapshot", "warnings",
                  "baseline_accessibility", "optimized_accessibility", "improvement_pp",
                  "evaluated_portfolios", "selected_interventions", "total_cost_inr",
                  "remaining_budget_inr"):
        report[field] = result[field]
    for name in ("no_action", "greedy_comparison", "exact"):
        portfolio = result[name]
        report[name] = {
            "selected_interventions": portfolio["selected_interventions"],
            "total_cost_inr": portfolio["total_cost_inr"],
            "summary": portfolio["simulation"]["summary"],
            "closed_road_count": len(portfolio["simulation"]["closed_road_ids"]),
        }
    return report


@app.post("/api/bellandur/report.pdf", response_class=Response,
          responses={200: {"content": {"application/pdf": {}}}})
def download_report(request: CityOptimization):
    return Response(decision_pdf(city_report(request)), media_type="application/pdf",
                    headers={"Content-Disposition": 'attachment; filename="Bellandur-report.pdf"'})


class BudgetComparison(CityScenario):
    budgets_inr: list[int] = Field(min_length=1, max_length=32)


@app.post("/api/bellandur/budgets")
def compare_budgets(request: BudgetComparison):
    budgets = sorted(set(request.budgets_inr))
    if budgets[0] < 0:
        raise HTTPException(422, "Budgets must be nonnegative")
    data = city_network()
    scenario = request.model_dump(exclude={"budgets_inr"})
    scenario["scenario_id"] = "bellandur-custom"
    evaluated = evaluate_portfolios(data, scenario, budgets[-1])
    points = []
    for budget in budgets:
        ids = best_ids(evaluated, budget)
        access, cost, result = evaluated[ids]
        points.append(dict(budget_inr=budget, total_cost_inr=cost, selected_interventions=list(ids),
                           accessibility_percent=access, closed_road_count=len(result["closed_road_ids"])))
    return dict(points=points, dataset_version=data["dataset_version"], model_version="stress-v1",
                input_snapshot=request.model_dump(), warnings=data["warnings"], uncertainty=city_model.UNCERTAINTY)


dist = ROOT.parent / "frontend/dist"
if (dist / "index.html").is_file():
    app.mount("/", StaticFiles(directory=dist, html=True), name="dashboard")

# Explicit charset for Windows clients decoding non-ASCII attribution.
@app.middleware("http")
async def json_encoding(request: Request, call_next):
    response = await call_next(request)
    if response.headers.get("content-type") == "application/json":
        response.headers["content-type"] = "application/json; charset=utf-8"
    return response
