"""Offline calibration of Bellandur lake screening against reviewed event labels."""
import argparse
import csv
from itertools import product
import json
import math
from pathlib import Path


def rows(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def read_roads(path):
    archive = json.loads(path.read_text(encoding="utf-8-sig"))
    edges = {}
    for feature in archive["roads"]["features"]:
        p = feature["properties"]
        if p["id"] in edges or p["id"] != feature["id"]:
            raise ValueError("Road IDs must be unique and match the map")
        coords = tuple(tuple(point) for point in feature["geometry"]["coordinates"])
        nodes = tuple(sorted((p["from_node"], p["to_node"])))
        edges[p["id"]] = (nodes, min(coords, coords[::-1]))
    return archive["dataset_version"], edges


def read_screen(path, roads):
    screen = {}
    for row in rows(path):
        edge = row["road_id"]
        if edge in screen:
            raise ValueError(f"Duplicate screening edge {edge}")
        lake = float(row["lake_m"]) if row["lake_m"].strip() else None
        height = float(row["relative_150m_m"])
        if not math.isfinite(height) or (lake is not None and not 0 <= lake <= 1000):
            raise ValueError(f"Invalid screening inputs for {edge}")
        screen[edge] = (lake, height)
    if set(screen) != set(roads):
        raise ValueError("The screening CSV and archived road IDs differ")
    return screen


def read_labels(path, version, roads):
    events, labels = {}, {}
    for row in rows(path):
        if any(not row.get(key, "").strip() for key in
               ("event_id", "split", "dataset_version", "road_id", "label", "source_url", "evidence")):
            raise ValueError("Each reviewed label needs all seven fields")
        edge, event, split, label = (row[k].strip() for k in ("road_id", "event_id", "split", "label"))
        if row["dataset_version"] != version or edge not in roads:
            raise ValueError(f"Dataset version or road ID mismatch for {edge}")
        if split not in {"train", "holdout"} or label not in {"flooded", "dry"}:
            raise ValueError("Use train/holdout and flooded/dry")
        if events.setdefault(event, split) != split:
            raise ValueError(f"Event {event} appears in both splits")
        key = (event, roads[edge])
        previous = labels.setdefault(key, (split, label, edge))
        if previous[1] != label:
            raise ValueError(f"Conflicting road labels for {event}, {edge}")
        labels[key] = min(previous, (split, label, edge))
    return list(labels.values())


def evaluate(examples, screen, radius, height_cutoff):
    counts = dict(tp=0, tn=0, fp=0, fn=0, missing_lake_distance=0)
    for label, edge in examples:
        distance, height = screen[edge]
        # Blank means the mapped lake condition is unmet within the 1 km search.
        counts["missing_lake_distance"] += int(distance is None)
        predicted = distance is not None and distance <= radius and height < height_cutoff
        if label == "flooded":
            counts["tp" if predicted else "fn"] += 1
        else:
            counts["fp" if predicted else "tn"] += 1
    tp, tn, fp, fn = (counts[k] for k in ("tp", "tn", "fp", "fn"))
    recall, specificity = tp / (tp + fn), tn / (tn + fp)
    return dict(**counts, recall=recall, specificity=specificity,
                balanced_accuracy=(recall + specificity) / 2,
                precision=tp / (tp + fp) if tp + fp else None)


def calibrate(labels, screen):
    groups = {k: [(label, edge) for split, label, edge in labels if split == k]
              for k in ("train", "holdout")}
    counts = {k: {label: sum(y == label for y, _ in group) for label in ("flooded", "dry")}
              for k, group in groups.items()}
    if any(not all(x.values()) for x in counts.values()):
        return dict(status="insufficient_reviewed_labels", counts=counts, selected=None)
    candidates = []
    for radius, height in product((50, 100, 200), (0, -0.5, -1)):
        metrics = evaluate(groups["train"], screen, radius, height)
        candidates.append(dict(radius_m=radius, height_below_m=height, train=metrics))
    # Fixed tie-break: smaller radius, then stricter height cutoff.
    selected = min(candidates, key=lambda x: (-x["train"]["balanced_accuracy"],
                                              x["radius_m"], x["height_below_m"]))
    return dict(status="evaluated", counts=counts, candidates=candidates, selected=selected,
                holdout=evaluate(groups["holdout"], screen, selected["radius_m"], selected["height_below_m"]))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path.cwd())
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    base = args.root / "data"
    version, roads = read_roads(base / "processed/bellandur.json")
    screen = read_screen(base / "processed/flood/lake_screen.csv", roads)
    folder = base / "raw/flood_history/observations"
    evidence = rows(folder / "events.csv")
    labels = read_labels(folder / "reviewed_road_labels.csv", version, roads)
    result = calibrate(labels, screen)
    report = dict(source_dataset_version=version, directed_edges=len(roads),
                  unlabelled_context=evidence, **result)
    rendered = json.dumps(report, indent=2, ensure_ascii=False) + "\n"
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        with args.output.open("x", encoding="utf-8") as stream:
            stream.write(rendered)
    print(rendered, end="")


if __name__ == "__main__":
    main()
