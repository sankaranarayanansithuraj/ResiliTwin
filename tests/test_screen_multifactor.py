import pytest
from scripts.screen_multifactor import classify


def check(**changes):
    row = dict(relative_150m_m="-0.1", surface_slope_deg="3", single_cell="0",
               lake_m="", drain_ditch_m="", channel_m="")
    return classify({**row, **changes})


def test_missing_and_zero():
    assert not check()["expanded"]
    assert check(drain_ditch_m="0")["expanded"]


def test_limits():
    assert check(channel_m="100")["gentle_subset"]
    assert not check(lake_m="100", relative_150m_m="0")["expanded"]
    assert not check(lake_m="100.1")["near_lake"]


def test_slope_separate():
    flags = check(lake_m="35", surface_slope_deg="4")
    assert flags["lake_rule"] and flags["expanded"] and not flags["gentle_subset"]


@pytest.mark.parametrize("bad", [{"channel_m":"nan"}, {"lake_m":"-1"},
                                 {"relative_150m_m":"inf"}, {"surface_slope_deg":"91"}])
def test_invalid(bad):
    with pytest.raises(ValueError):
        check(**bad)


def test_leads_never_score():
    assert check(unverified_event_leads="event") == check()
