"""Offline historical evidence intake, validation and optional research simulation."""
import argparse
import csv
import hashlib
import json
from pathlib import Path
from urllib.parse import urlparse
from .calibrate_flood import read_labels, read_roads, read_screen, rows
from .screen_multifactor import classify
from .match_flood_roads import RAMP, URL

ROOT = Path(__file__).resolve().parents[1]
RULES = [(r, s) for r in (50, 100, 200) for s in (2, 3, 5, None)]


def predict(row, rule):
    radius, slope = rule
    flags = classify(row, radius, slope if slope is not None else 90)
    return flags["expanded"] if slope is None else flags["gentle_subset"]


def metrics(pairs):
    counts = dict(tp=0, tn=0, fp=0, fn=0)
    for wet, predicted in pairs:
        counts[("tp" if wet else "fp") if predicted else ("fn" if wet else "tn")] += 1
    a,b,c,d = counts.values()
    def div(n, den):
        return n/den if den else None
    recall, spec = div(a,a+d), div(b,b+c)
    return dict(**counts, n=sum(counts.values()), accuracy=div(a+b,a+b+c+d),
                precision=div(a,a+c), recall=recall, specificity=spec,
                f1=div(2*a,2*a+c+d), balanced_accuracy=None if None in (recall,spec)
                else (recall+spec)/2)


def fit(groups, features):
    counts = {k: {y: sum(label==y for label,_ in groups[k]) for y in ("dry","flooded")}
              for k in ("train","holdout")}
    result = dict(counts=counts, status="insufficient_reviewed_labels", selected=None,
                  holdout=None, simulation=None)
    if any(0 in v.values() for v in counts.values()):
        return result
    def score(split,rule):
        return metrics((y=="flooded",predict(features[e],rule)) for y,e in groups[split])
    best = max(RULES, key=lambda rule: score("train",rule)["balanced_accuracy"])
    result.update(status="exploratory_evaluation", selected=best, train=score("train",best),
                  holdout=score("holdout",best),
                  lake_holdout=metrics((y=="flooded",classify(features[e])["lake_rule"])
                                       for y,e in groups["holdout"]))
    return result


def intake(path, version, roads, events):
    labels = read_labels(path, version, roads)
    sources = {}
    for r in rows(path):
        event, url = r["event_id"].strip(),r["source_url"].strip()
        u = urlparse(url)
        if event not in events or u.scheme not in ("http","https") or not u.hostname:
            raise ValueError("Register event and supply a public evidence URL")
        if url in events[event]:
            raise ValueError("Corridor reports cannot serve as segment observations")
        if sources.setdefault(url,r["split"].strip()) != r["split"].strip():
            raise ValueError("Evidence URL reused across splits")
    return {k:[(label,e) for split,label,e in labels if split==k] for k in ("train","holdout")}


def replay(archive, features, result):
    if not result["selected"] or result["holdout"]["balanced_accuracy"] <= 0.5:
        raise ValueError("Research replay needs both classes and above-chance holdout balanced accuracy")
    from backend.bellandur import prepare, emergency_map
    from backend.engine.simulation import simulate
    model = prepare(emergency_map(archive))
    selected = result["selected"]
    if {r["id"] for r in model["roads"]} != set(features):
        raise ValueError("Simulation edge mismatch")
    overlay = {e: int(predict(row,selected)) for e,row in features.items()}
    digest = hashlib.sha256(json.dumps(overlay,sort_keys=True).encode()).hexdigest()[:16]
    model["dataset_version"] = "bellandur-research-binary-v1-"+digest
    for road in model["roads"]:
        road["exposure"] = overlay[road["id"]]
    scenario = dict(scenario_id="research-flood-only", flood_severity=1,
                    storm_severity=0, access_threshold_min=15)
    run = simulate(model,scenario)
    return dict(dataset_version=model["dataset_version"], scenario=scenario,
                warning="Hypothetical binary stress only. Synthetic pumps and tolerance. No forecast.",
                exposed=sum(overlay.values()), closed=len(run["closed_road_ids"]),summary=run["summary"])


def run(root, out, simulate=False):
    base=root/"data/processed"
    folder=root/"data/raw/flood_history/observations"
    version, roads=read_roads(base/"bellandur.json")
    if version!="04fd2b9c5d3f0093" or len(roads)!=3421:
        raise ValueError("Unexpected snapshot")
    archive=json.loads((base/"bellandur.json").read_text(encoding="utf-8-sig"))
    path=base/"flood/lake_screen.csv"
    read_screen(path,roads)
    features={r["road_id"]:r for r in rows(path)}
    for row in features.values():
        classify(row)
    context=rows(folder/"events.csv")
    context.append(dict(event_id="bengaluru-2025-06-09",place=RAMP,source_url=URL,
                        date="2025-06-09",evidence_type="reported waterlogging",
                        spatial_limit="Ramp limits unknown"))
    events={}
    for r in context:
        events.setdefault(r["event_id"],set()).add(r["source_url"])
    labels=folder/"reviewed_road_labels.csv"
    groups=intake(labels,version,roads,events)
    report=fit(groups,features)
    report.update(version=version,events=len(events),context_records=len(context),
                  label_sha256=hashlib.sha256(labels.read_bytes()).hexdigest())
    if simulate and report["selected"] and report["holdout"]["balanced_accuracy"]>0.5:
        report["simulation"]=replay(archive,features,report)
    from .match_flood_roads import candidates, QUERIES
    ctx=json.loads((root/"frontend/public/basemap/context-roads.geojson").read_text(encoding="utf-8-sig"))
    raw=archive["roads"]["features"]
    lookup={r["id"]:r for r in raw}
    queue=[]
    for r in context:
        if r["place"] not in QUERIES:
            continue
        for hit in candidates(raw,ctx["features"],r["place"]):
            e=hit["road_id"]
            queue.append(dict(type="Feature",geometry=lookup[e]["geometry"],
                              properties=dict(**hit,**r,dataset_version=version,review_only=True)))
    report.update(review_links=len(queue),review_edges=len({f["properties"]["road_id"] for f in queue}))
    out.mkdir(parents=True,exist_ok=False)
    for name,data in [("review.geojson",dict(type="FeatureCollection",features=queue,
                       source="© OpenStreetMap contributors")),("report.json",report)]:
        (out/name).write_text(json.dumps(data,indent=2,allow_nan=False),encoding="utf-8")
    print(json.dumps(report,indent=2))


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output",type=Path,default=ROOT/"data/processed/validation/history_v2")
    parser.add_argument("--research-replay",action="store_true")
    args=parser.parse_args()
    run(ROOT,args.output,args.research_replay)
