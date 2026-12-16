from copy import deepcopy


def apply_interventions(dataset, intervention_ids):
    """Apply fixture changes to fresh data. Output depends only on the selected IDs."""
    ids = tuple(sorted(intervention_ids))
    if len(ids) != len(set(ids)):
        raise ValueError("Duplicate intervention ID")
    state = deepcopy(dataset)
    catalog = {item["id"]: item for item in state["interventions"]}
    if set(ids) - catalog.keys():
        raise ValueError(f"Unknown intervention IDs: {sorted(set(ids) - catalog.keys())}")
    targets = {item["id"]: item for group in ("assets", "roads", "facilities")
               for item in state[group]}
    fields = set()
    for intervention_id in ids:
        intervention = catalog[intervention_id]
        if set(intervention.get("exclusions", [])) & set(ids):
            raise ValueError(f"Incompatible intervention: {intervention_id}")
        for change in intervention["changes"]:
            key = change["target_id"], change["field"]
            if key in fields:
                raise ValueError(f"Multiple interventions write the same field: {key}")
            targets[key[0]][key[1]] = change["value"]
            fields.add(key)
    return state
