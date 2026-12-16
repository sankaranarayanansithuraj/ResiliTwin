"""Runtime mutation happens only in temporary copies of the two routing inputs."""
import hashlib
import json
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend import main

ROOT = Path(__file__).resolve().parents[1]
FILES = ("bellandur.json", "emergency-sites.json")
SCENARIO = dict(flood_severity=1, storm_severity=1, access_threshold_min=15)
REQUEST = dict(**SCENARIO, budget_inr=2_500_000)
URL = "/api/bellandur/"


def hashes():
    return [hashlib.sha256((ROOT / "data/processed" / f).read_bytes()).hexdigest() for f in FILES]


@pytest.fixture
def isolated(tmp_path, monkeypatch):
    before = hashes()
    folder = tmp_path / "data/processed"
    folder.mkdir(parents=True)
    for f in FILES:
        shutil.copy2(ROOT / "data/processed" / f, folder)
    monkeypatch.setattr(main, "ROOT", tmp_path / "contracts")
    monkeypatch.setattr(main.city_model, "EMERGENCY_SITES", folder / FILES[1])
    monkeypatch.setattr(main, "_pinned_inputs", None)
    main.read_map.cache_clear()
    main.cached_optimization.cache_clear()
    yield folder
    main.read_map.cache_clear()
    main.cached_optimization.cache_clear()
    assert hashes() == before


def replace(path):
    data = json.loads(path.read_bytes())
    if path.name == FILES[0]:
        for feature in data["roads"]["features"]:
            feature["properties"]["travel_min"] *= 1000
    else:
        data["features"].reverse()
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(data), encoding="utf-8")
    temp.replace(path)


def test_cache_keys_and_eviction(isolated):
    client = TestClient(main.app)
    cache = main.cached_optimization

    def optimize(payload):
        return client.post(URL + "optimize", json=payload).raise_for_status().json()

    first = optimize(REQUEST)
    assert optimize(REQUEST) == first
    assert cache.cache_info() == (1, 1, 3, 1)
    cases = []
    for key, value in (("budget_inr", 1000000), ("storm_severity", 0),
                       ("access_threshold_min", 5), ("flood_severity", 0)):
        payload = {**REQUEST, key: value}
        misses = cache.cache_info().misses
        cases.append((payload, optimize(payload)))
        assert cache.cache_info().misses == misses + 1
    assert cache.cache_info().currsize == 3
    for payload, result in cases:
        cache.cache_clear()
        assert optimize(payload) == result
    cache.cache_clear()
    assert optimize(REQUEST) == first


@pytest.mark.parametrize("filename", FILES)
@pytest.mark.parametrize("remove", [False, True])
def test_runtime_change(isolated, filename, remove):
    client = TestClient(main.app)
    client.post(URL + "optimize", json=REQUEST).raise_for_status()
    path = isolated / filename
    if remove:
        path.unlink()
    else:
        replace(path)
    assert client.post(URL + "optimize", json=REQUEST).status_code == 503
    main.cached_optimization.cache_clear()
    assert client.get(URL + "network").status_code == 503
    main.read_map.cache_clear()
    assert client.get("/api/map/bellandur").status_code == 503
    for route, payload in [("simulate", SCENARIO), ("optimize", REQUEST), ("report", REQUEST),
                           ("report.pdf", REQUEST), ("budgets", dict(**SCENARIO, budgets_inr=[0]))]:
        assert client.post(URL + route, json=payload).status_code == 503
    fixture = json.loads((ROOT / "contracts/optimize.request.json").read_bytes())
    for candidates, expected in [(["backup"], []), (["pump_upgrade", "backup"], ["backup", "pump_upgrade"])]:
        result = client.post("/api/optimize", json=dict(fixture, candidate_ids=candidates)).json()
        assert result["selected_interventions"] == expected
        assert result["baseline_accessibility"] == pytest.approx(100/3)
        assert result["optimized_accessibility"] == pytest.approx(100 if expected else 100/3)


def test_race_during_initial_load(isolated, monkeypatch):
    prepare = main.city_model.prepare

    def change(source):
        replace(isolated / FILES[1])
        return prepare(source)

    monkeypatch.setattr(main.city_model, "prepare", change)
    assert TestClient(main.app).get(URL + "network").status_code == 503
    assert main._pinned_inputs is None


def test_concurrent_first_load(isolated):
    with ThreadPoolExecutor(6) as pool:
        results = list(pool.map(lambda _: main.map_and_model(), range(12)))
    assert all(result is results[0] for result in results)
    assert main.read_map.cache_info().misses == 1
    main.read_map.cache_clear()
    assert main.map_and_model() == results[0]


def test_real_restart(isolated):
    root = isolated.parents[1]
    for folder in ("contracts", "backend"):
        shutil.copytree(ROOT / folder, root / folder, ignore=shutil.ignore_patterns("__pycache__"))
    code = """
import json, sys
from fastapi.testclient import TestClient
from backend.main import app, cached_optimization, ROOT
from pathlib import Path
assert ROOT.parent == Path.cwd()
with TestClient(app) as client:
    req = json.loads(sys.argv[1])
    def post(route, payload):
        return client.post('/api/bellandur/'+route,json=payload).raise_for_status().json()
    result = post('optimize', req)
    assert result == post('optimize', req)
    assert cached_optimization.cache_info()[:2] == (1, 1)
    req.pop('budget_inr')
    replay = post('simulate', dict(req, selected_ids=result['selected_interventions']))
    assert replay['summary'] == result['exact']['simulation']['summary']
    print(json.dumps([result[k] for k in ('dataset_version','baseline_accessibility',
                       'optimized_accessibility','selected_interventions','total_cost_inr')]))
"""

    def boot():
        return json.loads(subprocess.check_output(
            [sys.executable, "-c", code, json.dumps(REQUEST)], cwd=root, timeout=120))

    version = "bellandur-ed-v1-stress-v1"
    assert boot() == [version, pytest.approx(100*10/15), pytest.approx(100*13/15),
                      ["pump-1-backup", "pump-1-protection"], 2500000]
    replace(isolated / FILES[0])  # process A has exited
    assert boot() == [version, 0, 0, [], 0]


def test_report_and_budgets(isolated):
    client = TestClient(main.app)

    def post(route, payload):
        return client.post(URL + route, json=payload).raise_for_status().json()

    points = post("budgets", dict(**SCENARIO, budgets_inr=[0, 2500000]))["points"]
    assert len(points) == 2
    for point in points:
        payload = dict(REQUEST, budget_inr=point["budget_inr"])
        opt = post("optimize", payload)
        assert point["accessibility_percent"] == opt["optimized_accessibility"]
        assert point["selected_interventions"] == opt["selected_interventions"]
        assert point["total_cost_inr"] == opt["total_cost_inr"]
        replay = post("simulate", dict(**SCENARIO, selected_ids=opt["selected_interventions"]))
        assert post("report", payload)["exact"]["summary"] == replay["summary"]
