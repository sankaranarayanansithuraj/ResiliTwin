export type AssetStatus =
  | 'operational'
  | 'direct_failure'
  | 'cascading_failure'
  | 'baseline_unavailable'

export type RenderedAssetStatus = AssetStatus | 'restored'

export type ZoneAccessStatus = 'timely' | 'delayed' | 'disconnected'

export type DataMode = 'fixture' | 'synthetic' | 'live'

export type SyntheticScenarioId = 'baseline' | 'flood' | 'storm' | 'compound'

export type RawAssetState =
  | AssetStatus
  | 'open'
  | 'closed'
  | 'failed'
  | 'available'
  | 'unavailable'

export type DatasetProvenanceMode = 'synthetic_demo' | 'mixed_live'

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
  osm_way?: string
  length_m: number
  speed_kmh: number
  travel_min: number
  exposure: number | null
  tolerance: number | null
  pump_id?: string | null
  hazard_source?: string
}

export interface ZoneGeoProperties {
  id: string
  name?: string
  source: string
  road_node: string
  weight: number
  weight_basis: string
  baseline_connected?: boolean
}

export type FacilityCategory =
  | 'emergency_osm'
  | 'emergency_directory'
  | 'reference'

export interface FacilityGeoProperties {
  id: string
  source: string
  road_node: string
  backup?: boolean
  supply_ids?: string[]
  service_assumption: string
  name?: string
  snap_m?: number
  facility_source?: string
  service_source?: string
  point_method?: string
  category?: string
  facility_type?: string
  simulation_eligible?: boolean
  role?: string
  availability_assumed?: boolean
}

export interface UtilityGeoProperties {
  id: string
  kind: 'supply' | 'pump'
  source: string
}

export interface UncertaintyMetadata {
  mode: string
  assumed: string[]
  synthetic: string[]
  unknown: string[]
}

export interface ConnectivityAudit {
  node_count: number
  weak_components: number
  strong_components: number
  origins_reaching_facility: Record<string, number>
  unreachable_origins: string[]
  unnamed_facilities: string[]
}

export interface MapResponse {
  roads: GeoFeatureCollection<LineStringGeometry, RoadGeoProperties>
  zones: GeoFeatureCollection<PointGeometry, ZoneGeoProperties>
  facilities: GeoFeatureCollection<PointGeometry, FacilityGeoProperties>
  reference_facilities?: GeoFeatureCollection<PointGeometry, FacilityGeoProperties>
  utilities?: GeoFeatureCollection<PointGeometry, UtilityGeoProperties>
  core?: [number, number, number, number]
  buffer?: [number, number, number, number]
  dataset_version: string
  hospital_geometry?: string
  facility_source?: string
  uncertainty?: UncertaintyMetadata
  warnings: string[]
}

export interface NetworkRoad {
  id: string
  source: string
  from_node: string
  to_node: string
  parallel_key: string
  osm_way?: string
  length_m: number
  speed_kmh: number
  travel_min: number
  exposure: number | null
  tolerance: number | null
  pump_id?: string
  hazard_source?: string
}

export interface NetworkZone {
  id: string
  source: string
  road_node: string
  weight: number
  weight_basis: string
  baseline_connected?: boolean
}

export interface NetworkFacility {
  id: string
  source: string
  road_node: string
  backup?: boolean
  supply_ids?: string[]
  service_assumption: string
  name?: string
  snap_m?: number
  facility_source?: string
  service_source?: string
  point_method?: string
  category?: string
  facility_type?: string
  simulation_eligible?: boolean
  role?: string
  availability_assumed?: boolean
}

export interface SupplyAsset {
  center?: [number, number] | null
  geometry?: PointGeometry
  id: string
  kind: 'supply'
  storm_threshold?: number
  exposure?: number
  protection?: number
  dependency_rule?: string
  upstream_ids?: string[]
  protected_edge_ids?: string[]
  source: string
}

export interface PumpAsset {
  id: string
  kind: 'pump'
  upstream_ids: string[]
  dependency_rule: string
  protection: number
  protected_edge_ids: string[]
  exposure?: number
  center?: [number, number] | null
  geometry?: PointGeometry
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
  name?: string
  cost_inr: number
  assumption_source: string
  exclusions?: string[]
  changes: InterventionChange[]
}

