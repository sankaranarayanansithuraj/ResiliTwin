"""Read-only audit of a map export, including alternate facility selections."""
import argparse
import json
from pathlib import Path

from backend.bellandur import prepare, baseline, emergency_map


def audit_file(path, raw=False):
    source = json.loads(path.read_text(encoding="utf-8-sig"))
    data = prepare(source if raw else emergency_map(source))
    return dict(dataset_version=data["dataset_version"], roads=len(data["roads"]),
                zones=len(data["zones"]), facilities=len(data["facilities"]),
                review=source.get("review", []), connectivity=data["connectivity"],
                baseline=baseline(data)["summary"], uncertainty=data["uncertainty"],
                destinations=[{key: f.get(key) for key in
                               ("id", "name", "road_node", "snap_m", "service_assumption", "source")}
                              for f in data["facilities"]])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("path", type=Path, nargs="?", default=None)
    args = parser.parse_args()
    print(json.dumps(audit_file(args.path or Path("data/processed/bellandur.json"), raw=args.path is not None), indent=2, allow_nan=False))
