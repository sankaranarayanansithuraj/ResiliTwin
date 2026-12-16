import type {
  AnyOptimizationResponse,
  GenericOptimizationResponse,
  OptimizationResponse,
  SimulationResponse,
  ZoneAccessStatus,
} from '../types/contracts'

/**
 * Normalize summary zone counts across both Bellandur array responses (`string[]`)
 * and synthetic engine integer responses (`number`).
 * Preserves valid 0 counts; rejects negative, fractional, NaN, or non-finite values as null.
 */
export function normalizeZoneCount(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) && Number.isInteger(value) && value >= 0
      ? value
      : null
  }
  if (Array.isArray(value)) {
    return value.every((id) => typeof id === 'string') ? value.length : null
  }
  return null
}

/**
 * Extract validated zone ID arrays when provided by Bellandur responses.
 * Never manufactures synthetic zone IDs from integer summary counts.
 */
export function normalizeZoneIds(value: unknown): readonly string[] | null {
  if (!Array.isArray(value)) return null
  return value.every((id) => typeof id === 'string') ? value : null
}

/**
 * Determine a single zone's accessibility status using actual `zone_accessibility`
 * records first, falling back only to validated ID arrays in `summary`.
 * Returns null if only aggregate integer counts exist without membership data.
 */
export function resolveZoneStatusFromSimulation(
  sim: SimulationResponse | null | undefined,
  zoneId: string,
): ZoneAccessStatus | null {
  if (!sim) return null
  if (Array.isArray(sim.zone_accessibility)) {
    const match = sim.zone_accessibility.find((z) => z.zone_id === zoneId)
    if (match) return match.status
  }
  const timelyIds = normalizeZoneIds(sim.summary?.timely_zones)
  if (timelyIds?.includes(zoneId)) return 'timely'
  const delayedIds = normalizeZoneIds(sim.summary?.delayed_zones)
  if (delayedIds?.includes(zoneId)) return 'delayed'
  const disconnectedIds = normalizeZoneIds(sim.summary?.disconnected_zones)
  if (disconnectedIds?.includes(zoneId)) return 'disconnected'
  return null
}

export function isZoneTimelyInSimulation(
  sim: SimulationResponse | null | undefined,
  zoneId: string,
): boolean | null {
  const status = resolveZoneStatusFromSimulation(sim, zoneId)
  if (status === null) return null
  return status === 'timely'
}

export function normalizeNonNegativeFinite(
  value: unknown,
  maximum = Infinity,
): number | null {
  return typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= maximum
    ? value
    : null
}

export function isBellandurOptimizationResponse(
  plan: AnyOptimizationResponse | null | undefined,
): plan is OptimizationResponse {
  if (!plan || typeof plan !== 'object') return false
  const candidate = plan as Partial<OptimizationResponse>
  return Boolean(
    candidate.no_action?.simulation &&
      candidate.greedy_comparison?.simulation &&
      candidate.exact?.simulation,
  )
}

export function isGenericOptimizationResponse(
  plan: AnyOptimizationResponse | null | undefined,
): plan is GenericOptimizationResponse {
  if (!plan || typeof plan !== 'object') return false
  return !isBellandurOptimizationResponse(plan)
}
