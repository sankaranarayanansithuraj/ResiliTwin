from scripts.check_bellandur_site import CENTER, ROOT, compare, distance, export, local
import pytest
import json


def test_mid_segment():
    assert distance([(-100,50),(100,50)]) == 50
    assert distance([(3,4),(3,4)]) == 5
    assert distance([(3,4),(5,4)]) == 5


def test_local_origin():
    assert local(CENTER) == (0,0)
    assert 108 < local((CENTER[0]+0.001,CENTER[1]))[0] < 109
    with pytest.raises(ValueError):
        distance([])


def test_reference_overlap():
    report,hits=compare()
    assert report["directed_edges"]==11 and report["distinct_geometries"]==9
    assert report["overlap"]=={"lake_rule":0,"expanded":4,"gentle_subset":4}
    assert hits[0]["distance_m"]==pytest.approx(7.109,abs=.002)
    assert all(r["distance_m"]<=50 and "label" not in r for r in hits)


def test_export(tmp_path):
    out=tmp_path/"result"
    export(ROOT,out)
    data=json.loads((out/"site.geojson").read_text())
    assert len(data["features"])==12
    assert data["features"][0]["geometry"]["type"]=="Point"
    with pytest.raises(FileExistsError):
        export(ROOT,out)
