def build_report(comparison):
    before = comparison["no_action"]["simulation"]["summary"]
    after = comparison["exact"]["simulation"]["summary"]
    restored = [zone for zone in after["timely_zones"] if zone not in before["timely_zones"]]
    gain = comparison["improvement_pp"]
    cost = comparison["total_cost_inr"]
    return {
        "newly_timely_zone_ids": restored,
        "underserved_zone_ids": after["delayed_zones"] + after["disconnected_zones"],
        "cost_inr_per_point_restored": cost / gain if gain > 0 else None,
        "explanation": (
            f"Timely access changes from {comparison['baseline_accessibility']:.2f}% "
            f"to {comparison['optimized_accessibility']:.2f}% "
            f"({gain:.2f} percentage points) at INR {cost:,}."
        ),
    }
