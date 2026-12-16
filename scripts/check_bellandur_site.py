"""Compare a published vulnerability buffer with road screens, without assigning labels."""
import argparse
import csv
import json
from math import cos, hypot, radians, sin, sqrt
from pathlib import Path
from .calibrate_flood import read_roads, read_screen, rows
from .screen_multifactor import classify

ROOT = Path(__file__).resolve().parents[1]
SOURCE = "https://kla.kar.nic.in/council/Replies/unstarred/18032021/1395%281532%29.pdf#page=7"
CENTER = (77.678116, 12.926464)
RADIUS = 50


def local(point):
    # WGS84 local east/north approximation around the report point.
    lat = radians(CENTER[1])
    e2 = 0.00669437999014
    w = sqrt(1 - e2*sin(lat)**2)
    return (radians(point[0]-CENTER[0])*6378137*cos(lat)/w,
            radians(point[1]-CENTER[1])*6378137*(1-e2)/w**3)


def distance(points):
    best = float("inf")
    for (x,y),(u,v) in zip(points, points[1:]):
        dx,dy = u-x,v-y
        denom = dx*dx+dy*dy
        t = min(1,max(0,-(x*dx+y*dy)/denom)) if denom else 0
        best = min(best,hypot(x+t*dx,y+t*dy))
    if not best < float("inf"):
        raise ValueError("Missing road geometry")
    return best


def compare(root=ROOT):
    folder = root/"data/processed"
    version, roads = read_roads(folder/"bellandur.json")
    if version != "04fd2b9c5d3f0093" or len(roads)!=3421:
        raise ValueError("Unexpected network")
    path = folder/"flood/lake_screen.csv"
    read_screen(path, roads)
    source = {r["road_id"]:r for r in rows(path)}
    hits = []
    for edge, (_,coords) in roads.items():
        d = distance([local(p) for p in coords])
        if d <= RADIUS:
            flags = classify(source[edge])
            hits.append(dict(road_id=edge,distance_m=round(d,3),
                             **{k:flags[k] for k in ("lake_rule","expanded","gentle_subset")}))
    hits.sort(key=lambda r:(r["distance_m"],r["road_id"]))
    return dict(dataset=version, source=SOURCE, center_lon_lat=CENTER, radius_m=RADIUS,
                meaning="Vulnerability reference only. No event labels or accuracy estimate.",
                directed_edges=len(hits), distinct_geometries=len({roads[h["road_id"]][1] for h in hits}),
                overlap={k:sum(h[k] for h in hits) for k in ("lake_rule","expanded","gentle_subset")}),hits


def export(root,out):
    report,hits=compare(root)
    original=json.loads((root/"data/processed/bellandur.json").read_text(encoding="utf-8-sig"))
    geometries={f["id"]:f["geometry"] for f in original["roads"]["features"]}
    features=[dict(type="Feature",geometry=dict(type="Point",coordinates=CENTER),properties=report)]
    features.extend(dict(type="Feature",geometry=geometries[h["road_id"]],properties=h) for h in hits)
    out.mkdir(parents=True,exist_ok=False)
    with (out/"matches.csv").open("w",encoding="utf-8",newline="") as stream:
        writer=csv.DictWriter(stream,fieldnames=["road_id","distance_m","lake_rule","expanded","gentle_subset"])
        writer.writeheader()
        writer.writerows(hits)
    (out/"site.geojson").write_text(json.dumps(dict(type="FeatureCollection",features=features,
        attribution="© OpenStreetMap contributors and Karnataka Legislative Council")),encoding="utf-8")
    (out/"summary.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
    print(json.dumps(report,indent=2))


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path,default=ROOT/"data/processed/validation/bellandur_site_v1")
    export(ROOT,parser.parse_args().output)
