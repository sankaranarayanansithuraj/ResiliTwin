"""Offline, unweighted terrain and water proximity review for Bellandur."""
import argparse
import csv
import json
import math
from pathlib import Path
from .calibrate_flood import read_roads, read_screen, rows

WATER = ("lake_m", "drain_ditch_m", "channel_m")
ROOT = Path(__file__).resolve().parents[1]


def number(value, maximum):
    x = float(value)
    if not 0 <= x <= maximum:
        raise ValueError(f"Invalid value {value}")
    return x


def classify(row, radius=100, slope_limit=3):
    height = float(row["relative_150m_m"])
    if not math.isfinite(height) or row["single_cell"] not in ("0", "1"):
        raise ValueError("Bad terrain data")
    slope = number(row["surface_slope_deg"], 90)
    near = {k: bool(row[k].strip()) and number(row[k], 1000) <= radius for k in WATER}
    low = height < 0
    gentle = slope <= slope_limit
    return dict(low=low, gentle=gentle, near_lake=near["lake_m"],
                near_drain=near["drain_ditch_m"], near_channel=near["channel_m"],
                lake_rule=low and near["lake_m"], expanded=low and any(near.values()),
                gentle_subset=low and gentle and any(near.values()))


def review(root, output):
    base = root / "data/processed"
    version, roads = read_roads(base / "bellandur.json")
    if version != "04fd2b9c5d3f0093" or len(roads) != 3421:
        raise ValueError("Expected Bellandur archive 04fd2b9c5d3f0093")
    path = base / "flood/lake_screen.csv"
    read_screen(path, roads)
    source = rows(path)
    leads = {}
    corridor = base / "validation/corridor_review.geojson"
    if corridor.exists():
        data = json.loads(corridor.read_text(encoding="utf-8-sig"))
        if data["dataset_version"] != version:
            raise ValueError("Corridor dataset mismatch")
        for f in data["features"]:
            edge = f["id"]
            if edge not in roads or edge in leads:
                raise ValueError("Invalid corridor ID")
            leads[edge] = sorted({lead["event"] for lead in f["properties"]["leads"]})
    records = []
    for row in source:
        flags = classify(row)
        if int(row["tagged_candidate"]) != flags["lake_rule"]:
            raise ValueError("Original screening rule mismatch")
        edge = row["road_id"]
        record = {k: row[k] for k in ("road_id", "single_cell", "relative_150m_m",
                                      "surface_slope_deg", *WATER)}
        record.update({k: int(v) for k, v in flags.items()})
        record["unverified_event_leads"] = "|".join(leads.get(edge, []))
        records.append(record)
    trials = []
    for radius in (50, 100, 200):
        for limit in (2, 3, 5):
            flags = [classify(r, radius, limit) for r in source]
            trials.append(dict(radius_m=radius, slope_limit_deg=limit,
                               **{k: sum(f[k] for f in flags) for k in flags[0]}))
    summary = dict(dataset=version, directed_edges=len(records), radius_m=100,
                   slope_limit_deg=3, screening_only=True,
                   counts={k: sum(r[k] for r in records) for k in flags[0]},
                   blank_distances={k: sum(not r[k].strip() for r in records) for k in WATER},
                   single_cell_expanded=sum(int(r["single_cell"]) * r["expanded"] for r in records),
                   corridor_edges=len(leads) if corridor.exists() else None,
                   corridor_overlap={k: sum(r[k] for r in records if r["road_id"] in leads)
                                     for k in ("lake_rule","expanded","gentle_subset")} if corridor.exists() else None)
    output.mkdir(parents=True, exist_ok=False)
    for name, table in (("edges",records), ("sensitivity",trials)):
        with (output / (name+".csv")).open("w", encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=list(table[0]))
            writer.writeheader()
            writer.writerows(table)
    (output/"summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT/"data/processed/validation/multifactor_v1")
    print(json.dumps(review(ROOT, parser.parse_args().output), indent=2))
