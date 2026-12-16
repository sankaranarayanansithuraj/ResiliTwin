import {
  isBellandurOptimizationResponse,
  normalizeNonNegativeFinite,
  normalizeZoneCount,
  normalizeZoneIds,
} from '../services/apiNormalization'
import type {
  AnyOptimizationResponse,
  GenericOptimizationResponse,
  Intervention,
  OptimizationPortfolioResult,
} from '../types/contracts'

export type PortfolioKey = 'no_action' | 'greedy_comparison' | 'exact'

export interface InvestmentItem {
  id: string
  name: string
  cost: number | null
}

export interface PortfolioSummary {
  key: PortfolioKey
  label: string
  access: number | null
  improvement: number | null
  timely: number | null
  delayed: number | null
  disconnected: number | null
  regained: number | null
  lost: number | null
  median: number | null
  direct: number | null
  cascading: number | null
  closed: number | null
  spent: number | null
  remaining: number | null
  investments: InvestmentItem[] | null
}

export type PortfolioAnalysis =
  | { error: string }
  | { portfolios: PortfolioSummary[]; explanation: string }

const labels = {
  no_action: 'No action',
  greedy_comparison: 'Greedy',
  exact: 'Exact',
} as const

const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})
const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 })

function value(n: unknown, maximum = Infinity): number | null {
  return normalizeNonNegativeFinite(n, maximum)
}

export function formatInvestment(cost: number | null, compact = true): string {
  if (cost === null || value(cost) === null) return 'Unavailable'
  if (compact && cost >= 100000 && cost % 1000 === 0) {
    return `₹${number.format(cost / 100000)}L`
  }
  return rupees.format(cost)
}

export function formatPoints(delta: number | null): string {
  if (delta === null || !Number.isFinite(delta)) return 'Unavailable'
  return `${delta > 0 ? '+' : ''}${number.format(delta)} pp`
}

function investment(id: string, meta?: Intervention): InvestmentItem {
  const changes = meta?.changes
  const names = Array.isArray(changes)
    ? changes
        .map((change) => {
          const target = change?.target_id
          if (!target) return null
          const name = target.replace(/^pump-(\d+)$/, 'Pump $1')
          if (change.field === 'backup' && change.value === true) {
            return `Backup power for ${name}`
          }
          if (change.field === 'protection') {
            return `Protection setting for ${name} (${change.value})`
          }
          return `${name} · ${change.field} = ${change.value}`
        })
        .filter(Boolean)
    : []
  return { id, name: names.join(' · ') || id, cost: value(meta?.cost_inr) }
}

function difference(
  after: readonly string[] | null,
  before: readonly string[] | null,
): number | null {
  if (!after || !before) return null
  const previous = new Set(before)
  return after.filter((id) => !previous.has(id)).length
}

function summarize(
  key: PortfolioKey,
  result: OptimizationPortfolioResult,
  reference: OptimizationPortfolioResult,
  catalog: Map<string, Intervention>,
): PortfolioSummary {
  const sim = result.simulation
  const summary = sim.summary
  const access =
    value(result.accessibility_percent, 100) ??
    value(summary?.accessibility_percent, 100)
  const before =
    value(reference.accessibility_percent, 100) ??
    value(reference.simulation.summary?.accessibility_percent, 100)
  const timelyIds = normalizeZoneIds(summary?.timely_zones)
  const originalIds = normalizeZoneIds(reference.simulation.summary?.timely_zones)
  const selectedIds = normalizeZoneIds(result.selected_interventions)
  const closedIds = normalizeZoneIds(sim.closed_road_ids)
  return {
    key,
    label: labels[key],
    access,
    improvement: access !== null && before !== null ? access - before : null,
    timely: normalizeZoneCount(summary?.timely_zones),
    delayed: normalizeZoneCount(summary?.delayed_zones),
    disconnected: normalizeZoneCount(summary?.disconnected_zones),
    regained: difference(timelyIds, originalIds),
    lost: difference(originalIds, timelyIds),
    median: value(summary?.median_reachable_min),
    direct: normalizeZoneCount(summary?.direct_failures),
    cascading: normalizeZoneCount(summary?.cascading_failures),
    closed: closedIds?.length ?? null,
    spent: value(result.total_cost_inr),
    remaining: value(result.remaining_budget_inr),
    investments: selectedIds
      ? selectedIds.map((id) => investment(id, catalog.get(id)))
      : null,
  }
}

