import json
from pathlib import Path
from typing import Literal

from fastapi import FastAPI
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
    return dict(status="ok", mode="fixture", **VERSIONS)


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