export interface NetworkResponse {
  dataset_version: string
  roads: NetworkRoad[]
  zones: NetworkZone[]
  facilities: NetworkFacility[]
  assets: NetworkAsset[]
  interventions: Intervention[]
  connectivity?: ConnectivityAudit
  uncertainty?: UncertaintyMetadata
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

export type ZoneSummaryValue = number | readonly string[]

export interface SimulationSummary {
  accessibility_percent: number
  timely_zones: ZoneSummaryValue
  delayed_zones: ZoneSummaryValue
  disconnected_zones: ZoneSummaryValue
  median_reachable_min: number | null
  direct_failures: number
  cascading_failures: number
}

export interface SimulationResponse {
  scenario_id: string
  input_snapshot: SimulationInputSnapshot
  dataset_version: string
  selected_interventions: string[]
  asset_states: Record<string, RawAssetState>
  failed_assets: string[]
  closed_road_ids: string[]
  facility_states: Record<string, RawAssetState>
  cascade_events: CascadeEvent[]
  road_stress: Record<string, number>
  zone_accessibility: ZoneAccessibility[]
  summary: SimulationSummary
  assumptions?: string[]
  explanation?: string
  warnings?: string[]
  uncertainty?: UncertaintyMetadata
  model_version?: string
  schema_version?: string
  example?: boolean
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

export type SelectableAssetKind =
  | 'road'
  | 'zone'
  | 'facility'
  | 'reference_facility'
  | 'pump'
  | 'supply'

export interface SelectedAssetRef {
  kind: SelectableAssetKind
  id: string
}

export interface LayerVisibility {
  buildings: boolean
  greenery: boolean
  water: boolean
  roads: boolean
  routes: boolean
  labels: boolean
  infrastructure: boolean
  utilities: boolean
}

export interface SyntheticNetworkResponse {
  schema_version: string
  model_version: string
  dataset_version: string
  warnings: string[]
  roads: GeoFeatureCollection<LineStringGeometry, RoadGeoProperties>
  zones: GeoFeatureCollection<PointGeometry, ZoneGeoProperties>
  facilities: GeoFeatureCollection<PointGeometry, FacilityGeoProperties>
  assets: Array<{
    id: string
    kind: 'supply' | 'pump'
    dependency_rule?: string
    upstream_ids?: string[]
    protected_edge_ids?: string[]
    protection?: number
    exposure?: number
    storm_threshold?: number
    source: string
    center?: [number, number] | null
    geometry?: PointGeometry
  }>
}

export interface SyntheticScenarioPreset {
  scenario_id: SyntheticScenarioId
  flood_severity: number
  storm_severity: number
  access_threshold_min: number
  model_version: 'fixture-v1'
}

export interface ScenariosResponse {
  presets: SyntheticScenarioPreset[]
  severity_range: [number, number]
  warnings: string[]
}

export interface SyntheticInterventionOption {
  id: string
  name: string
  cost_inr: number
  target_ids: string[]
  parameter_changes: Record<string, boolean | number | string>
  exclusions: string[]
  assumption_source: string
}

export interface InterventionsResponse {
  options: SyntheticInterventionOption[]
  warnings: string[]
}

export interface GenericSimulationRequest {
  scenario_id: SyntheticScenarioId
  flood_severity: number
  storm_severity: number
  access_threshold_min: number
  model_version: 'fixture-v1'
  selected_ids: string[]
}

export interface GenericOptimizationRequest {
  scenario_id: SyntheticScenarioId
  flood_severity: number
  storm_severity: number
  access_threshold_min: number
  model_version: 'fixture-v1'
  budget_inr: number
  candidate_ids: string[]
  objective: 'max_access'
}

export interface GenericOptimizationReport {
  newly_timely_zone_ids: string[]
  underserved_zone_ids: string[]
  cost_inr_per_point_restored: number | null
  explanation: string
}

export interface GenericOptimizationResponse {
  schema_version?: string
  model_version: string
  dataset_version: string
  scenario_id: SyntheticScenarioId
  selected_interventions: string[]
  total_cost_inr: number
  remaining_budget_inr: number
  baseline_accessibility: number
  optimized_accessibility: number
  improvement_pp: number
  evaluated_portfolios: number
  assumptions?: string[]
  greedy_comparison: {
    selected_interventions: string[]
    accessibility_percent: number
    total_cost_inr: number
  }
  explanation?: string
  report?: GenericOptimizationReport
  input_snapshot: {
    scenario_id: SyntheticScenarioId
    flood_severity: number
    storm_severity: number
    access_threshold_min: number
    model_version?: string
    budget_inr: number
    candidate_ids: string[]
    objective: 'max_access'
  }
  warnings?: string[]
  example?: boolean
}

export type AnyOptimizationResponse =
  | OptimizationResponse
  | GenericOptimizationResponse

export interface DatasetVersionStatus {
  mapVersion: string
  networkVersion: string
  baselineVersion: string | null
  isCompatible: boolean
  baselineCompatible: boolean
  note: string | null
}
