from scripts.match_flood_roads import ways,candidates,RAMP

def test_way_variants():
    assert ways("1")==ways(1)=={"1"}
    assert ways("[1, 2]")==ways([1,2])=={"1","2"}

def test_partial_and_exact_name():
    ctx=[dict(id="way/1",properties=dict(name="Outer Ring Road")),dict(id="way/2",properties=dict(name="Inner Ring Road"))]
    roads=[dict(id="a",properties=dict(osm_way="[1,2]")),dict(id="b",properties=dict(osm_way="2"))]
    assert list(candidates(roads,ctx,RAMP))==[dict(road_id="a",matched_ways=["1"],partial_way_match=True)]
