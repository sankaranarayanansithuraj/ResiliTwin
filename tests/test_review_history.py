from scripts.review_history import build

def test_history_map():
    d=build()
    assert len(d["roads"])==3421 and d["landmarks"]
    assert all(set(e["ids"])<=set(d["roads"]) for e in d["events"])
    assert all("label" not in e for e in d["events"])
    assert any(e["date"]=="2022-09-08" and e["event_id"]=="bengaluru-2022-09-05" for e in d["events"])
