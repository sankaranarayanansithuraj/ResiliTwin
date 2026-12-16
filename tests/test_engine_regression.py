from copy import deepcopy
from itertools import combinations
import json
from pathlib import Path
from statistics import median
from time import perf_counter_ns

import networkx as nx
import pytest
from fastapi.testclient import TestClient

from backend.engine.dependencies import evaluate_assets
from backend.engine.interventions import apply_interventions
from backend.engine.metrics import summarize
from backend.engine.optimize import optimize
from backend.engine.routing import route_zones
from backend.engine.simulation import simulate
from backend.main import app

FIXTURE = Path(__file__).parent / "fixtures/fixture.json"
SCENARIO = dict(scenario_id="compound", flood_severity=1, storm_severity=1, access_threshold_min=15)
COST = dict(backup=1000000, pump_upgrade=1500000, road_upgrade=4000000)
PORTFOLIOS = [ids for size in range(4) for ids in combinations(COST, size)]


def dataset():
    return json.loads(FIXTURE.read_text())


def test_multilevel_dependencies():
    assets = [dict(id="s", storm_threshold=0.8), dict(id="p", upstream_ids=["s"]),
              dict(id="h", upstream_ids=["s", "p"], dependency_rule="ALL")]
    states, events = evaluate_assets(assets[::-1], 0.8)
    assert states == {"s": "direct_failure", "p": "cascading_failure", "h": "cascading_failure"}
    assert [e["asset_id"] for e in events] == ["s", "p", "h"]
    assert events[-1]["cause_ids"] == ["s", "p"]
    assert evaluate_assets(assets, 0.799)[1] == []
    assert evaluate_assets(assets, 0.8) == (states, events)
    with pytest.raises(ValueError, match="cycle"):
        evaluate_assets([dict(id="s", upstream_ids=["h"]), *assets[1:]], 1)
    with pytest.raises(ValueError, match="Unknown upstream"):
        evaluate_assets(assets[1:], 1)


def test_routing_ties_multiple_hospitals_and_zero():
    roads = [dict(id=i, from_node=a, to_node=b, travel_min=t) for i, a, b, t in
             [("z", "A", "H", 1), ("a", "A", "H", 1), ("b", "A", "J", 0), ("c", "J", "K", 2)]]
    zones = [dict(id=n, road_node=n) for n in ["A", "H", "J", "X"]]
    hospitals = [dict(id=n, road_node=n) for n in ["H", "K"]]
    states = dict.fromkeys(["a", "b", "c", "z", "H", "K"], "operational")
    routes = route_zones(roads, zones, hospitals, states, 1)
    assert [(r["facility_id"], r["travel_min"], r["path_edge_ids"], r["status"]) for r in routes] == [
        ("H", 1, ["a"], "timely"), ("H", 0, [], "timely"), ("K", 2, ["c"], "delayed"),
        (None, None, [], "disconnected")]
    assert route_zones(roads, zones, hospitals, dict(states, H="failed"), 2)[0]["path_edge_ids"] == ["b", "c"]
    assert all(r["status"] == "disconnected" for r in route_zones(roads, zones, [], states, 15))


def test_weighted_access():
    data = dataset()
    data["zones"][2]["weight"] = 6
    assert simulate(data, SCENARIO)["summary"]["accessibility_percent"] == 75
    for zones in [[], [dict(id="z", weight=0)]]:
        with pytest.raises(ValueError, match="positive total"):
            summarize(zones, [], {})


@pytest.mark.parametrize("ids", PORTFOLIOS)
def test_intervention_edits(ids):
    data = dataset()
    expected = deepcopy(data)
    if "backup" in ids:
        expected["assets"][1]["backup"] = True
    if "pump_upgrade" in ids:
        expected["assets"][1]["protection"] = 0.5
    if "road_upgrade" in ids:
        expected["roads"][2]["exposure"] = 0.4
    assert apply_interventions(data, ids) == expected
    assert data == dataset()


def test_exclusions_and_tie_policy():
    data = dataset()
    road = data["interventions"][-1]
    clone = dict(road, id="another_road")
    data["interventions"].append(clone)
    data["interventions"][0]["exclusions"] = ["backup"]
    out = optimize(data, SCENARIO, 10000000)
    assert out["selected_interventions"] == ["another_road"]
    # At most one pump option and at most one road option.
    assert out["evaluated_portfolios"] == 9
    with pytest.raises(ValueError, match="unique and known"):
        optimize(data, SCENARIO, 0, ["absent"])


def test_scenario_matrix(record_property):
    client = TestClient(app)
    matrix = []
    for scenario, flood, storm in [("baseline", 0, 0), ("flood", 1, 0), ("storm", 0, 1), ("compound", 1, 1)]:
        for ids in PORTFOLIOS:
            for threshold in (9, 15):
                body = dict(scenario_id=scenario, selected_ids=list(ids), access_threshold_min=threshold)
                result = client.post("/api/simulate", json=body).json()
                closed = flood and "road_upgrade" not in ids and (
                    "pump_upgrade" not in ids or (storm and "backup" not in ids))
                times = [7] if closed else [9, 11, 7]
                timely = sum(t <= threshold for t in times)
                summary = result["summary"]
                assert summary["accessibility_percent"] == pytest.approx(100 * timely / 3)
                assert summary["timely_zones"] == timely
                assert summary["delayed_zones"] == len(times) - timely
                assert summary["disconnected_zones"] == 3 - len(times)
                assert summary["median_reachable_min"] == median(times)
                assert result["closed_road_ids"] == (["JH"] if closed else [])
                matrix.append(dict(**body, flood_severity=flood, storm_severity=storm,
                                   investment_inr=sum(COST[i] for i in ids), **summary,
                                   failed_assets=result["failed_assets"], closed_road_ids=result["closed_road_ids"]))
    record_property("actual", matrix)


def test_benchmark(record_property):
    data = dataset()
    client = TestClient(app)
    def build_graph():
        graph = nx.DiGraph()
        for road in data["roads"]:
            graph.add_edge(road["to_node"], road["from_node"], travel_min=road["travel_min"])
        return graph
    def request():
        assert client.post("/api/simulate", json={"scenario_id": "compound"}).status_code == 200
    workloads = dict(dataset_load=dataset, directed_graph_build=build_graph,
                     simulate=lambda: simulate(data, SCENARIO),
                     optimize=lambda: optimize(data, SCENARIO, 2500000), in_process_request=request)
    observed = {}
    for name, run in workloads.items():
        run()
        samples = []
        for _ in range(21):
            start = perf_counter_ns()
            run()
            samples.append((perf_counter_ns() - start) / 1000000)
        observed[name] = dict(median_ms=median(samples), max_ms=max(samples), repetitions=len(samples))
    record_property("actual", dict(timings=observed, candidate_count=3,
                    evaluated_portfolios=optimize(data, SCENARIO, 2500000)["evaluated_portfolios"]))
