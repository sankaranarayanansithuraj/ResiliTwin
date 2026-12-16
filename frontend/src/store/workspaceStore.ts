import { create } from 'zustand'
import { loadBellandurDataset } from '../services/api'
import type {
  DataMode,
  DatasetVersionStatus,
  FacilityGeoProperties,
  GeoFeature,
  HazardFocus,
  LayerVisibility,
  LineStringGeometry,
  MapResponse,
  NetworkRoad,
  NetworkResponse,
  PointGeometry,
  PumpAsset,
  RoadGeoProperties,
  SelectedAssetRef,
  SimulationResponse,
  SupplyAsset,
  ZoneGeoProperties,
} from '../types/contracts'

export interface JoinedIndexes {
  roadFeaturesById: Record<string, GeoFeature<LineStringGeometry, RoadGeoProperties>>
  networkRoadsById: Record<string, NetworkRoad>
  zoneFeaturesById: Record<string, GeoFeature<PointGeometry, ZoneGeoProperties>>
  facilityFeaturesById: Record<
    string,
    GeoFeature<PointGeometry, FacilityGeoProperties>
  >
  pumpsById: Record<string, PumpAsset>
  suppliesById: Record<string, SupplyAsset>
}

const EMPTY_INDEXES: JoinedIndexes = {
  roadFeaturesById: {},
  networkRoadsById: {},
  zoneFeaturesById: {},
  facilityFeaturesById: {},
  pumpsById: {},
  suppliesById: {},
}

function buildJoinedIndexes(
  map: MapResponse,
  network: NetworkResponse,
): JoinedIndexes {
  const roadFeaturesById: JoinedIndexes['roadFeaturesById'] = {}
  for (const feature of map.roads.features) {
    roadFeaturesById[String(feature.id)] = feature
  }

  const networkRoadsById: JoinedIndexes['networkRoadsById'] = {}
  for (const road of network.roads) {
    networkRoadsById[String(road.id)] = road
  }

  const zoneFeaturesById: JoinedIndexes['zoneFeaturesById'] = {}
  for (const feature of map.zones.features) {
    zoneFeaturesById[String(feature.id)] = feature
  }

  const facilityFeaturesById: JoinedIndexes['facilityFeaturesById'] = {}
  for (const feature of map.facilities.features) {
    facilityFeaturesById[String(feature.id)] = feature
  }

  const pumpsById: JoinedIndexes['pumpsById'] = {}
  const suppliesById: JoinedIndexes['suppliesById'] = {}
  for (const asset of network.assets) {
    if (asset.kind === 'pump') {
      pumpsById[String(asset.id)] = asset
    } else if (asset.kind === 'supply') {
      suppliesById[String(asset.id)] = asset
    }
  }

  return {
    roadFeaturesById,
    networkRoadsById,
    zoneFeaturesById,
    facilityFeaturesById,
    pumpsById,
    suppliesById,
  }
}

function detectSyntheticDataset(
  map: MapResponse | null,
  network: NetworkResponse | null,
): boolean {
  if (!map || !network) return false
  if (
    map.dataset_version.toLowerCase().includes('synthetic') ||
    network.dataset_version.toLowerCase().includes('synthetic')
  ) {
    return true
  }
  const hasSyntheticWarning = map.warnings.some((w) =>
    w.toLowerCase().includes('synthetic'),
  )
  const hasSyntheticSource =
    map.roads.features.some((f) => f.properties.source === 'synthetic') ||
    network.assets.some((a) => a.source === 'synthetic')
  return hasSyntheticWarning || hasSyntheticSource
}

interface WorkspaceState {
  dataMode: DataMode
  loading: boolean
  error: string | null
  mapData: MapResponse | null
  networkData: NetworkResponse | null
  baselineData: SimulationResponse | null
  versionStatus: DatasetVersionStatus | null
  indexes: JoinedIndexes
  isSyntheticDemo: boolean

