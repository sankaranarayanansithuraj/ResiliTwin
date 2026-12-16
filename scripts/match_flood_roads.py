"""Offline corridor review only. Never writes calibration labels."""
import csv,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
RAMP="Bellandur upper ramp towards Iblur"
URL="https://timesofindia.indiatimes.com/city/bengaluru/rain-disrupts-orr-traffic/articleshow/121736538.cms"
QUERIES={"Bellandur Outer Ring Road":"Outer Ring Road","Outer Ring Road near Ecospace":"Outer Ring Road","Yemalur Main Road":"Yemalur Main Road",RAMP:"Outer Ring Road"}

def ways(value):
    if isinstance(value,str) and value.strip().startswith("["):
        value=json.loads(value)
    ids=[str(i) for i in (value if isinstance(value,list) else [value])]
    if not ids or not all(i.isdecimal() for i in ids):
        raise ValueError(value)
    return set(ids)

def candidates(roads,context,place):
    target=QUERIES[place]
    ids={f["id"].removeprefix("way/") for f in context if f["properties"].get("name")==target}
    for f in roads:
        w=ways(f["properties"]["osm_way"])
        hit=w & ids
        if hit:
            yield dict(road_id=f["id"],matched_ways=sorted(hit),partial_way_match=hit!=w)

def main():
    def load(path):
        return json.loads((ROOT/path).read_text(encoding="utf-8-sig"))
    archive=load("data/processed/bellandur.json")
    roads=archive["roads"]["features"]
    context=load("frontend/public/basemap/context-roads.geojson")["features"]
    with (ROOT/"data/raw/flood_history/observations/events.csv").open(encoding="utf-8-sig",newline="") as file:
        events=list(csv.DictReader(file))
    events.append(dict(event_id="bengaluru-2025-06-09",place=RAMP,source_url=URL))
    matches={}
    for e in events:
        place=e["place"]
        if place not in QUERIES:
            print("Unmapped place",place)
            continue
        rows=list(candidates(roads,context,place))
        print(place,len(rows))
        for row in rows:
            item=matches.setdefault(row["road_id"],dict(**row,review_only=True,leads=[]))
            item["leads"].append(dict(event=e["event_id"],place=place,url=e["source_url"]))
    features=[dict(type="Feature",id=f["id"],geometry=f["geometry"],properties=matches[f["id"]]) for f in roads if f["id"] in matches]
    out=ROOT/"data/processed/validation/corridor_review.geojson"
    out.parent.mkdir(parents=True,exist_ok=True)
    with out.open("x",encoding="utf-8") as file:
        json.dump(dict(type="FeatureCollection",dataset_version=archive["dataset_version"],source="© OpenStreetMap contributors",features=features),file)
    print("Unique directed edges for review:",len(features),"| Labels written: 0")

if __name__=="__main__":
    main()
