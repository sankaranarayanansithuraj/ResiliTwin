import json
from pathlib import Path
from backend.bellandur import prepare, baseline, WARNING, emergency_map

folder = Path(__file__).resolve().parents[1] / "data/processed"
data = prepare(emergency_map(json.loads((folder / "bellandur.json").read_text(encoding="utf-8"))))
result = baseline(data)
print(WARNING)
print("Baseline:", result["summary"])
for route in result["zone_accessibility"]:
    print(route["zone_id"], route["status"], route["facility_id"], route["travel_min"])
print("Exposed directed edges:", sum("pump_id" in r for r in data["roads"]))
print("Upgrade options:", len(data["interventions"]))
path = folder / "network.json"
temp = path.with_suffix(".tmp")
temp.write_text(json.dumps(dict(data, warnings=[WARNING]), allow_nan=False), encoding="utf-8")
temp.replace(path)
print(path)
