import json
from pathlib import Path

from scripts.sensitivity import sweep


def test_sensitivity():
    data = json.loads((Path(__file__).parent / "fixtures/fixture.json").read_text())
    original = json.dumps(data)
    rows = sweep(data)
    assert len(rows) == 9
    assert rows[0]["best"] == 100
    assert rows[1]["best"] < 100
    assert rows[3]["best"] == 0
    assert all(row["gap_pp"] >= 0 for row in rows)
    assert json.dumps(data) == original
