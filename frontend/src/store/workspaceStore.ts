import { create } from 'zustand'
import { loadBellandurDataset } from '../services/api'
import type {
  DataMode,
  DatasetProvenanceMode,
  DatasetVersionStatus,
  FacilityGeoProperties,
  GeoFeature,
  HazardFocus,
  LayerVisibility,
  LineStringGeometry,
  MapResponse,
  NetworkFacility,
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
  referenceFacilityFeaturesById: Record<
    string,
    GeoFeature<PointGeometry, FacilityGeoProperties>
  >
  networkFacilitiesById: Record<string, NetworkFacility>
  pumpsById: Record<string, PumpAsset>
  suppliesById: Record<string, SupplyAsset>
}

const EMPTY_INDEXES: JoinedIndexes = {
  roadFeaturesById: {},
  networkRoadsById: {},
  zoneFeaturesById: {},
  facilityFeaturesById: {},
  referenceFacilityFeaturesById: {},
  networkFacilitiesById: {},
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

  const networkFacilitiesById: JoinedIndexes['networkFacilitiesById'] = {}
  for (const fac of network.facilities) {
    networkFacilitiesById[String(fac.id)] = fac
  }

  const facilityFeaturesById: JoinedIndexes['facilityFeaturesById'] = {}
  const referenceFacilityFeaturesById: JoinedIndexes['referenceFacilityFeaturesById'] = {}
  for (const feature of map.facilities.features) {
    const id = String(feature.id)
    const props = feature.properties
    const isRef =
      props.simulation_eligible === false ||
      props.role === 'reference' ||
      props.category === 'reference' ||
      (network.facilities.length > 0 && !networkFacilitiesById[id])
    if (isRef) {
      referenceFacilityFeaturesById[id] = feature
    } else {
      facilityFeaturesById[id] = feature
    }
  }
  for (const feature of map.reference_facilities?.features ?? []) {
    referenceFacilityFeaturesById[String(feature.id)] = feature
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
    referenceFacilityFeaturesById,
    networkFacilitiesById,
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

function resolveProvenanceMode(
  mode: DataMode,
  map: MapResponse | null,
  network: NetworkResponse | null,
): DatasetProvenanceMode {
  if (mode === 'fixture') {
    return 'synthetic_demo'
  }
  const versionIsSynthetic =
    map?.dataset_version.toLowerCase().includes('synthetic') ||
    network?.dataset_version.toLowerCase().includes('synthetic')
  const roadGeoIsSynthetic = map?.roads.features.every(
    (f) => f.properties.source === 'synthetic',
  )
  if (versionIsSynthetic || roadGeoIsSynthetic) {
    return 'synthetic_demo'
  }
  return 'mixed_live'
}

let activeRequestController: AbortController | null = null
let activeRequestSeq = 0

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
  provenanceMode: DatasetProvenanceMode

  hazardFocus: HazardFocus
  floodSeverity: number
  stormSeverity: number
  accessThresholdMin: number
  budgetInr: number

  layerVisibility: LayerVisibility
  selectedAsset: SelectedAssetRef | null
  inspectorOpen: boolean
  mapExtentRequest: { mode: 'core' | 'full'; nonce: number }
  routeFitNonce: number
  showHistoricalRoute: boolean

  loadDataset: (mode?: DataMode) => Promise<void>
  setDataMode: (mode: DataMode) => Promise<void>
  setHazardFocus: (focus: HazardFocus) => void
  setFloodSeverity: (value: number) => void
  setStormSeverity: (value: number) => void
  setAccessThresholdMin: (value: number) => void
  setBudgetInr: (value: number) => void
  toggleLayer: (layer: keyof LayerVisibility) => void
  setShowHistoricalRoute: (show: boolean) => void
  selectAsset: (asset: SelectedAssetRef | null) => void
  setInspectorOpen: (open: boolean) => void
  requestMapReset: (mode?: 'core' | 'full') => void
  requestRouteFit: () => void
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
  isSyntheticDemo: false,
  provenanceMode: 'mixed_live',

  hazardFocus: 'combined',
  floodSeverity: 0,
  stormSeverity: 0,
  accessThresholdMin: 15,
  budgetInr: 2500000,

  layerVisibility: {
    buildings: true,
    greenery: true,
    water: true,
    roads: true,
    routes: true,
    labels: true,
    infrastructure: true,
    utilities: true,
  },
  selectedAsset: null,
  inspectorOpen: false,
  mapExtentRequest: { mode: 'core', nonce: 0 },
  routeFitNonce: 0,
  showHistoricalRoute: true,

  loadDataset: async (requestedMode) => {
    const mode = requestedMode ?? get().dataMode

    if (activeRequestController) {
      activeRequestController.abort()
    }
    const controller = new AbortController()
    activeRequestController = controller
    const requestSeq = ++activeRequestSeq

    set({
      loading: true,
      error: null,
      dataMode: mode,
      mapData: null,
      networkData: null,
      baselineData: null,
      versionStatus: null,
      indexes: EMPTY_INDEXES,
      selectedAsset: null,
      inspectorOpen: false,
      isSyntheticDemo: mode === 'fixture',
      provenanceMode: mode === 'fixture' ? 'synthetic_demo' : 'mixed_live',
    })

    try {
      const loaded = await loadBellandurDataset(mode, controller.signal)
      if (requestSeq !== activeRequestSeq || controller.signal.aborted) {
        return
      }
      const indexes = buildJoinedIndexes(loaded.map, loaded.network)
      const provenanceMode = resolveProvenanceMode(
        mode,
        loaded.map,
        loaded.network,
      )
      const isSyntheticDemo =
        provenanceMode === 'synthetic_demo' ||
        (mode === 'fixture' && detectSyntheticDataset(loaded.map, loaded.network))

      set((state) => ({
        loading: false,
        error: null,
        dataMode: mode,
        mapData: loaded.map,
        networkData: loaded.network,
        baselineData: loaded.baseline,
        versionStatus: loaded.versionStatus,
        indexes,
        isSyntheticDemo,
        provenanceMode,
        selectedAsset: null,
        inspectorOpen: false,
        mapExtentRequest: {
          mode: 'core',
          nonce: state.mapExtentRequest.nonce + 1,
        },
      }))
    } catch (err) {
      if (
        requestSeq !== activeRequestSeq ||
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === 'AbortError')
      ) {
        return
      }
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
        inspectorOpen: false,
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
        ? Math.min(7500000, Math.max(0, Math.round(budgetInr)))
        : 0,
    }),

  toggleLayer: (layer) =>
    set((state) => ({
      layerVisibility: {
        ...state.layerVisibility,
        [layer]: !state.layerVisibility[layer],
      },
    })),

  setShowHistoricalRoute: (showHistoricalRoute) => set({ showHistoricalRoute }),

  selectAsset: (selectedAsset) =>
    set((state) => ({
      selectedAsset,
      inspectorOpen: selectedAsset ? true : state.inspectorOpen,
    })),

  setInspectorOpen: (inspectorOpen) => set({ inspectorOpen }),

  requestMapReset: (mode = 'core') =>
    set((state) => ({
      mapExtentRequest: {
        mode,
        nonce: state.mapExtentRequest.nonce + 1,
      },
    })),

  requestRouteFit: () =>
    set((state) => ({
      routeFitNonce: state.routeFitNonce + 1,
    })),
}))
