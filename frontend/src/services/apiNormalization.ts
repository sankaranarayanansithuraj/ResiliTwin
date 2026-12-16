import type {
  AnyOptimizationResponse,
  AssetStatus,
  GenericOptimizationResponse,
  Intervention,
  InterventionsResponse,
  MapResponse,
  NetworkAsset,
  NetworkFacility,
  NetworkResponse,
  NetworkRoad,
  NetworkZone,
  OptimizationResponse,
  RawAssetState,
  SimulationResponse,
  SyntheticNetworkResponse,
  ZoneAccessStatus,
} from '../types/contracts'

const HAZARD_CAUSE_IDS = new Set(['flood', 'storm'])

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

function classifyFailureKind(
  sim: SimulationResponse,
  assetId: string,
): 'direct_failure' | 'cascading_failure' {
  const event = sim.cascade_events?.find((e) => e.asset_id === assetId)
  if (
    event &&
    event.cause_ids.some((cause) => !HAZARD_CAUSE_IDS.has(cause))
  ) {
    return 'cascading_failure'
  }
  return 'direct_failure'
}

/**
 * Normalize both Bellandur asset states (`operational | direct_failure | cascading_failure | baseline_unavailable`)
 * and synthetic engine states (`open | closed | failed | available | unavailable`).
 */
export function resolveAssetStatus(
  sim: SimulationResponse | null | undefined,
  assetId: string,
): AssetStatus {
  if (!sim) return 'baseline_unavailable'
  const raw: RawAssetState | undefined =
    sim.asset_states?.[assetId] ?? sim.facility_states?.[assetId]

  if (
    raw === 'operational' ||
    raw === 'open' ||
    raw === 'available'
  ) {
    return 'operational'
  }
  if (
    raw === 'direct_failure' ||
    raw === 'cascading_failure' ||
    raw === 'baseline_unavailable'
  ) {
    return raw
  }
  if (raw === 'failed' || raw === 'closed' || raw === 'unavailable') {
    return classifyFailureKind(sim, assetId)
  }

  if (
    sim.closed_road_ids?.includes(assetId) ||
    sim.failed_assets?.includes(assetId)
  ) {
    return classifyFailureKind(sim, assetId)
  }

  return 'baseline_unavailable'
}

/**
 * Normalize a synthetic or Bellandur simulation response into canonical frontend shape
 * without fabricating zone ID arrays from integer summary counts.
 */
export function normalizeSimulationResponse(
  raw: SimulationResponse,
): SimulationResponse {
  const asset_states: Record<string, AssetStatus> = {}
  for (const id of Object.keys(raw.asset_states ?? {})) {
    asset_states[id] = resolveAssetStatus(raw, id)
  }

  const facility_states: Record<string, AssetStatus> = {}
  for (const id of Object.keys(raw.facility_states ?? {})) {
    facility_states[id] = resolveAssetStatus(raw, id)
  }

  const selected_interventions = Array.isArray(raw.selected_interventions)
    ? raw.selected_interventions
    : Array.isArray(raw.input_snapshot?.selected_ids)
      ? raw.input_snapshot.selected_ids
      : []

  return {
    ...raw,
    selected_interventions,
    asset_states,
    facility_states,
  }
}

/**
 * Convert the synthetic `/api/network` + `/api/interventions` payloads into
 * normalized `MapResponse` and `NetworkResponse` structures compatible with
 * workspace indexing, without modifying or mixing Bellandur data.
 */
