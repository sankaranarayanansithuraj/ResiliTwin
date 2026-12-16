export type AssetStatus =
  | 'operational'
  | 'direct_failure'
  | 'cascading_failure'
  | 'baseline_unavailable'

export type ZoneAccessStatus = 'timely' | 'delayed' | 'disconnected'

export type DataMode = 'fixture' | 'live'

export type HazardFocus = 'combined' | 'flood' | 'storm'

export interface LineStringGeometry {
  type: 'LineString'
  coordinates: [number, number][]
}

export interface PointGeometry {
  type: 'Point'
  coordinates: [number, number]
}

export interface GeoFeature<G, P> {
  type: 'Feature'
  id: string
  geometry: G
  properties: P
}

export interface GeoFeatureCollection<G, P> {
  type: 'FeatureCollection'
  features: GeoFeature<G, P>[]
}

export interface RoadGeoProperties {
  id: string
  source: string
  from_node: string
  to_node: string
  parallel_key: string
  length_m: number
  speed_kmh: number
  travel_min: number
  exposure: number | null
  tolerance: number | null
}

export interface ZoneGeoProperties {
  id: string
  source: string
  road_node: string
  weight: number
  weight_basis: string
  baseline_connected: boolean
}

export interface FacilityGeoProperties {
  id: string
  source: string
  road_node: string
  backup: boolean
  supply_ids: string[]
  service_assumption: string
  name: string
  snap_m: number
  facility_source?: string
}

export interface MapResponse {
  roads: GeoFeatureCollection<LineStringGeometry, RoadGeoProperties>
  zones: GeoFeatureCollection<PointGeometry, ZoneGeoProperties>
  facilities: GeoFeatureCollection<PointGeometry, FacilityGeoProperties>
  dataset_version: string
  warnings: string[]
}

export interface NetworkRoad {
  id: string
  source: string
  from_node: string
  to_node: string
  parallel_key: string
  length_m: number
  speed_kmh: number
  travel_min: number
  exposure: number | null
  tolerance: number | null
  pump_id?: string
}

export interface NetworkZone {
  id: string
  source: string
  road_node: string
  weight: number
  weight_basis: string
  baseline_connected: boolean
}

export interface NetworkFacility {
  id: string
  source: string
  road_node: string
  backup: boolean
  supply_ids: string[]
  service_assumption: string
  name: string
  snap_m: number
  facility_source?: string
}

export interface SupplyAsset {
  center?: [number, number] | null
  id: string
  kind: 'supply'
  storm_threshold: number
  source: string
}

export interface PumpAsset {
  id: string
  kind: 'pump'
  upstream_ids: string[]
  dependency_rule: string
  protection: number
  protected_edge_ids: string[]
  center?: [number, number] | null
  source: string
}

export type NetworkAsset = SupplyAsset | PumpAsset

export interface InterventionChange {
  target_id: string
  field: string
  value: boolean | number | string
}

export interface Intervention {
  id: string
  cost_inr: number
  assumption_source: string
  changes: InterventionChange[]
}

export interface NetworkResponse {
  dataset_version: string
  roads: NetworkRoad[]
  zones: NetworkZone[]
  facilities: NetworkFacility[]
  assets: NetworkAsset[]
  interventions: Intervention[]
  warnings: string[]
}

export interface SimulationInputSnapshot {
  flood_severity: number
  storm_severity: number
  access_threshold_min: number
  selected_ids?: string[]
  scenario_id?: string
}

export interface CascadeEvent {
  asset_id: string
  cause_ids: string[]
  reason: string
  step: number
}

export interface ZoneAccessibility {
  zone_id: string
  facility_id: string | null
  travel_min: number | null
  path_edge_ids: string[]
  status: ZoneAccessStatus
}

export interface SimulationSummary {
  accessibility_percent: number
  timely_zones: string[]
  delayed_zones: string[]
  disconnected_zones: string[]
  median_reachable_min: number | null
  direct_failures: number
  cascading_failures: number
}

export interface SimulationResponse {
  scenario_id: string
  input_snapshot: SimulationInputSnapshot
  dataset_version: string
  selected_interventions: string[]
  asset_states: Record<string, AssetStatus>
  failed_assets: string[]
  closed_road_ids: string[]
  facility_states: Record<string, AssetStatus>
  cascade_events: CascadeEvent[]
  road_stress: Record<string, number>
  zone_accessibility: ZoneAccessibility[]
  summary: SimulationSummary
  warnings?: string[]
  model_version?: string
}

export interface OptimizationRequest {
  flood_severity: number
  storm_severity: number
  access_threshold_min: number
  budget_inr: number
}

export interface SimulationRequest {
  flood_severity: number
  storm_severity: number
  access_threshold_min: number
  selected_ids: string[]
}

export interface OptimizationPortfolioResult {
  selected_interventions: string[]
  accessibility_percent: number
  total_cost_inr: number
  remaining_budget_inr: number
  simulation: SimulationResponse
}

export interface OptimizationResponse {
  selected_interventions: string[]
  total_cost_inr: number
  remaining_budget_inr: number
  baseline_accessibility: number
  optimized_accessibility: number
  improvement_pp: number
  evaluated_portfolios: number
  no_action: OptimizationPortfolioResult
  greedy_comparison: OptimizationPortfolioResult
  exact: OptimizationPortfolioResult
  dataset_version: string
  warnings: string[]
  input_snapshot: {
    flood_severity: number
    storm_severity: number
    access_threshold_min: number
    budget_inr: number
  }
  model_version: string
}

export type SelectableAssetKind = 'road' | 'zone' | 'facility' | 'pump' | 'supply'

export interface SelectedAssetRef {
  kind: SelectableAssetKind
  id: string
}

export interface LayerVisibility {
  roads: boolean
  zones: boolean
  facilities: boolean
  pumps: boolean
}

export interface DatasetVersionStatus {
  mapVersion: string
  networkVersion: string
  baselineVersion: string | null
  isCompatible: boolean
  baselineCompatible: boolean
  note: string | null
}