  hazardFocus: HazardFocus
  floodSeverity: number
  stormSeverity: number
  accessThresholdMin: number
  budgetInr: number

  layerVisibility: LayerVisibility
  selectedAsset: SelectedAssetRef | null
  inspectorOpen: boolean
  mapResetNonce: number

  loadDataset: (mode?: DataMode) => Promise<void>
  setDataMode: (mode: DataMode) => Promise<void>
  setHazardFocus: (focus: HazardFocus) => void
  setFloodSeverity: (value: number) => void
  setStormSeverity: (value: number) => void
  setAccessThresholdMin: (value: number) => void
  setBudgetInr: (value: number) => void
  toggleLayer: (layer: keyof LayerVisibility) => void
  selectAsset: (asset: SelectedAssetRef | null) => void
  setInspectorOpen: (open: boolean) => void
  requestMapReset: () => void
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  dataMode: 'live',
  loading: false,
  error: null,
  mapData: null,
  networkData: null,
  baselineData: null,
  versionStatus: null,
  indexes: EMPTY_INDEXES,
  isSyntheticDemo: true,

  hazardFocus: 'combined',
  floodSeverity: 0,
  stormSeverity: 0,
  accessThresholdMin: 15,
  budgetInr: 2500000,

  layerVisibility: {
    roads: true,
    zones: true,
    facilities: true,
    pumps: true,
  },
  selectedAsset: null,
  inspectorOpen: true,
  mapResetNonce: 0,

  loadDataset: async (requestedMode) => {
    const mode = requestedMode ?? get().dataMode
    set({ loading: true, error: null, dataMode: mode })

    try {
      const loaded = await loadBellandurDataset(mode)
      const indexes = buildJoinedIndexes(loaded.map, loaded.network)
      const isSyntheticDemo = mode === 'fixture' && detectSyntheticDataset(loaded.map, loaded.network)

      set((state) => ({
        loading: false,
        error: null,
        mapData: loaded.map,
        networkData: loaded.network,
        baselineData: loaded.baseline,
        versionStatus: loaded.versionStatus,
        indexes,
        isSyntheticDemo,
        selectedAsset: null,
        mapResetNonce: state.mapResetNonce + 1,
      }))
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to load workspace dataset.'
      set({
        loading: false,
        error: message,
        mapData: null,
        networkData: null,
        baselineData: null,
        versionStatus: null,
        indexes: EMPTY_INDEXES,
        selectedAsset: null,
      })
    }
  },

  setDataMode: async (mode) => {
    await get().loadDataset(mode)
  },

  setHazardFocus: (hazardFocus) => set({ hazardFocus }),
  setFloodSeverity: (floodSeverity) =>
    set({ floodSeverity: Math.min(1, Math.max(0, floodSeverity)) }),
  setStormSeverity: (stormSeverity) =>
    set({ stormSeverity: Math.min(1, Math.max(0, stormSeverity)) }),
  setAccessThresholdMin: (accessThresholdMin) =>
    set({
      accessThresholdMin: Number.isFinite(accessThresholdMin)
        ? Math.max(1, accessThresholdMin)
        : 15,
    }),
  setBudgetInr: (budgetInr) =>
    set({
      budgetInr: Number.isFinite(budgetInr)
        ? Math.max(0, Math.round(budgetInr))
        : 0,
    }),

  toggleLayer: (layer) =>
    set((state) => ({
      layerVisibility: {
        ...state.layerVisibility,
        [layer]: !state.layerVisibility[layer],
      },
    })),

  selectAsset: (selectedAsset) =>
    set((state) => ({
      selectedAsset,
      inspectorOpen: selectedAsset ? true : state.inspectorOpen,
    })),

  setInspectorOpen: (inspectorOpen) => set({ inspectorOpen }),

  requestMapReset: () =>
    set((state) => ({ mapResetNonce: state.mapResetNonce + 1 })),
}))
