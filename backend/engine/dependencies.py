import networkx as nx


def evaluate_assets(assets, storm_severity):
    """Resolve upstream states first. Each dependency edge points downstream."""
    items = {asset["id"]: asset for asset in assets}
    graph = nx.DiGraph()
    graph.add_nodes_from(items)
    for asset_id, asset in items.items():
        for upstream_id in asset.get("upstream_ids", []):
            if upstream_id not in items:
                raise ValueError(f"Unknown upstream asset: {upstream_id}")
            graph.add_edge(upstream_id, asset_id)
    if not nx.is_directed_acyclic_graph(graph):
        raise ValueError("Asset dependency graph contains a cycle")

    states = {}
    events = []
    for asset_id in nx.lexicographical_topological_sort(graph):
        asset = items[asset_id]
        upstream = asset.get("upstream_ids", [])
        rule = asset.get("dependency_rule", "ANY")
        if rule not in {"ANY", "ALL"}:
            raise ValueError(f"Unknown dependency rule for {asset_id}: {rule}")
        failed_inputs = [item for item in upstream if states[item] != "operational"]
        dependency_failed = bool(upstream) and (
            bool(failed_inputs) if rule == "ALL" else len(failed_inputs) == len(upstream)
        )
        cutoff = asset.get("storm_threshold")
        storm_failed = cutoff is not None and storm_severity >= cutoff
        status = "operational"
        if not asset.get("baseline_operational", True):
            status = "baseline_unavailable"
        elif not asset.get("backup", False):
            if storm_failed:
                status = "direct_failure"
                events.append({"asset_id": asset_id, "cause_ids": ["storm"],
                               "reason": "Storm severity reached the asset threshold."})
            elif dependency_failed:
                status = "cascading_failure"
                events.append({"asset_id": asset_id, "cause_ids": failed_inputs,
                               "reason": f"{rule} supply requirement failed."})
        states[asset_id] = status
    return states, events