function analyzeGenericOptimization(
  plan: GenericOptimizationResponse,
  interventions: readonly Intervention[],
): PortfolioAnalysis {
  const input = plan.input_snapshot
  if (
    !plan.dataset_version ||
    !input ||
    value(input.flood_severity, 1) === null ||
    value(input.storm_severity, 1) === null ||
    !value(input.access_threshold_min)
  ) {
    return {
      error: 'Missing or invalid scenario details. Run optimization again.',
    }
  }
  const catalog = new Map(interventions.map((item) => [item.id, item]))
  const budget = value(input.budget_inr)
  const baselineAccess = value(plan.baseline_accessibility, 100)
  const greedyAccess = value(plan.greedy_comparison?.accessibility_percent, 100)
  const greedySpent = value(plan.greedy_comparison?.total_cost_inr)
  const exactAccess = value(plan.optimized_accessibility, 100)
  const exactSpent = value(plan.total_cost_inr)
  const exactRemaining =
    value(plan.remaining_budget_inr) ??
    (budget !== null && exactSpent !== null
      ? Math.max(0, budget - exactSpent)
      : null)

  const greedyIds = normalizeZoneIds(
    plan.greedy_comparison?.selected_interventions,
  )
  const exactIds = normalizeZoneIds(plan.selected_interventions)

  const noAction: PortfolioSummary = {
    key: 'no_action',
    label: labels.no_action,
    access: baselineAccess,
    improvement: baselineAccess !== null ? 0 : null,
    timely: null,
    delayed: null,
    disconnected: null,
    regained: null,
    lost: null,
    median: null,
    direct: null,
    cascading: null,
    closed: null,
    spent: 0,
    remaining: budget,
    investments: [],
  }
  const greedy: PortfolioSummary = {
    key: 'greedy_comparison',
    label: labels.greedy_comparison,
    access: greedyAccess,
    improvement:
      greedyAccess !== null && baselineAccess !== null
        ? greedyAccess - baselineAccess
        : null,
    timely: null,
    delayed: null,
    disconnected: null,
    regained: null,
    lost: null,
    median: null,
    direct: null,
    cascading: null,
    closed: null,
    spent: greedySpent,
    remaining:
      budget !== null && greedySpent !== null
        ? Math.max(0, budget - greedySpent)
        : null,
    investments: greedyIds
      ? greedyIds.map((id) => investment(id, catalog.get(id)))
      : null,
  }
  const exact: PortfolioSummary = {
    key: 'exact',
    label: labels.exact,
    access: exactAccess,
    improvement:
      exactAccess !== null && baselineAccess !== null
        ? exactAccess - baselineAccess
        : null,
    timely: null,
    delayed: null,
    disconnected: null,
    regained: null,
    lost: null,
    median: null,
    direct: null,
    cascading: null,
    closed: null,
    spent: exactSpent,
    remaining: exactRemaining,
    investments: exactIds
      ? exactIds.map((id) => investment(id, catalog.get(id)))
      : null,
  }

  return {
    portfolios: [noAction, greedy, exact],
    explanation: plan.explanation?.trim()
      ? `${plan.explanation} Detailed per-portfolio zone counts are unavailable in summarized responses.`
      : explain(noAction, greedy, exact),
  }
}

