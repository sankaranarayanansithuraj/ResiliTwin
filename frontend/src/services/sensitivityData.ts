import source from '../../../data/processed/sensitivity.json'

// scripts/sensitivity.py fixes the original portfolio at 15 minutes and 0.50.
// These are model settings, independent of the workspace's current controls.
export const thresholds = [5, 10, 15] as const
export const protections = [0.4, 0.5, 0.6] as const
export const referenceKey = '15/0.5'
const documentedVersion = 'bellandur-ed-v1-stress-v1'

export interface SensitivityRow {
  minutes: number
  protection: number
  no_action: number
  greedy: number
  original_plan: number
  best: number
  gap_pp: number
  selected: string[]
  cost_inr: number
}

export interface SensitivityExperiment {
  dataset_version: string
  budget_inr: number
  flood_severity: number
  storm_severity: number
  rows: SensitivityRow[]
  warnings: string[]
}

export type SensitivityResult =
  | { error: string }
  | {
      experiment: SensitivityExperiment
      cases: ReadonlyMap<string, SensitivityRow>
      reference: SensitivityRow
      retained: number
    }

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function percent(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100
}

function validRow(row: unknown, budget: number): row is SensitivityRow {
  if (!record(row) || !thresholds.some(t => t === row.minutes) ||
      !protections.some(p => p === row.protection)) return false
  const { no_action, greedy, original_plan, best, gap_pp, selected, cost_inr } = row
  if (!percent(no_action) || !percent(greedy) || !percent(original_plan) ||
      !percent(best) || !percent(gap_pp)) return false
  // Check the reported gap without replacing the engine's result.
  return Math.abs(best - original_plan - gap_pp) < 1e-8 &&
    best >= Math.max(no_action, greedy, original_plan) &&
    typeof cost_inr === 'number' && Number.isSafeInteger(cost_inr) &&
    cost_inr >= 0 && cost_inr <= budget &&
    Array.isArray(selected) && selected.every(id => typeof id === 'string' && id.trim()) &&
    new Set(selected).size === selected.length && (selected.length > 0 || cost_inr === 0)
}

export function sameSelection(a: SensitivityRow, b: SensitivityRow): boolean {
  return a.selected.length === b.selected.length && a.selected.every(id => b.selected.includes(id))
}

export function readSensitivity(data: unknown, networkVersion?: string | null): SensitivityResult {
  if (!record(data) || data.dataset_version !== documentedVersion) {
    return { error: 'The bundled sensitivity dataset is missing or has an unsupported version.' }
  }
  if (networkVersion != null && networkVersion !== data.dataset_version) {
    return { error: `These experiments use ${data.dataset_version}. The active network (${networkVersion || 'unknown'}) does not match.` }
  }
  const { rows, warnings, budget_inr, flood_severity, storm_severity } = data
  if (budget_inr !== 2500000 || flood_severity !== 1 || storm_severity !== 1 ||
      !Array.isArray(warnings) || !warnings.every(w => typeof w === 'string') ||
      !Array.isArray(rows) || rows.length !== thresholds.length * protections.length) {
    return { error: 'The documented experiment inputs or nine results are incomplete or invalid.' }
  }
  const cases = new Map<string, SensitivityRow>()
  for (const row of rows) {
    if (!validRow(row, budget_inr)) return { error: 'A sensitivity result is missing or inconsistent.' }
    const key = `${row.minutes}/${row.protection}`
    if (cases.has(key)) return { error: 'Duplicate experiment settings prevent a complete comparison.' }
    cases.set(key, row)
  }
  const reference = cases.get(referenceKey)
  if (!reference) return { error: 'The original investment configuration is unavailable.' }
  const experiment = {
    dataset_version: data.dataset_version, budget_inr, flood_severity, storm_severity,
    warnings, rows: Array.from(cases.values()),
  }
  const retained = experiment.rows.filter(row => sameSelection(row, reference)).length
  return { experiment, cases, reference, retained }
}

export function getSensitivity(networkVersion?: string | null): SensitivityResult {
  return readSensitivity(source, networkVersion)
}