export function normalizeSyntheticDataset(
  syntheticNet: SyntheticNetworkResponse,
  interventionsResp: InterventionsResponse,
): { map: MapResponse; network: NetworkResponse } {
  const pumpByRoadId = new Map<string, string>()
  for (const asset of syntheticNet.assets) {
    if (asset.kind === 'pump') {
      for (const edgeId of asset.protected_edge_ids ?? []) {
        pumpByRoadId.set(edgeId, asset.id)
      }
    }
  }

  const map: MapResponse = {
    roads: {
      type: 'FeatureCollection',
      features: syntheticNet.roads.features.map((feature) => ({
        ...feature,
        id: String(feature.id),
        properties: {
          ...feature.properties,
          id: String(feature.properties.id ?? feature.id),
          pump_id:
            feature.properties.pump_id ??
            pumpByRoadId.get(String(feature.id)) ??
            null,
        },
      })),
    },
    zones: {
      type: 'FeatureCollection',
      features: syntheticNet.zones.features.map((feature) => ({
        ...feature,
        id: String(feature.id),
        properties: {
          ...feature.properties,
          id: String(feature.properties.id ?? feature.id),
          baseline_connected: feature.properties.baseline_connected ?? true,
        },
      })),
    },
    facilities: {
      type: 'FeatureCollection',
      features: syntheticNet.facilities.features.map((feature) => ({
        ...feature,
        id: String(feature.id),
        properties: {
          ...feature.properties,
          id: String(feature.properties.id ?? feature.id),
          name: feature.properties.name ?? String(feature.id),
          simulation_eligible: feature.properties.simulation_eligible ?? true,
        },
      })),
    },
    dataset_version: syntheticNet.dataset_version,
    warnings: Array.from(
      new Set([
        ...(syntheticNet.warnings ?? []),
        ...(interventionsResp.warnings ?? []),
      ]),
    ),
  }

  const roads: NetworkRoad[] = map.roads.features.map((f) => ({
    id: f.properties.id,
    source: f.properties.source,
    from_node: f.properties.from_node,
    to_node: f.properties.to_node,
    parallel_key: String(f.properties.parallel_key ?? '0'),
    osm_way: f.properties.osm_way,
    length_m: f.properties.length_m,
    speed_kmh: f.properties.speed_kmh,
    travel_min: f.properties.travel_min,
    exposure: f.properties.exposure,
    tolerance: f.properties.tolerance,
    pump_id: f.properties.pump_id ?? undefined,
    hazard_source: f.properties.hazard_source,
  }))

  const zones: NetworkZone[] = map.zones.features.map((f) => ({
    id: f.properties.id,
    source: f.properties.source,
    road_node: f.properties.road_node,
    weight: f.properties.weight,
    weight_basis: f.properties.weight_basis,
    baseline_connected: f.properties.baseline_connected ?? true,
  }))

  const facilities: NetworkFacility[] = map.facilities.features.map((f) => ({
    id: f.properties.id,
    source: f.properties.source,
    road_node: f.properties.road_node,
    backup: f.properties.backup,
    supply_ids: f.properties.supply_ids,
    service_assumption: f.properties.service_assumption,
    name: f.properties.name ?? f.properties.id,
    simulation_eligible: f.properties.simulation_eligible ?? true,
  }))

  const assets: NetworkAsset[] = syntheticNet.assets.map((asset) => {
    if (asset.kind === 'pump') {
      return {
        id: asset.id,
        kind: 'pump',
        upstream_ids: asset.upstream_ids ?? [],
        dependency_rule: asset.dependency_rule ?? 'all',
        protection: asset.protection ?? 0,
        protected_edge_ids: asset.protected_edge_ids ?? [],
        exposure: asset.exposure,
        center: asset.center,
        geometry: asset.geometry,
        source: asset.source,
      }
    }
    return {
      id: asset.id,
      kind: 'supply',
      storm_threshold: asset.storm_threshold,
      exposure: asset.exposure,
      protection: asset.protection,
      dependency_rule: asset.dependency_rule,
      upstream_ids: asset.upstream_ids ?? [],
      protected_edge_ids: asset.protected_edge_ids ?? [],
      center: asset.center,
      geometry: asset.geometry,
      source: asset.source,
    }
  })

  const interventions: Intervention[] = interventionsResp.options.map((opt) => ({
    id: opt.id,
    name: opt.name,
    cost_inr: opt.cost_inr,
    assumption_source: opt.assumption_source,
    exclusions: opt.exclusions ?? [],
    changes: opt.target_ids.flatMap((targetId) =>
      Object.entries(opt.parameter_changes).map(([field, value]) => ({
        target_id: targetId,
        field,
        value,
      })),
    ),
  }))

  const network: NetworkResponse = {
    dataset_version: syntheticNet.dataset_version,
    roads,
    zones,
    facilities,
    assets,
    interventions,
    warnings: map.warnings,
  }

  return { map, network }
}
