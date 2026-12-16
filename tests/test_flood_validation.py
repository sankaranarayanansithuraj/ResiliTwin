import json
import pytest
from scripts.flood_validation import ROOT, fit, intake, metrics, replay, rows


def test_confusion():
    x=metrics([(True,True),(True,False),(False,True),(False,False)])
    for k in ("accuracy","precision","recall","specificity","f1","balanced_accuracy"):
        assert x[k]==0.5


def test_undefined():
    assert metrics([(True,False)])["precision"] is None


def test_empty_blocked():
    x=fit({"train":[],"holdout":[]},{})
    assert x["holdout"] is None
    with pytest.raises(ValueError):
        replay({}, {}, x)


def test_context_rejected(tmp_path):
    p=tmp_path/"labels.csv"
    p.write_text("event_id,split,dataset_version,road_id,label,source_url,evidence\na,train,v,e,dry,https://example.org,photo\n")
    with pytest.raises(ValueError,match="Corridor"):
        intake(p,"v",{"e":1},{"a":{"https://example.org"}})


def test_synthetic_labels_replay_isolated():
    base=ROOT/"data/processed"
    archive=json.loads((base/"bellandur.json").read_text(encoding="utf-8-sig"))
    features={r["road_id"]:r for r in rows(base/"flood/lake_screen.csv")}
    # Synthetic test inputs only. No observation files are changed.
    a,b,c,d=list(features)[:4]
    for e in [a,c]:
        features[e].update(relative_150m_m="-1",surface_slope_deg="1",lake_m="10")
    for e in [b,d]:
        features[e].update(relative_150m_m="1")
    groups=dict(train=[("flooded",a),("dry",b)],holdout=[("flooded",c),("dry",d)])
    result=fit(groups,features)
    before=json.dumps(archive)
    assert replay(archive,features,result)["dataset_version"].startswith("bellandur-research-")
    assert json.dumps(archive)==before
    groups["holdout"]=[("dry",c),("flooded",d)]
    flipped=fit(groups,features)
    assert flipped["selected"]==result["selected"]
    with pytest.raises(ValueError):
        replay(archive,features,flipped)
