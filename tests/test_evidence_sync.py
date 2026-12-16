import json
import pytest
from scripts.review_history import build, load_context, ROOT
from scripts.flood_validation import run, intake


def test_context_alignment(tmp_path):
    out = tmp_path / "history"
    run(ROOT, out)
    report = json.loads((out / "report.json").read_text())
    leads = build()["events"]
    assert report["context_records"] == len(leads)
    assert report["events"] == len({r["event_id"] for r in leads})
    assert report["review_links"] == sum(len(r["ids"]) for r in leads)


def test_recovery_url_rejected_across_events(tmp_path):
    events = {}
    for r in load_context():
        events.setdefault(r["event_id"], set()).add(r["source_url"])
    recovery = next(r for r in load_context() if r["evidence_type"] == "recovery report")
    path = tmp_path / "observations.csv"
    path.write_text("event_id,split,dataset_version,road_id,label,source_url,evidence\n"
                    f"bengaluru-2023-11-22,train,v,e,dry,{recovery['source_url']},later\n")
    with pytest.raises(ValueError, match="Corridor"):
        intake(path, "v", {"e": 1}, events)
