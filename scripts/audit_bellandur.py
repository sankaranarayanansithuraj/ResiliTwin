"""Read-only audit of a map export, including alternate facility selections."""
import argparse
import json
from pathlib import Path

from backend.bellandur import prepare, baseline


def audit_file(path):
    source = json.loads(path.read_text(encoding="utf-8-sig"))
    data = prepare(source)
    return dict(dataset_version=data["dataset_version"], roads=len(data["roads"]),
                zones=len(data["zones"]), facilities=len(data["facilities"]),
                review=source.get("review", []), connectivity=data["connectivity"],
                baseline=baseline(data)["summary"], uncertainty=data["uncertainty"],
                destinations=[{key: f.get(key) for key in
                               ("id", "name", "road_node", "snap_m", "service_assumption", "source")}
                              for f in data["facilities"]])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("path", type=Path, nargs="?", default=Path("data/processed/bellandur.json"))
    print(json.dumps(audit_file(parser.parse_args().path), indent=2, allow_nan=False))
