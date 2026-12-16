"""Build offline map from historical leads. Does not write reviewed labels."""
import json
from pathlib import Path
from .calibrate_flood import rows, read_roads
from .match_flood_roads import candidates, RAMP, URL, QUERIES

ROOT=Path(__file__).resolve().parents[1]


def load_context(root=ROOT):
    events=rows(root/"data/raw/flood_history/observations/events.csv")
    events.append(dict(event_id="bengaluru-2025-06-09",date="2025-06-09",place=RAMP,
                       evidence_type="Waterlogging reported",source_url=URL,spatial_limit="Unknown ramp limits"))
    events.extend(rows(root/"evidence/bellandur/additional_leads.csv"))
    return events


def build(root=ROOT):
    path=root/"data/processed/bellandur.json"
    version,edges=read_roads(path)
    if version!="04fd2b9c5d3f0093" or len(edges)!=3421:
        raise ValueError("Unexpected archive")
    raw=json.loads(path.read_text(encoding="utf-8-sig"))["roads"]["features"]
    ctx=json.loads((root/"frontend/public/basemap/context-roads.geojson").read_text(encoding="utf-8-sig"))["features"]
    events=load_context(root)
    for event in events:
        event["ids"]=[x["road_id"] for x in candidates(raw,ctx,event["place"])] if event["place"] in QUERIES else []
    roads={f["id"]:[f["geometry"]["coordinates"],f["properties"]["length_m"]] for f in raw}
    landmarks=[f["geometry"]["coordinates"] for f in ctx if f["properties"].get("name") in
               ("Ecospace Internal Road","RMZ Ecospace Road") and f["geometry"]["type"]=="LineString"]
    return dict(version=version,roads=roads,events=events,landmarks=landmarks)


if __name__=="__main__":
    data=build()
    template=(ROOT/"scripts/history_map.html").read_text(encoding="utf-8")
    out=ROOT/"data/processed/validation/history_review.html"
    out.parent.mkdir(parents=True,exist_ok=True)
    out.write_text(template.replace("__DATA__",json.dumps(data).replace("<",r"\u003c")),encoding="utf-8")
    print(len(data["events"]),"leads;",len(data["roads"]),"directed edges;",out)