function explain(
  base: PortfolioSummary,
  greedy: PortfolioSummary,
  exact: PortfolioSummary,
) {
  const parts: string[] = []
  if (!exact.investments) parts.push('Exact selection unavailable.')
  else if (!exact.investments.length) {
    parts.push('The exact plan selects no interventions.')
  } else {
    parts.push(
      `The exact plan selects ${exact.investments.map((i) => i.name).join(' and ')}.`,
    )
  }
  if (base.access !== null && exact.access !== null) {
    parts.push(
      `Timely access is ${number.format(base.access)}% with no action and ${number.format(exact.access)}% with the exact plan (${formatPoints(exact.improvement)}).`,
    )
  } else parts.push('The change from no action is unavailable.')
  if (exact.regained !== null && exact.lost !== null) {
    parts.push(
      `${exact.regained} ${exact.regained === 1 ? 'origin regains' : 'origins regain'} timely access ${exact.lost ? `and ${exact.lost} ${exact.lost === 1 ? 'loses' : 'lose'} it` : 'with no losses'}.`,
    )
  }
  if (exact.disconnected !== null && exact.delayed !== null) {
    parts.push(
      `The exact plan leaves ${exact.disconnected} disconnected and ${exact.delayed} delayed.`,
    )
  }
  if (exact.closed !== null) {
    parts.push(
      `${exact.closed} ${exact.closed === 1 ? 'road remains' : 'roads remain'} closed.`,
    )
  }
  if (exact.access === null || greedy.access === null) {
    parts.push('Exact versus greedy access is unavailable.')
  } else {
    const gap = exact.access - greedy.access
    parts.push(
      gap === 0
        ? 'Exact and greedy tie on timely access.'
        : `Exact timely access is ${number.format(Math.abs(gap))} pp ${gap > 0 ? 'higher' : 'lower'} than greedy.`,
    )
  }
  return parts.join(' ')
}

export function analyzePortfolio(
  plan: AnyOptimizationResponse,
  interventions: readonly Intervention[],
): PortfolioAnalysis {
  if (!isBellandurOptimizationResponse(plan)) {
    return analyzeGenericOptimization(plan, interventions)
  }
  const input = plan.input_snapshot
  const keys = ['no_action', 'greedy_comparison', 'exact'] as const
  if (
    !plan.dataset_version ||
    !input ||
    value(input.flood_severity, 1) === null ||
    value(input.storm_severity, 1) === null ||
    !value(input.access_threshold_min)
  ) {
    return {
      error: 'Missing or invalid scenario details. Run optimization again.',
    }
  }
  for (const key of keys) {
    const sim = plan[key]?.simulation
    const snapshot = sim?.input_snapshot
    if (
      !snapshot ||
      sim.dataset_version !== plan.dataset_version ||
      snapshot.flood_severity !== input.flood_severity ||
      snapshot.storm_severity !== input.storm_severity ||
      snapshot.access_threshold_min !== input.access_threshold_min ||
      (sim.model_version && sim.model_version !== plan.model_version)
    ) {
      return {
        error: `Cannot verify matching conditions for ${labels[key]}. Run optimization again.`,
      }
    }
  }
  if (
    normalizeZoneIds(plan.no_action.selected_interventions)?.length !== 0 ||
    plan.no_action.simulation.selected_interventions?.length
  ) {
    return { error: 'The no-action reference could not be verified.' }
  }
  for (const key of keys) {
    const result = plan[key]
    const reported = value(result.accessibility_percent, 100)
    const simulated = value(result.simulation.summary?.accessibility_percent, 100)
    if (
      reported !== null &&
      simulated !== null &&
      Math.abs(reported - simulated) > 1e-8
    ) {
      return { error: `Conflicting timely access values for ${labels[key]}.` }
    }
  }
  const catalog = new Map(interventions.map((item) => [item.id, item]))
  const portfolios = keys.map((key) =>
    summarize(key, plan[key], plan.no_action, catalog),
  )
  return {
    portfolios,
    explanation: explain(portfolios[0], portfolios[1], portfolios[2]),
  }
}
