import ipaddress
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import threading
import time

import httpx
import pytest

ROOT = Path(__file__).resolve().parents[1]


def serve_offline(port, ready):
    # Install before importing the app or server. Audit hooks apply across server threads.
    def block_external(event, args):
        if event in {"socket.connect", "socket.sendto"}:
            address = args[1]
            host = address[0] if isinstance(address, tuple) else None
        elif event == "socket.getaddrinfo":
            host = args[0]
        else:
            return
        if host == "localhost":
            return
        try:
            local = ipaddress.ip_address(host).is_loopback
        except ValueError:
            local = False
        if not local:
            raise PermissionError("Offline test blocks external destinations")
    sys.addaudithook(block_external)
    # Verify rejection inside the isolated process before loading the application.
    with pytest.raises(PermissionError, match="Offline test"):
        socket.getaddrinfo("offline-check.invalid", 443)
    with socket.socket() as probe, pytest.raises(PermissionError, match="Offline test"):
        probe.connect(("192.0.2.1", 443))

    import uvicorn
    from backend.main import app
    server = uvicorn.Server(uvicorn.Config(app, log_level="error"))
    def stop_on_input():
        sys.stdin.readline()
        server.should_exit = True
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", port))
        listener.listen()
        ready.write_text(str(listener.getsockname()[1]))
        threading.Thread(target=stop_on_input, daemon=True).start()
        server.run(sockets=[listener])


def test_offline_restart(tmp_path, record_property):
    port = 0
    runs = []
    restarts = []
    for iteration in range(2):
        ready = tmp_path / f"ready-{iteration}"
        process = subprocess.Popen([sys.executable, str(Path(__file__).resolve()), str(port), str(ready)],
                                   cwd=ROOT, env=dict(os.environ, PYTHONPATH=str(ROOT)), stdin=subprocess.PIPE,
                                   stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        try:
            deadline = time.monotonic() + 20
            while not ready.exists() or not ready.read_text():
                assert process.poll() is None, process.stderr.read()
                assert time.monotonic() < deadline, "Backend startup timed out"
                time.sleep(0.02)
            port = int(ready.read_text())
            with httpx.Client(base_url=f"http://127.0.0.1:{port}", trust_env=False, timeout=10) as client:
                spec = client.get("/openapi.json").raise_for_status().json()
                assert "post" in spec["paths"]["/api/validate"]
                health = client.get("/api/health").raise_for_status().json()
                assert health["mode"] == "engine" and health["status"] == "ok"
                network = client.get("/api/network").raise_for_status().json()
                assert len(network["roads"]["features"]) == 4
                body = {"scenario_id": "compound"}
                opt_body = json.loads((ROOT / "contracts/optimize.request.json").read_text())
                snapshot = client.post("/api/validate", json=opt_body).raise_for_status().json()["input_snapshot"]
                assert snapshot == opt_body
                optimum = client.post("/api/optimize", json=opt_body).raise_for_status().json()
                before = client.post("/api/simulate", json=body).raise_for_status().json()
                after = client.post("/api/simulate", json=dict(body, selected_ids=optimum["selected_interventions"])).raise_for_status().json()
                assert before["summary"]["accessibility_percent"] == pytest.approx(100 / 3)
                assert after["summary"]["accessibility_percent"] == optimum["optimized_accessibility"] == 100
                assert optimum["greedy_comparison"]["selected_interventions"] == []
                assert optimum["greedy_comparison"]["accessibility_percent"] == pytest.approx(100 / 3)
                preview = client.get("/api/map/bellandur")
                has_map = (ROOT / "data/processed/bellandur.json").exists()
                assert preview.status_code == (200 if has_map else 404)
                runs.append(dict(before=before, after=after, optimization=optimum, health=health,
                                 map_status=preview.status_code, openapi_version=spec["openapi"]))
        finally:
            try:
                _, errors = process.communicate(input="stop\n", timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
                process.communicate()
                raise
        assert process.returncode == 0, errors
        restarts.append(dict(start_number=iteration + 1, port=port, exit_code=process.returncode,
                             regression_checks=["health", "network", "validate", "before", "after", "optimize", "map"]))
    assert runs[0] == runs[1]
    evidence = tmp_path / "verification.json"
    evidence.write_text(json.dumps(runs, allow_nan=False))
    assert json.loads(evidence.read_text()) == runs
    record_property("restarts", restarts)
    record_property("actual", dict(clean_starts=2, clean_shutdowns=2, same_port=True, identical_responses=True,
                    external_dns_and_tcp_probes="blocked", result=runs[1]))


if __name__ == "__main__":
    serve_offline(int(sys.argv[1]), Path(sys.argv[2]))
