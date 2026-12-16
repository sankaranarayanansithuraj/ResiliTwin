from itertools import combinations

from .simulation import simulate


def evaluate_portfolios(dataset, scenario, budget_inr, candidate_ids=None):
    if type(budget_inr) is not int or budget_inr < 0:
        raise ValueError("Budget must be a nonnegative whole INR amount")
    catalog = {item["id"]: item for item in dataset["interventions"]}
    candidates = tuple(sorted(catalog if candidate_ids is None else candidate_ids))
    if len(set(candidates)) != len(candidates) or set(candidates) - catalog.keys():
        raise ValueError("Candidate IDs must be unique and known")
    if any(type(catalog[i]["cost_inr"]) is not int or catalog[i]["cost_inr"] < 0
           for i in candidates):
        raise ValueError("Candidate costs must be nonnegative whole INR amounts")

    evaluated = {}
    for size in range(len(candidates) + 1):
        for ids in combinations(candidates, size):
            cost = sum(catalog[i]["cost_inr"] for i in ids)
            excluded = any(set(catalog[i].get("exclusions", [])) & set(ids) for i in ids)
            fields = [(change["target_id"], change["field"]) for i in ids
                      for change in catalog[i]["changes"]]
            if cost > budget_inr or excluded or len(fields) != len(set(fields)):
                continue
            result = simulate(dataset, scenario, ids)
            access = result["summary"]["accessibility_percent"]
            evaluated[ids] = (access, cost, result)

    return evaluated


def best_ids(evaluated, budget):
    feasible = (ids for ids, entry in evaluated.items() if entry[1] <= budget)
    return min(feasible, key=lambda ids: (-evaluated[ids][0], evaluated[ids][1], ids))


def optimize(dataset, scenario, budget_inr, candidate_ids=None):
    evaluated = evaluate_portfolios(dataset, scenario, budget_inr, candidate_ids)
    candidates = sorted({item for ids in evaluated for item in ids})
    exact = best_ids(evaluated, budget_inr)
    greedy = ()
    while True:
        choices = []
        for candidate in candidates:
            if candidate in greedy:
                continue
            ids = tuple(sorted((*greedy, candidate)))
            if ids not in evaluated:
                continue
            access, cost, _ = evaluated[ids]
            current_access, current_cost, _ = evaluated[greedy]
            gain, added_cost = access - current_access, cost - current_cost
            if gain > 0:
                ratio = gain / added_cost if added_cost else float("inf")
                choices.append((-ratio, -gain, added_cost, ids))
        if not choices:
            break
        greedy = min(choices)[-1]

    def portfolio(ids):
        access, cost, result = evaluated[ids]
        return {"selected_interventions": list(ids), "accessibility_percent": access,
                "total_cost_inr": cost, "remaining_budget_inr": budget_inr - cost,
                "simulation": result}

    no_action = portfolio(())
    exact_result = portfolio(exact)
    improvement = exact_result["accessibility_percent"] - no_action["accessibility_percent"]
    return {"selected_interventions": list(exact),
            "total_cost_inr": exact_result["total_cost_inr"],
            "remaining_budget_inr": exact_result["remaining_budget_inr"],
            "baseline_accessibility": no_action["accessibility_percent"],
            "optimized_accessibility": exact_result["accessibility_percent"],
            "improvement_pp": improvement,
            "evaluated_portfolios": len(evaluated),
            "no_action": no_action,
            "greedy_comparison": portfolio(greedy),
            "exact": exact_result}
