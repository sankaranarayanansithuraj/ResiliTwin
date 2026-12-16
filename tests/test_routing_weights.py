import pytest

from backend.engine.routing import route_zones


@pytest.mark.parametrize("weight", [-1, float("nan"), float("inf")])
def test_invalid_open_edge_weight(weight):
    road = dict(id="r", from_node="a", to_node="b", travel_min=weight)
    zone = dict(id="z", road_node="a")
    facility = dict(id="h", road_node="b")
    with pytest.raises(ValueError, match="travel_min"):
        route_zones([road], [zone], [facility], {"r": "operational", "h": "operational"}, 15)
