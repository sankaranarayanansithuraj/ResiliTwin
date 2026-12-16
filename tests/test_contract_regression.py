import json
from itertools import combinations
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.main import app

ROOT = Path(__file__).resolve().parents[1]
CLIENT = TestClient(app)
IDS = ["backup", "pump_upgrade", "road_upgrade"]
COST = dict(zip(IDS, [1000000, 1500000, 4000000]))
SIM = {"scenario_id": "compound"}
OPT = dict(SIM, budget_inr=2500000, candidate_ids=IDS)


def post(operation, body):
    response = CLIENT.post("/api/" + operation, json=body)
    assert response.status_code == 200, response.text
    return response.json()


def read(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8-sig"))


def test_controls_and_openapi(record_property):
    spec = CLIENT.get("/openapi.json").json()
    for operation, schema in [("simulate", "Simulation"), ("optimize", "Optimization")]:
        method = spec["paths"]["/api/" + operation]["post"]
        body = method["requestBody"]["content"]["application/json"]["schema"]
        assert body["$ref"].endswith("/" + schema)
        assert spec["components"]["schemas"][schema] == read("contracts/" + schema.lower() + ".schema.json")
    assert "post" in spec["paths"]["/api/validate"]
    health = CLIENT.get("/api/health").json()
    assert health == dict(status="ok", mode="engine", schema_version="1.0",
                          model_version="fixture-v1", dataset_version="synthetic-v1")
    scenarios = CLIENT.get("/api/scenarios").json()
    assert scenarios["severity_range"] == [0, 1]
    assert {p["scenario_id"]: (p["flood_severity"], p["storm_severity"]) for p in scenarios["presets"]} == {
        "baseline": (0, 0), "flood": (1, 0), "storm": (0, 1), "compound": (1, 1)}
    assert all(p["access_threshold_min"] == 15 for p in scenarios["presets"])
    options = CLIENT.get("/api/interventions").json()
    assert options["options"] == read("contracts/interventions.json")
    assert {o["id"]: o["cost_inr"] for o in options["options"]} == COST
    record_property("actual", dict(health=health, scenarios=scenarios, interventions=options))


@pytest.mark.parametrize("body", [SIM, OPT, dict(SIM, flood_severity=0.25)])
def test_validate_defaults(body, record_property):
    snapshot = post("validate", body)["input_snapshot"]
    assert snapshot == dict({"flood_severity": 1, "storm_severity": 1, "access_threshold_min": 15,
                             "model_version": "fixture-v1"},
                            **({"objective": "max_access"} if "budget_inr" in body else {"selected_ids": []}),
                            **body)
    record_property("actual", snapshot)


MISSING = object()
COMMON = [
    ("flood_severity", -1, "greater_than_equal"), ("flood_severity", 1.1, "less_than_equal"),
    ("storm_severity", -1, "greater_than_equal"), ("storm_severity", 1.1, "less_than_equal"),
    ("scenario_id", "typhoon", "literal_error"), ("scenario_id", MISSING, "missing"),
    ("scenario_id", None, "literal_error"), ("access_threshold_min", 0, "greater_than"),
    ("access_threshold_min", -1, "greater_than"), ("model_version", "other", "literal_error"),
    ("flood_severity", "high", "float_type"), ("unexpected", True, "extra_forbidden"),
]
OPT_ERRORS = [("budget_inr", -1, "greater_than_equal"), ("budget_inr", MISSING, "missing"),
              ("budget_inr", None, "int_type"), ("budget_inr", "5", "int_type"),
              ("budget_inr", 2.5, "int_type"), ("candidate_ids", MISSING, "missing"),
              ("objective", "cheap", "literal_error")]


def negative_cases():
    for operation, ids, extras in [("simulate", "selected_ids", []), ("optimize", "candidate_ids", OPT_ERRORS)]:
        cases = COMMON + extras + [(ids, ["unknown"], "Unknown intervention"),
                                   (ids, ["backup"] * 2, "duplicate intervention"),
                                   (ids, "backup", "list_type"), (ids, None, "list_type")]
        for field, value, error in cases:
            for endpoint in [operation, "validate"]:
                label = "missing" if value is MISSING else str(value)
                yield pytest.param(operation, endpoint, field, value, error,
                                   id=f"{operation}-{endpoint}-{field}-{label}")


@pytest.mark.parametrize("operation,endpoint,field,value,error", list(negative_cases()))
def test_invalid_body(operation, endpoint, field, value, error, record_property):
    body = (SIM if operation == "simulate" else OPT).copy()
    if value is MISSING:
        del body[field]
    else:
        body[field] = value
    response = CLIENT.post("/api/" + endpoint, json=body)
    assert response.status_code == 422
    details = response.json()["detail"]
    assert any((e["type"] == error and e["loc"][-1] == field) or
               (e["type"] == "value_error" and error in e["msg"]) for e in details), details
    record_property("expected", [422, field, error])
    record_property("actual", [response.status_code, details])


@pytest.mark.parametrize("endpoint", ["simulate", "optimize", "validate"])
def test_malformed_json(endpoint):
    response = CLIENT.post("/api/" + endpoint, content="{", headers={"Content-Type": "application/json"})
    assert response.status_code == 422
    assert response.json()["detail"][0]["type"] == "json_invalid"


@pytest.mark.parametrize("budget", [0, 1000000, 1500000, 2400000, 2499999, 2500000, 4000000, 6500000, 9000000])
@pytest.mark.parametrize("candidates", [IDS, IDS[1:], []], ids=["all", "without-backup", "empty"])
def test_budget_oracle(budget, candidates, record_property):
    # Hand-derived compound outcomes: JH opens with a road upgrade or the powered upgraded pump.
    portfolios = []
    for size in range(len(candidates) + 1):
        for ids in combinations(sorted(candidates), size):
            cost = sum(COST[i] for i in ids)
            if cost <= budget:
                open_road = "road_upgrade" in ids or {"backup", "pump_upgrade"}.issubset(ids)
                portfolios.append((100 if open_road else 100 / 3, cost, ids))
    access, cost, ids = min(portfolios, key=lambda p: (-p[0], p[1], p[2]))
    result = post("optimize", dict(OPT, budget_inr=budget, candidate_ids=candidates))
    assert result["evaluated_portfolios"] == len(portfolios)
    assert result["total_cost_inr"] == cost
    assert result["remaining_budget_inr"] == budget - cost
    assert result["selected_interventions"] == list(ids)
    assert result["optimized_accessibility"] == pytest.approx(access)
    if not cost:
        assert result["report"]["cost_inr_per_point_restored"] is None
    record_property("actual", {k: result[k] for k in ("evaluated_portfolios", "total_cost_inr",
                    "selected_interventions", "remaining_budget_inr", "optimized_accessibility")})


def assert_reference(actual, reference):
    """Allow additive fields and JSON serialization roundoff throughout Step 24 responses."""
    if isinstance(reference, dict):
        for key, value in reference.items():
            assert_reference(actual[key], value)
    elif isinstance(reference, list):
        assert isinstance(actual, list) and len(actual) == len(reference)
        for observed, expected in zip(actual, reference):
            assert_reference(observed, expected)
    elif isinstance(reference, (int, float)) and not isinstance(reference, bool):
        assert type(actual) in (float, int) and actual == pytest.approx(reference)
    else:
        assert type(actual) is type(reference) and actual == reference


@pytest.mark.parametrize("operation,name", [("simulate", "before_investment"), ("simulate", "after_investment"),
                                            ("optimize", "optimization_result")])
def test_step24(operation, name):
    expected = read(f"evidence/step24/{name}.json")
    assert_reference(post(operation, expected["input_snapshot"]), expected)


def test_deterministic_interleaving():
    baseline = post("simulate", {"scenario_id": "baseline"})
    before = post("simulate", SIM)
    optimum = post("optimize", OPT)
    protected = dict(SIM, selected_ids=optimum["selected_interventions"])
    after = post("simulate", protected)
    for _ in range(5):
        assert post("simulate", protected) == after
        assert post("optimize", OPT) == optimum
        reordered = post("optimize", dict(OPT, candidate_ids=IDS[::-1]))
        assert reordered == dict(optimum, input_snapshot=dict(optimum["input_snapshot"], candidate_ids=IDS[::-1]))
        assert post("simulate", SIM) == before
        assert post("simulate", {"scenario_id": "baseline"}) == baseline


def test_frontend_route_replay(record_property):
    network = CLIENT.get("/api/network").json()
    groups = {group: {f["id"]: f for f in network[group]["features"]} for group in ("roads", "zones", "facilities")}
    roads, zones, hospitals = (groups[g] for g in ("roads", "zones", "facilities"))
    known = set(roads) | set(hospitals) | {a["id"] for a in network["assets"]}
    optimum = post("optimize", OPT)
    before = post("simulate", SIM)
    after = post("simulate", dict(SIM, selected_ids=optimum["selected_interventions"]))
    for sim in [before, after]:
        assert sim["dataset_version"] == network["dataset_version"] == optimum["dataset_version"]
        assert sim["warnings"] and "synthetic" in sim["warnings"][0].lower()
        assert known.issuperset(sim["failed_assets"]) and set(roads).issuperset(sim["closed_road_ids"])
        routes = sim["zone_accessibility"]
        assert sorted(r["zone_id"] for r in routes) == sorted(zones)
        for event in sim["cascade_events"]:
            assert event["asset_id"] in known and set(event["cause_ids"]) <= known | {"storm", "flood"}
        for route in routes:
            if route["status"] == "disconnected":
                assert (route["travel_min"], route["facility_id"], route["path_edge_ids"]) == (None, None, [])
                continue
            coords = zones[route["zone_id"]]["geometry"]["coordinates"]
            for edge in route["path_edge_ids"]:
                road = roads[edge]
                assert edge == road["properties"]["id"] and edge not in sim["closed_road_ids"]
                assert road["geometry"]["type"] == "LineString"
                line = road["geometry"]["coordinates"]
                assert coords == line[0]
                coords = line[-1]
            assert coords == hospitals[route["facility_id"]]["geometry"]["coordinates"]
    assert optimum["optimized_accessibility"] == after["summary"]["accessibility_percent"]
    assert optimum["improvement_pp"] == pytest.approx(optimum["optimized_accessibility"] - before["summary"]["accessibility_percent"])
    record_property("actual", dict(routes=after["zone_accessibility"], restored=optimum["report"], network_version=network["dataset_version"]))


def test_proposed_mock_differences(record_property):
    proposed = read("docs/api-contract/v1/optimization-request.json")
    error = CLIENT.post("/api/optimize", json=proposed)
    assert error.status_code == 422
    assert any(e["loc"][-1] == "candidate_ids" and e["type"] == "missing" for e in error.json()["detail"])
    mock = read("docs/api-contract/v1/simulation.json")
    live = post("simulate", SIM)
    assert isinstance(mock["summary"]["timely_zones"], list)
    assert type(live["summary"]["timely_zones"]) is int
    record_property("actual", dict(proposed_request=proposed, response=error.json(),
                    proposed_timely=mock["summary"]["timely_zones"], live_timely=live["summary"]["timely_zones"]))
