import pytest
from scripts.calibrate_flood import calibrate, read_labels


def test_missing_labels_abstain():
    assert calibrate([], {})["selected"] is None


def test_train_selection_does_not_change_after_holdout_flip():
    screen = {"a": (50, -2), "b": (120, -2), "c": (50, -2), "d": (120, -2)}
    train = [("train", "flooded", "a"), ("train", "dry", "b")]
    result = calibrate(train + [("holdout", "dry", "c"), ("holdout", "flooded", "d")], screen)
    assert result["selected"]["radius_m"] == 50
    assert result["selected"]["height_below_m"] == -1
    assert result["holdout"]["balanced_accuracy"] == 0


def test_event_leakage_and_reverse_dedup(tmp_path):
    p = tmp_path / "labels.csv"
    header = "event_id,split,dataset_version,road_id,label,source_url,evidence\n"
    a = "event,train,v,a,flooded,https://example.org,review\n"
    b = "event,train,v,b,flooded,https://example.org,review\n"
    p.write_text(header + a + b)
    assert len(read_labels(p, "v", {"a": 1, "b": 1})) == 1
    p.write_text(header + a + b.replace("train", "holdout"))
    with pytest.raises(ValueError, match="both splits"):
        read_labels(p, "v", {"a": 1, "b": 1})
