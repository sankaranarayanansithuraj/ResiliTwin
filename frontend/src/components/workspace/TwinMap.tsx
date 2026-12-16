import {
  AlertCircle,
  ChevronDown,
  Crosshair,
  Expand,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Navigation,
  Plus,
  Route,
  X,
} from 'lucide-react'
import {
  LngLatBounds,
  Map as MapLibreMap,
  Popup,
  ScaleControl,
  setWorkerUrl,
  type ExpressionSpecification,
  type GeoJSONSource,
  type MapGeoJSONFeature,
  type MapMouseEvent,
  type StyleSpecification,
} from 'maplibre-gl'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  isZoneTimelyInSimulation,
  resolveAssetStatus,
} from '../../services/apiNormalization'
import {
  resolveRoadMetadata,
  type AreaGeometry,
  type LoadedBasemap,
  type RoadHierarchyClass,
  type WaterGeometry,
} from '../../services/basemap'
import {
  collectRouteBoundsCoordinates,
  reconstructZoneRoute,
  type ReconstructedRoute,
  type RouteVisualKind,
} from '../../services/routes'
import type { JoinedIndexes } from '../../store/workspaceStore'
import {
  traceDownstream,
  traceUpstream,
  type CascadeAnalysis,
  type CascadeStep,
} from '../../utils/cascadeAnalysis'
import { resolveCascadeAssetCoordinate } from '../../utils/cascadeLookup'
import type {
  DataMode,
  DatasetProvenanceMode,
  FacilityCategory,
  FacilityGeoProperties,
  LayerVisibility,
  MapResponse,
  NetworkFacility,
  NetworkResponse,
  RenderedAssetStatus,
  SelectedAssetRef,
  SimulationResponse,
} from '../../types/contracts'
import { MapLegend } from './MapLegend'
import {
  installFallbackContext,
  installUtilityOverlays,
  loadCompressedContextFallback,
  utilities,
} from './contextMap'

interface TwinMapProps {
  dataMode: DataMode
  before?: SimulationResponse
  mapData: MapResponse | null
  networkData: NetworkResponse | null
  baselineData: SimulationResponse | null
  normalBaselineData: SimulationResponse | null
  basemap: LoadedBasemap | null
  basemapLoaded: boolean
  indexes: JoinedIndexes
  loading: boolean
  error: string | null
  provenanceMode: DatasetProvenanceMode
  layerVisibility: LayerVisibility
  selectedAsset: SelectedAssetRef | null
  mapExtentRequest: { mode: 'core' | 'full'; nonce: number }
  routeFitNonce: number
  showHistoricalRoute: boolean
  cascadeAnalysis: CascadeAnalysis
  cascadeSteps: readonly CascadeStep[]
  cascadeStepIndex: number
  onToggleLayer: (layer: keyof LayerVisibility) => void
  onToggleHistoricalRoute: () => void
  onSelectAsset: (asset: SelectedAssetRef | null) => void
  onRequestExtent: (mode: 'core' | 'full') => void
  onFitRoute: () => void
  onRetry: () => void
}

const LOCAL_MAP_STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [
    {
      id: 'resilitwin-canvas',
      type: 'background',
      paint: {
        'background-color': '#F4F5F2',
      },
    },
  ],
}

const STATUS_COLORS: Record<RenderedAssetStatus, string> = {
  operational: '#176B56',
  direct_failure: '#C13F3F',
  cascading_failure: '#D97706',
  baseline_unavailable: '#757875',
  restored: '#7139CE',
}

const STATUS_LABEL: Record<RenderedAssetStatus, string> = {
  operational: 'Operational',
  direct_failure: 'Direct failure',
  cascading_failure: 'Cascading failure',
  baseline_unavailable: 'Unavailable',
  restored: 'Restored / Reopened',
}

const STATUS_COLOR_MATCH: ExpressionSpecification = [
  'match',
  ['get', 'status'],
  'restored',
  STATUS_COLORS.restored,
  'operational',
  STATUS_COLORS.operational,
  'direct_failure',
  STATUS_COLORS.direct_failure,
  'cascading_failure',
  STATUS_COLORS.cascading_failure,
  'baseline_unavailable',
  STATUS_COLORS.baseline_unavailable,
  STATUS_COLORS.baseline_unavailable,
]

const NEUTRAL_ROAD_COLOR: ExpressionSpecification = [
  'match',
  ['get', 'road_class'],
  'motorway_trunk',
  '#C9B896',
  'primary',
  '#D8CCB2',
  'secondary',
  '#98A39E',
  'tertiary',
  '#B0B8B4',
  'residential',
  '#C7CDC9',
  'service',
  '#D7DCD9',
  '#C0C7C2',
]

const ROAD_COLOR_EXPRESSION: ExpressionSpecification = [
  'match',
  ['get', 'status'],
  'restored',
  STATUS_COLORS.restored,
  'direct_failure',
  STATUS_COLORS.direct_failure,
  'cascading_failure',
  STATUS_COLORS.cascading_failure,
  'baseline_unavailable',
  STATUS_COLORS.baseline_unavailable,
  NEUTRAL_ROAD_COLOR,
]

const ROAD_WIDTH_EXPRESSION: ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  11,
  [
    'match',
    ['get', 'road_class'],
    'motorway_trunk',
    1.8,
    'primary',
    1.5,
    'secondary',
    1.1,
    'tertiary',
    0.85,
    'residential',
    0.6,
    0.45,
  ],
  13.5,
  [
    'match',
    ['get', 'road_class'],
    'motorway_trunk',
    3.2,
    'primary',
    2.6,
    'secondary',
    2.0,
    'tertiary',
    1.5,
    'residential',
    1.05,
    0.75,
  ],
  15,
  [
    'match',
    ['get', 'road_class'],
    'motorway_trunk',
    4.8,
    'primary',
    3.9,
    'secondary',
    3.0,
    'tertiary',
    2.3,
    'residential',
    1.7,
    1.2,
  ],
  17,
  [
    'match',
    ['get', 'road_class'],
    'motorway_trunk',
    6.8,
    'primary',
    5.6,
    'secondary',
    4.4,
    'tertiary',
    3.4,
    'residential',
    2.6,
    1.9,
  ],
]

const ROAD_CASING_WIDTH_EXPRESSION: ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  11,
  [
    'match',
    ['get', 'road_class'],
    'motorway_trunk',
    2.8,
    'primary',
    2.4,
    'secondary',
    1.8,
    'tertiary',
    1.4,
    1.0,
  ],
  13.5,
  [
    'match',
    ['get', 'road_class'],
    'motorway_trunk',
    4.8,
    'primary',
    4.0,
    'secondary',
    3.0,
    'tertiary',
    2.3,
    1.7,
  ],
  15,
  [
    'match',
    ['get', 'road_class'],
    'motorway_trunk',
    6.8,
    'primary',
    5.6,
    'secondary',
    4.4,
    'tertiary',
    3.4,
    2.6,
  ],
  17,
  [
    'match',
    ['get', 'road_class'],
    'motorway_trunk',
    9.2,
    'primary',
    7.6,
    'secondary',
    6.2,
    'tertiary',
    4.8,
    3.8,
  ],
]

function classifyFacilityCategory(
  props: FacilityGeoProperties,
  networkFacilitiesById: Record<string, NetworkFacility>,
  forceReference = false,
): FacilityCategory {
  if (
    forceReference ||
    props.simulation_eligible === false ||
    props.role === 'reference' ||
    props.category === 'reference'
  ) {
    return 'reference'
  }
  const hasNetworkFacilities = Object.keys(networkFacilitiesById).length > 0
  if (hasNetworkFacilities && !networkFacilitiesById[String(props.id)]) {
    return 'reference'
  }
  if (
    Boolean(props.point_method) ||
    props.source?.toLowerCase().includes('openstreetmap')
  ) {
    return 'emergency_osm'
  }
  return 'emergency_directory'
}

const ROUTE_COLORS: Record<Exclude<RouteVisualKind, 'disconnected'>, string> = {
  baseline: '#3B6E8C',
  timely: '#00877D',
  delayed: '#D97706',
  restored: '#7139CE',
}

const ROUTE_KIND_META: Record<
  RouteVisualKind,
  { label: string; dotClass: string; badgeClass: string }
> = {
  baseline: {
    label: 'Baseline route',
    dotClass: 'bg-[#3B6E8C]',
    badgeClass: 'border-[#3B6E8C]/40 bg-[#EDF4F7] text-[#285068]',
  },
  timely: {
    label: 'Accessible route',
    dotClass: 'bg-[#00877D]',
    badgeClass: 'border-[#00877D]/40 bg-[#E3F5EF] text-[#08372F]',
  },
  delayed: {
    label: 'Delayed route',
    dotClass: 'bg-[#D97706]',
    badgeClass: 'border-[#D97706]/40 bg-[#FEF7EC] text-[#92400E]',
  },
  restored: {
    label: 'Restored route',
    dotClass: 'bg-[#7139CE]',
    badgeClass: 'border-[#7139CE]/40 bg-[#F5F0FC] text-[#5B21B6]',
  },
  disconnected: {
    label: 'Disconnected',
    dotClass: 'bg-[#C13F3F]',
    badgeClass: 'border-[#C13F3F]/45 bg-[#FDF2F2] text-[#9B2C2C]',
  },
}

const FACILITY_CATEGORY_LABEL: Record<FacilityCategory, string> = {
  emergency_osm: 'Emergency Hospital · OSM Footprint',
  emergency_directory: 'Emergency Hospital · Directory Record',
  reference: 'Reference Facility · Excluded from Routing',
}

function registerMapIcons(map: MapLibreMap): void {
  const statuses: RenderedAssetStatus[] = [
    'operational',
    'direct_failure',
    'cascading_failure',
    'baseline_unavailable',
    'restored',
  ]

  // Disconnected selected residential origin symbol (red circle + white X)
  const discZoneId = 'zone-disconnected'
  if (!map.hasImage(discZoneId)) {
    const size = 44
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (ctx) {
      const c = size / 2
      ctx.beginPath()
      ctx.arc(c, c, 17, 0, Math.PI * 2)
      ctx.fillStyle = '#FFFFFF'
      ctx.fill()

      ctx.beginPath()
      ctx.arc(c, c, 14, 0, Math.PI * 2)
      ctx.fillStyle = '#C13F3F'
      ctx.fill()

      ctx.beginPath()
      ctx.moveTo(c - 5.5, c - 5.5)
      ctx.lineTo(c + 5.5, c + 5.5)
      ctx.moveTo(c + 5.5, c - 5.5)
      ctx.lineTo(c - 5.5, c + 5.5)
      ctx.lineWidth = 3
      ctx.lineCap = 'round'
      ctx.strokeStyle = '#FFFFFF'
      ctx.stroke()

      map.addImage(discZoneId, ctx.getImageData(0, 0, size, size), {
        pixelRatio: 2,
      })
    }
  }

  // Reference-only non-simulation healthcare marker (hollow muted slate cross)
  const refId = 'facility-ref'
  if (!map.hasImage(refId)) {
    const size = 44
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (ctx) {
      const c = size / 2
      ctx.beginPath()
      ctx.arc(c, c, 15, 0, Math.PI * 2)
      ctx.fillStyle = '#FFFFFF'
      ctx.fill()

      ctx.beginPath()
      ctx.arc(c, c, 12.5, 0, Math.PI * 2)
      ctx.fillStyle = '#F4F5F2'
      ctx.fill()
      ctx.lineWidth = 2.5
      ctx.strokeStyle = '#60716B'
      ctx.stroke()

      ctx.fillStyle = '#60716B'
      ctx.fillRect(c - 2, c - 6.5, 4, 13)
      ctx.fillRect(c - 6.5, c - 2, 13, 4)

      map.addImage(refId, ctx.getImageData(0, 0, size, size), {
        pixelRatio: 2,
      })
    }
  }

  for (const status of statuses) {
    const color = STATUS_COLORS[status]

    // 1a. Emergency Destination (OSM Footprint): crisp rounded square + bold white cross
    const facOsmId = `facility-osm-${status}`
    if (!map.hasImage(facOsmId)) {
      const size = 60
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d')
      if (ctx) {
        const pad = 6
        const r = 10
        const w = size - pad * 2
        ctx.beginPath()
        ctx.roundRect(pad - 2, pad - 2, w + 4, w + 4, r + 2)
        ctx.fillStyle = '#FFFFFF'
        ctx.fill()

        ctx.beginPath()
        ctx.roundRect(pad, pad, w, w, r)
        ctx.fillStyle = color
        ctx.fill()

        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(size / 2 - 3.5, 17, 7, size - 34)
        ctx.fillRect(17, size / 2 - 3.5, size - 34, 7)

        map.addImage(facOsmId, ctx.getImageData(0, 0, size, size), {
          pixelRatio: 2,
        })
      }
    }

    // 1b. Emergency Destination (Directory Record): circular badge + inner ring + bold white cross
    const facDirId = `facility-dir-${status}`
    if (!map.hasImage(facDirId)) {
      const size = 60
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d')
      if (ctx) {
        const c = size / 2
        ctx.beginPath()
        ctx.arc(c, c, 25, 0, Math.PI * 2)
        ctx.fillStyle = '#FFFFFF'
        ctx.fill()

        ctx.beginPath()
        ctx.arc(c, c, 22, 0, Math.PI * 2)
        ctx.fillStyle = color
        ctx.fill()

        ctx.beginPath()
        ctx.arc(c, c, 17.5, 0, Math.PI * 2)
        ctx.lineWidth = 1.75
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'
        ctx.stroke()

        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(c - 3.2, 18.5, 6.4, size - 37)
        ctx.fillRect(18.5, c - 3.2, size - 37, 6.4)

        map.addImage(facDirId, ctx.getImageData(0, 0, size, size), {
          pixelRatio: 2,
        })
      }
    }

    // 2. Drainage Pump: circular water-control badge with white outer halo
    const pumpId = `pump-${status}`
    if (!map.hasImage(pumpId)) {
      const size = 48
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d')
      if (ctx) {
        const c = size / 2
        ctx.beginPath()
        ctx.arc(c, c, 19, 0, Math.PI * 2)
        ctx.fillStyle = '#FFFFFF'
        ctx.fill()

        ctx.beginPath()
        ctx.arc(c, c, 16, 0, Math.PI * 2)
        ctx.fillStyle = '#E3F5EF'
        ctx.fill()
        ctx.lineWidth = 3.5
        ctx.strokeStyle = color
        ctx.stroke()

        ctx.beginPath()
        ctx.moveTo(c - 7, c)
        ctx.lineTo(c + 7, c)
        ctx.moveTo(c, c - 7)
        ctx.lineTo(c, c + 7)
        ctx.lineWidth = 2.5
        ctx.strokeStyle = color
        ctx.stroke()

        ctx.beginPath()
        ctx.arc(c, c, 4.2, 0, Math.PI * 2)
        ctx.fillStyle = color
        ctx.fill()

        map.addImage(pumpId, ctx.getImageData(0, 0, size, size), {
          pixelRatio: 2,
        })
      }
    }

    // 3. Power Supply Node: diamond with white halo + lightning bolt
    const supplyId = `supply-${status}`
    if (!map.hasImage(supplyId)) {
      const size = 48
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d')
      if (ctx) {
        const c = size / 2
        const outerR = 19
        const r = 16

        ctx.beginPath()
        ctx.moveTo(c, c - outerR)
        ctx.lineTo(c + outerR, c)
        ctx.lineTo(c, c + outerR)
        ctx.lineTo(c - outerR, c)
        ctx.closePath()
        ctx.fillStyle = '#FFFFFF'
        ctx.fill()

        ctx.beginPath()
        ctx.moveTo(c, c - r)
        ctx.lineTo(c + r, c)
        ctx.lineTo(c, c + r)
        ctx.lineTo(c - r, c)
        ctx.closePath()
        ctx.fillStyle = '#FCFDFA'
        ctx.fill()
        ctx.lineWidth = 3.5
        ctx.strokeStyle = color
        ctx.stroke()

        ctx.beginPath()
        ctx.moveTo(c + 2, c - 9)
        ctx.lineTo(c - 5, c + 1)
        ctx.lineTo(c, c + 1)
        ctx.lineTo(c - 2, c + 9)
        ctx.lineTo(c + 5, c - 1)
        ctx.lineTo(c, c - 1)
        ctx.closePath()
        ctx.fillStyle = color
        ctx.fill()

        map.addImage(supplyId, ctx.getImageData(0, 0, size, size), {
          pixelRatio: 2,
        })
      }
    }
  }
}

function registerTextSprite(
  map: MapLibreMap,
  imageId: string,
  text: string,
  options: {
    font: string
    fillColor: string
    haloColor: string
    haloWidth?: number
  },
): void {
  if (map.hasImage(imageId) || !text.trim()) return

  const scale = 2
  const paddingX = 6
  const paddingY = 4
  const measureCanvas = document.createElement('canvas')
  const measureCtx = measureCanvas.getContext('2d')
  if (!measureCtx) return

  measureCtx.font = options.font
  const metrics = measureCtx.measureText(text)
  const textWidth = Math.ceil(metrics.width)
  const textHeight = 16

  const logicalWidth = Math.max(24, textWidth + paddingX * 2)
  const logicalHeight = textHeight + paddingY * 2
  const canvas = document.createElement('canvas')
  canvas.width = logicalWidth * scale
  canvas.height = logicalHeight * scale

  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.scale(scale, scale)
  ctx.font = options.font
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineWidth = options.haloWidth ?? 3.5
  ctx.strokeStyle = options.haloColor
  ctx.strokeText(text, logicalWidth / 2, logicalHeight / 2)
  ctx.fillStyle = options.fillColor
  ctx.fillText(text, logicalWidth / 2, logicalHeight / 2)

  map.addImage(
    imageId,
    ctx.getImageData(0, 0, canvas.width, canvas.height),
    { pixelRatio: scale },
  )
}

function isValidCoordinatePair(coord: unknown): coord is [number, number] {
  return (
    Array.isArray(coord) &&
    coord.length >= 2 &&
    typeof coord[0] === 'number' &&
    typeof coord[1] === 'number' &&
    Number.isFinite(coord[0]) &&
    Number.isFinite(coord[1])
  )
}

function hasPrimaryOsmAssets(basemap: LoadedBasemap | null): boolean {
  if (!basemap) return false
  return Boolean(
    basemap.water?.features.length ||
      basemap.buildings?.features.length ||
      basemap.greenery?.features.length ||
      basemap.contextRoads?.features.length,
  )
}

function isWithinBellandurBasemapExtent(
  mapData: MapResponse | null,
  basemap: LoadedBasemap | null,
): boolean {
  if (!mapData || !basemap?.metadata?.bbox) return false
  const { south, west, north, east } = basemap.metadata.bbox
  const sampleCoord =
    mapData.zones.features[0]?.geometry.coordinates ??
    mapData.roads.features[0]?.geometry.coordinates[0]
  if (!isValidCoordinatePair(sampleCoord)) return false
  const [lon, lat] = sampleCoord
  return lon >= west && lon <= east && lat >= south && lat <= north
}

function computePolygonLabelPoint(
  geom: WaterGeometry | AreaGeometry,
): [number, number] | null {
  let ring: [number, number][] | null = null
  if (geom.type === 'Polygon') {
    ring = geom.coordinates[0] ?? null
  } else if (geom.type === 'MultiPolygon') {
    let bestLen = -1
    for (const poly of geom.coordinates) {
      if (poly[0] && poly[0].length > bestLen) {
        bestLen = poly[0].length
        ring = poly[0]
      }
    }
  }
  if (!ring || ring.length === 0) return null

  let sumLon = 0
  let sumLat = 0
  for (const pt of ring) {
    sumLon += pt[0]
    sumLat += pt[1]
  }
  return [sumLon / ring.length, sumLat / ring.length]
}

const ROAD_LABEL_RANK: Record<RoadHierarchyClass, number> = {
  motorway_trunk: 1,
  primary: 2,
  secondary: 3,
  tertiary: 4,
  residential: 5,
  service: 6,
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function TwinMap({
  dataMode,
  before,
  mapData,
  networkData,
  baselineData,
  normalBaselineData,
  basemap,
  basemapLoaded,
  indexes,
  loading,
  error,
  provenanceMode,
  layerVisibility,
  selectedAsset,
  mapExtentRequest,
  routeFitNonce,
  showHistoricalRoute,
  cascadeAnalysis,
  cascadeSteps,
  cascadeStepIndex,
  onToggleLayer,
  onToggleHistoricalRoute,
  onSelectAsset,
  onRequestExtent,
  onFitRoute,
  onRetry,
}: TwinMapProps) {
  const prefersReducedMotion = useReducedMotion()
  const containerWrapperRef = useRef<HTMLDivElement | null>(null)
  const mapContainerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const hoverPopupRef = useRef<Popup | null>(null)
  const [mapReady, setMapReady] = useState(false)
  const [mapRuntimeError, setMapRuntimeError] = useState<string | null>(null)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [layersOpen, setLayersOpen] = useState(false)

  const appliedBasemapKeyRef = useRef<string>('')
  const appliedDynamicRef = useRef<{
    mode: DataMode
    map: MapResponse | null
    net: NetworkResponse | null
    base: SimulationResponse | null
    before: SimulationResponse | undefined
    roadMeta: LoadedBasemap['roadMetadata'] | null
  } | null>(null)
  const appliedUtilityRef = useRef<{
    net: NetworkResponse | null
    base: SimulationResponse | null
    visible: boolean
    live: boolean
  } | null>(null)
  const fittedDatasetKeyRef = useRef<string>('')
  const handledExtentNonceRef = useRef<number>(0)
  const handledRouteFitNonceRef = useRef<number>(0)
  const focusedSelectionKeyRef = useRef<string>('')

  const onSelectAssetRef = useRef(onSelectAsset)
  useEffect(() => {
    onSelectAssetRef.current = onSelectAsset
  }, [onSelectAsset])

  const useLiveGeo = dataMode === 'live' && provenanceMode === 'mixed_live'
  const inventoryPopupRef = useRef<Popup | null>(null)
  const [inventory, setInventory] = useState<'off' | 'loading' | 'failed' | number>('off')
  const showInventory = useLiveGeo && (inventory === 'loading' || typeof inventory === 'number')
  useEffect(() => {
    const map = mapRef.current
    if (!mapReady || !map || !useLiveGeo || !showInventory) return
    const source = map.getSource('health-inventory') as GeoJSONSource
    const controller = new AbortController()
    async function load() {
      try {
        const res = await fetch('/api/bellandur/healthcare-reference', { signal: controller.signal })
        if (!res.ok) throw new Error()
        const data = await res.json()
        if (data.routing_enabled !== false || data.type !== 'FeatureCollection' || !Array.isArray(data.features)) throw new Error()
        if (controller.signal.aborted) return
        source.setData(data)
        setInventory(data.features.length)
      } catch {
        if (!controller.signal.aborted) setInventory('failed')
      }
    }
    void load()
    return () => {
      controller.abort()
      inventoryPopupRef.current?.remove()
      if (mapRef.current === map && map.getSource('health-inventory')) source.setData({ type: 'FeatureCollection', features: [] })
    }
  }, [mapReady, useLiveGeo, showInventory])
  const useOsmBasemap =
    useLiveGeo &&
    hasPrimaryOsmAssets(basemap) &&
    isWithinBellandurBasemapExtent(mapData, basemap)
  const useFallbackBasemap =
    useLiveGeo && basemapLoaded && !useOsmBasemap

  const resolveStatus = useCallback(
    (id: string): RenderedAssetStatus => resolveAssetStatus(baselineData, id),
    [baselineData],
  )

  const roadMetadata = useOsmBasemap ? (basemap?.roadMetadata ?? null) : null

  const geoCollections = useMemo(() => {
    const closedBefore = new Set(before?.closed_road_ids ?? [])

    const roadsFeatures = (mapData?.roads.features ?? []).map((feature) => {
      const featureId = String(feature.id)
      const netRoad = indexes.networkRoadsById[featureId]
      const parallelKey = String(
        netRoad?.parallel_key ?? feature.properties.parallel_key ?? '0',
      )
      const exposure = netRoad?.exposure ?? feature.properties.exposure ?? 0
      const osmWay = netRoad?.osm_way ?? feature.properties.osm_way
      const meta = resolveRoadMetadata(osmWay, roadMetadata)
      const baseStatus = resolveStatus(featureId)
      const status: RenderedAssetStatus =
        before && closedBefore.has(featureId) && baseStatus === 'operational'
          ? 'restored'
          : baseStatus

      return {
        type: 'Feature' as const,
        id: `${featureId}__${parallelKey}`,
        geometry: feature.geometry,
        properties: {
          ...feature.properties,
          feature_id: featureId,
          edge_uid: `${featureId}__${parallelKey}`,
          parallel_key: parallelKey,
          exposure,
          tolerance: netRoad?.tolerance ?? feature.properties.tolerance,
          pump_id: netRoad?.pump_id ?? feature.properties.pump_id ?? null,
          hazard_source:
            netRoad?.hazard_source ?? feature.properties.hazard_source ?? null,
          road_class: meta.roadClass,
          highway: meta.highway,
          road_name: meta.roadName,
          status,
        },
      }
    })

    const zonesFeatures = (mapData?.zones.features ?? []).map((feature) => {
      const featureId = String(feature.id)
      const zoneAccess = baselineData?.zone_accessibility.find(
        (z) => z.zone_id === featureId,
      )
      const rawStatus: RenderedAssetStatus = zoneAccess
        ? zoneAccess.status === 'disconnected'
          ? 'direct_failure'
          : zoneAccess.status === 'delayed'
            ? 'cascading_failure'
            : 'operational'
        : 'baseline_unavailable'
      const status: RenderedAssetStatus =
        before &&
        rawStatus === 'operational' &&
        isZoneTimelyInSimulation(before, featureId) === false
          ? 'restored'
          : rawStatus

      return {
        type: 'Feature' as const,
        id: featureId,
        geometry: feature.geometry,
        properties: {
          ...feature.properties,
          feature_id: featureId,
          travel_min: zoneAccess?.travel_min ?? null,
          access_status: zoneAccess?.status ?? null,
          status,
        },
      }
    })

    const facilitiesFeatures: Array<{
      type: 'Feature'
      id: string
      geometry: { type: 'Point'; coordinates: [number, number] }
      properties: FacilityGeoProperties & {
        feature_id: string
        facility_category: FacilityCategory
        status: RenderedAssetStatus
      }
    }> = []
    const referenceFacilitiesFeatures: Array<{
      type: 'Feature'
      id: string
      geometry: { type: 'Point'; coordinates: [number, number] }
      properties: FacilityGeoProperties & {
        feature_id: string
        facility_category: FacilityCategory
      }
    }> = []

    for (const feature of mapData?.facilities.features ?? []) {
      const featureId = String(feature.id)
      const category = classifyFacilityCategory(
        feature.properties,
        indexes.networkFacilitiesById,
      )
      if (category === 'reference') {
        referenceFacilitiesFeatures.push({
          type: 'Feature',
          id: featureId,
          geometry: feature.geometry,
          properties: {
            ...feature.properties,
            feature_id: featureId,
            facility_category: category,
          },
        })
      } else {
        facilitiesFeatures.push({
          type: 'Feature',
          id: featureId,
          geometry: feature.geometry,
          properties: {
            ...feature.properties,
            feature_id: featureId,
            facility_category: category,
            status: resolveStatus(featureId),
          },
        })
      }
    }

    for (const feature of mapData?.reference_facilities?.features ?? []) {
      const featureId = String(feature.id)
      referenceFacilitiesFeatures.push({
        type: 'Feature',
        id: featureId,
        geometry: feature.geometry,
        properties: {
          ...feature.properties,
          feature_id: featureId,
          facility_category: 'reference',
        },
      })
    }

    const pumpFeaturesMap = new Map<
      string,
      {
        type: 'Feature'
        id: string
        geometry: { type: 'Point'; coordinates: [number, number] }
        properties: { feature_id: string; kind: 'pump'; status: RenderedAssetStatus }
      }
    >()
    const supplyFeaturesMap = new Map<
      string,
      {
        type: 'Feature'
        id: string
        geometry: { type: 'Point'; coordinates: [number, number] }
        properties: {
          feature_id: string
          kind: 'supply'
          status: RenderedAssetStatus
        }
      }
    >()

    for (const util of mapData?.utilities?.features ?? []) {
      const id = String(util.id)
      const coords = util.geometry?.coordinates
      if (!isValidCoordinatePair(coords)) continue
      if (util.properties.kind === 'pump') {
        pumpFeaturesMap.set(id, {
          type: 'Feature',
          id,
          geometry: { type: 'Point', coordinates: coords },
          properties: {
            feature_id: id,
            kind: 'pump',
            status: resolveStatus(id),
          },
        })
      } else if (util.properties.kind === 'supply') {
        supplyFeaturesMap.set(id, {
          type: 'Feature',
          id,
          geometry: { type: 'Point', coordinates: coords },
          properties: {
            feature_id: id,
            kind: 'supply',
            status: resolveStatus(id),
          },
        })
      }
    }

    for (const asset of networkData?.assets ?? []) {
      const id = String(asset.id)
      const coords = asset.geometry?.coordinates ?? asset.center
      if (!isValidCoordinatePair(coords)) continue
      if (asset.kind === 'pump' && !pumpFeaturesMap.has(id)) {
        pumpFeaturesMap.set(id, {
          type: 'Feature',
          id,
          geometry: { type: 'Point', coordinates: coords },
          properties: {
            feature_id: id,
            kind: 'pump',
            status: resolveStatus(id),
          },
        })
      } else if (asset.kind === 'supply' && !supplyFeaturesMap.has(id)) {
        supplyFeaturesMap.set(id, {
          type: 'Feature',
          id,
          geometry: { type: 'Point', coordinates: coords },
          properties: {
            feature_id: id,
            kind: 'supply',
            status: resolveStatus(id),
          },
        })
      }
    }

    return {
      roads: { type: 'FeatureCollection' as const, features: roadsFeatures },
      zones: { type: 'FeatureCollection' as const, features: zonesFeatures },
      facilities: {
        type: 'FeatureCollection' as const,
        features: facilitiesFeatures,
      },
      referenceFacilities: {
        type: 'FeatureCollection' as const,
        features: referenceFacilitiesFeatures,
      },
      pumps: {
        type: 'FeatureCollection' as const,
        features: Array.from(pumpFeaturesMap.values()),
      },
      supplies: {
        type: 'FeatureCollection' as const,
        features: Array.from(supplyFeaturesMap.values()),
      },
    }
  }, [
    baselineData,
    before,
    indexes.networkFacilitiesById,
    indexes.networkRoadsById,
    mapData,
    networkData?.assets,
    resolveStatus,
    roadMetadata,
  ])

  const hasAnyGeometry =
    geoCollections.roads.features.length > 0 ||
    geoCollections.zones.features.length > 0 ||
    geoCollections.facilities.features.length > 0 ||
    geoCollections.referenceFacilities.features.length > 0 ||
    geoCollections.pumps.features.length > 0 ||
    geoCollections.supplies.features.length > 0

  const fitMapToExtent = useCallback(
    (map: MapLibreMap, mode: 'core' | 'full') => {
      const bounds = new LngLatBounds()
      let count = 0

      if (mode === 'core') {
        if (mapData?.core && mapData.core.length === 4) {
          const [west, south, east, north] = mapData.core
          bounds.extend([west, south])
          bounds.extend([east, north])
          count += 2
        } else {
          for (const pointFeature of [
            ...geoCollections.zones.features,
            ...geoCollections.facilities.features,
            ...geoCollections.pumps.features,
            ...geoCollections.supplies.features,
          ]) {
            if (isValidCoordinatePair(pointFeature.geometry.coordinates)) {
              bounds.extend(pointFeature.geometry.coordinates)
              count += 1
            }
          }
        }
      }

      if (count === 0) {
        for (const road of geoCollections.roads.features) {
          for (const coord of road.geometry.coordinates) {
            if (isValidCoordinatePair(coord)) {
              bounds.extend(coord)
              count += 1
            }
          }
        }
        for (const pointFeature of [
          ...geoCollections.zones.features,
          ...geoCollections.facilities.features,
          ...geoCollections.pumps.features,
          ...geoCollections.supplies.features,
        ]) {
          if (isValidCoordinatePair(pointFeature.geometry.coordinates)) {
            bounds.extend(pointFeature.geometry.coordinates)
            count += 1
          }
        }
      }

      if (count > 0 && !bounds.isEmpty()) {
        map.fitBounds(bounds, {
          padding: mode === 'core' ? (dataMode === 'synthetic' ? 76 : 28) : 36,
          maxZoom: mode === 'core' ? 15.5 : 15.0,
          duration: prefersReducedMotion ? 0 : 320,
        })
      }
    },
    [dataMode, geoCollections, mapData, prefersReducedMotion],
  )

  // Initialize MapLibre instance & cartographic layer stack once
  useEffect(() => {
    const container = mapContainerRef.current
    if (!container) return

    setWorkerUrl(maplibreWorkerUrl)

    const map = new MapLibreMap({
      container,
      style: LOCAL_MAP_STYLE,
      center: [77.674, 12.93],
      zoom: 13.8,
      attributionControl: false,
    })

    mapRef.current = map
    appliedBasemapKeyRef.current = ''
    appliedDynamicRef.current = null
    appliedUtilityRef.current = null
    fittedDatasetKeyRef.current = ''

    const popup = new Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 12,
      className: 'resilitwin-map-popup',
    })
    hoverPopupRef.current = popup

    map.addControl(
      new ScaleControl({ maxWidth: 100, unit: 'metric' }),
      'bottom-left',
    )

    map.on('error', (event) => {
      const msg = event.error?.message || 'MapLibre rendering error.'
      setMapRuntimeError(msg)
    })

    map.on('load', () => {
      registerMapIcons(map)

      // Optional compressed .gz fallback layers (used only if public/basemap is unavailable)
      installFallbackContext(map)

      // Primary offline OSM basemap sources
      map.addSource('greenery', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addSource('water', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addSource('buildings', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addSource('context-roads', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addSource('study-boundary', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addSource('localities', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addSource('lake-label', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addSource('road-labels', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addSource('facility-labels', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addSource('synthetic-labels', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })

      // 1–2. Vegetation & Parks
      map.addLayer({
        id: 'greenery-vegetation',
        type: 'fill',
        source: 'greenery',
        filter: [
          '!',
          [
            'in',
            ['get', 'category'],
            ['literal', ['park', 'garden', 'recreation_ground', 'pitch']],
          ],
        ],
        paint: {
          'fill-color': '#E1ECE0',
          'fill-opacity': 0.9,
        },
      })

      map.addLayer({
        id: 'greenery-parks',
        type: 'fill',
        source: 'greenery',
        filter: [
          'in',
          ['get', 'category'],
          ['literal', ['park', 'garden', 'recreation_ground', 'pitch']],
        ],
        paint: {
          'fill-color': '#D1E4CE',
          'fill-opacity': 0.94,
        },
      })

      // 3–4. Water bodies (MultiPolygon preserving holes) & waterways
      map.addLayer({
        id: 'water-polygons',
        type: 'fill',
        source: 'water',
        filter: [
          'in',
          ['geometry-type'],
          ['literal', ['Polygon', 'MultiPolygon']],
        ],
        paint: {
          'fill-color': '#B4D7E5',
          'fill-opacity': 0.96,
        },
      })

      map.addLayer({
        id: 'water-outlines',
        type: 'line',
        source: 'water',
        filter: [
          'in',
          ['geometry-type'],
          ['literal', ['Polygon', 'MultiPolygon']],
        ],
        paint: {
          'line-color': '#85B6C9',
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.75, 15, 1.4],
        },
      })

      map.addLayer({
        id: 'waterway-lines',
        type: 'line',
        source: 'water',
        filter: ['==', ['geometry-type'], 'LineString'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#8EC0D4',
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.85, 15, 1.9],
          'line-dasharray': [3, 1.5],
          'line-opacity': 0.85,
        },
      })

      // 5. Progressive Building Footprints (kept >= z12 for Intel i3 rendering speed)
      map.addLayer({
        id: 'buildings-fill',
        type: 'fill',
        source: 'buildings',
        minzoom: 12.0,
        paint: {
          'fill-color': '#E8E6E1',
          'fill-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            12.0,
            0.42,
            13.8,
            0.7,
            15.0,
            0.88,
          ],
        },
      })

      map.addLayer({
        id: 'buildings-outline',
        type: 'line',
        source: 'buildings',
        minzoom: 14.0,
        paint: {
          'line-color': '#D2CFC8',
          'line-width': 0.75,
          'line-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            14.0,
            0.4,
            15.2,
            0.9,
          ],
        },
      })

      // 6. Background Context Roads (non-modeled surrounding street fabric)
      map.addLayer({
        id: 'context-roads-layer',
        type: 'line',
        source: 'context-roads',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#E3E2DD',
          'line-opacity': 0.85,
          'line-width': [
            'interpolate',
            ['linear'],
            ['zoom'],
            11,
            [
              'match',
              ['get', 'road_class'],
              'motorway_trunk',
              1.4,
              'primary',
              1.1,
              'secondary',
              0.85,
              0.45,
            ],
            14,
            [
              'match',
              ['get', 'road_class'],
              'motorway_trunk',
              2.6,
              'primary',
              2.0,
              'secondary',
              1.5,
              0.85,
            ],
          ],
        },
      })

      // 7. Study Area Boundary
      map.addLayer({
        id: 'study-boundary-layer',
        type: 'line',
        source: 'study-boundary',
        paint: {
          'line-color': '#60716B',
          'line-width': 1.25,
          'line-opacity': 0.45,
          'line-dasharray': [4, 3],
        },
      })

      // 8. Sankar's Synthetic Utility Overlays (400m flood stress circles + grid-pump dashed links)
      installUtilityOverlays(map)

      // 9. Modeled Road Network Sources & Layers
      map.addSource('roads', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
        promoteId: 'edge_uid',
      })
      map.addSource('route-historical', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addSource('route-current', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addSource('cascade-roads', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addSource('cascade-points', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addSource('cascade-chain-links', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addSource('cascade-chain-nodes', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addSource('zones', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
        promoteId: 'feature_id',
      })
      map.addSource('supplies', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
        promoteId: 'feature_id',
      })
      map.addSource('pumps', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
        promoteId: 'feature_id',
      })
      map.addSource('reference-facilities', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
        promoteId: 'feature_id',
      })
      map.addSource('facilities', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
        promoteId: 'feature_id',
      })

      map.addLayer({
        id: 'roads-selected',
        type: 'line',
        source: 'roads',
        filter: ['==', ['get', 'feature_id'], ''],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#103D35',
          'line-width': [
            'interpolate',
            ['linear'],
            ['zoom'],
            11,
            6,
            15,
            10,
            17,
            14,
          ],
          'line-opacity': 0.25,
        },
      })

      map.addLayer({
        id: 'roads-casing',
        type: 'line',
        source: 'roads',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#FFFFFF',
          'line-opacity': 0.95,
          'line-width': ROAD_CASING_WIDTH_EXPRESSION,
          'line-offset': [
            'case',
            ['!=', ['get', 'parallel_key'], '0'],
            2.5,
            0,
          ],
        },
      })

      map.addLayer({
        id: 'roads-layer',
        type: 'line',
        source: 'roads',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ROAD_COLOR_EXPRESSION,
          'line-opacity': 0.94,
          'line-width': ROAD_WIDTH_EXPRESSION,
          'line-offset': [
            'case',
            ['!=', ['get', 'parallel_key'], '0'],
            2.5,
            0,
          ],
        },
      })

      map.addLayer({
        id: 'roads-hazard',
        type: 'line',
        source: 'roads',
        filter: ['>=', ['coalesce', ['get', 'exposure'], 0], 0.5],
        layout: { 'line-cap': 'butt', 'line-join': 'round' },
        paint: {
          'line-color': '#B7791F',
          'line-opacity': 0.45,
          'line-dasharray': [2, 2],
          'line-width': ROAD_WIDTH_EXPRESSION,
          'line-offset': [
            'case',
            ['!=', ['get', 'parallel_key'], '0'],
            2.5,
            0,
          ],
        },
      })

      // 9a. Progressive Cascade Failure Playback & Selected Dependency Chain Layers
      map.addLayer({
        id: 'cascade-roads-active',
        type: 'line',
        source: 'cascade-roads',
        filter: ['==', ['get', 'is_current'], true],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#D97706',
          'line-opacity': 0.38,
          'line-width': 9,
          'line-offset': [
            'case',
            ['!=', ['get', 'parallel_key'], '0'],
            2.5,
            0,
          ],
        },
      })

      map.addLayer({
        id: 'cascade-roads-revealed',
        type: 'line',
        source: 'cascade-roads',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': [
            'match',
            ['get', 'failure_kind'],
            'direct_failure',
            '#C13F3F',
            'cascading_failure',
            '#D97706',
            '#C13F3F',
          ],
          'line-opacity': 0.96,
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 2.2, 15, 4.4],
          'line-offset': [
            'case',
            ['!=', ['get', 'parallel_key'], '0'],
            2.5,
            0,
          ],
        },
      })

      map.addLayer({
        id: 'cascade-chain-links',
        type: 'line',
        source: 'cascade-chain-links',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': [
            'match',
            ['get', 'direction'],
            'upstream',
            '#D97706',
            '#9B2C2C',
          ],
          'line-width': 2.2,
          'line-dasharray': [3, 2],
          'line-opacity': 0.88,
        },
      })

      map.addLayer({
        id: 'cascade-chain-nodes',
        type: 'circle',
        source: 'cascade-chain-nodes',
        paint: {
          'circle-radius': 14,
          'circle-color': [
            'match',
            ['get', 'role'],
            'upstream',
            '#D97706',
            '#C13F3F',
          ],
          'circle-opacity': 0.18,
          'circle-stroke-width': 2,
          'circle-stroke-color': [
            'match',
            ['get', 'role'],
            'upstream',
            '#D97706',
            '#C13F3F',
          ],
        },
      })

      map.addLayer({
        id: 'cascade-points-active',
        type: 'circle',
        source: 'cascade-points',
        filter: ['==', ['get', 'is_current'], true],
        paint: {
          'circle-radius': 20,
          'circle-color': '#D97706',
          'circle-opacity': 0.3,
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#D97706',
        },
      })

      map.addLayer({
        id: 'cascade-points-revealed',
        type: 'circle',
        source: 'cascade-points',
        paint: {
          'circle-radius': 14,
          'circle-color': [
            'match',
            ['get', 'failure_kind'],
            'direct_failure',
            '#C13F3F',
            '#D97706',
          ],
          'circle-opacity': 0.22,
          'circle-stroke-width': 2.5,
          'circle-stroke-color': [
            'match',
            ['get', 'failure_kind'],
            'direct_failure',
            '#C13F3F',
            '#D97706',
          ],
        },
      })

      // 9b. Dedicated Healthcare Accessibility Route Layers (no full road rebuild on selection)
      map.addLayer({
        id: 'route-historical-casing',
        type: 'line',
        source: 'route-historical',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#FFFFFF',
          'line-opacity': 0.72,
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 4.2, 15, 6.2],
        },
      })

      map.addLayer({
        id: 'route-historical-line',
        type: 'line',
        source: 'route-historical',
        layout: { 'line-cap': 'butt', 'line-join': 'round' },
        paint: {
          'line-color': '#5B7B8C',
          'line-opacity': 0.72,
          'line-dasharray': [2, 2.5],
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 2.4, 15, 3.8],
        },
      })

      map.addLayer({
        id: 'route-current-casing',
        type: 'line',
        source: 'route-current',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#FFFFFF',
          'line-opacity': 0.96,
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 5.5, 15, 8.5],
        },
      })

      map.addLayer({
        id: 'route-current-baseline-line',
        type: 'line',
        source: 'route-current',
        filter: ['==', ['get', 'route_kind'], 'baseline'],
        layout: { 'line-cap': 'butt', 'line-join': 'round' },
        paint: {
          'line-color': ROUTE_COLORS.baseline,
          'line-opacity': 0.92,
          'line-dasharray': [2.5, 2],
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 3.0, 15, 5.0],
        },
      })

      map.addLayer({
        id: 'route-current-line',
        type: 'line',
        source: 'route-current',
        filter: ['!=', ['get', 'route_kind'], 'baseline'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': [
            'match',
            ['get', 'route_kind'],
            'timely',
            ROUTE_COLORS.timely,
            'delayed',
            ROUTE_COLORS.delayed,
            'restored',
            ROUTE_COLORS.restored,
            ROUTE_COLORS.timely,
          ],
          'line-opacity': 0.96,
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 3.4, 15, 5.4],
        },
      })

      // 10. Infrastructure Markers (zones, supplies, pumps, facilities)
      map.addLayer({
        id: 'zones-selected',
        type: 'circle',
        source: 'zones',
        filter: ['==', ['get', 'feature_id'], ''],
        paint: {
          'circle-radius': 13,
          'circle-color': '#103D35',
          'circle-opacity': 0.22,
          'circle-stroke-width': 2,
          'circle-stroke-color': '#103D35',
          'circle-stroke-opacity': 0.65,
        },
      })

      map.addLayer({
        id: 'zones-layer',
        type: 'circle',
        source: 'zones',
        paint: {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['zoom'],
            11,
            4,
            14,
            6,
            17,
            8,
          ],
          'circle-color': '#FCFDFA',
          'circle-stroke-width': 2.25,
          'circle-stroke-color': STATUS_COLOR_MATCH,
        },
      })

      map.addLayer({
        id: 'zones-disconnected-selected',
        type: 'symbol',
        source: 'zones',
        filter: ['==', ['get', 'feature_id'], ''],
        layout: {
          'icon-image': 'zone-disconnected',
          'icon-size': ['interpolate', ['linear'], ['zoom'], 11, 0.72, 15, 0.94],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      })

      map.addLayer({
        id: 'supplies-selected',
        type: 'circle',
        source: 'supplies',
        filter: ['==', ['get', 'feature_id'], ''],
        paint: {
          'circle-radius': 16,
          'circle-color': '#103D35',
          'circle-opacity': 0.22,
        },
      })

      map.addLayer({
        id: 'supplies-layer',
        type: 'symbol',
        source: 'supplies',
        layout: {
          'icon-image': ['concat', 'supply-', ['get', 'status']],
          'icon-size': [
            'interpolate',
            ['linear'],
            ['zoom'],
            11,
            0.72,
            15,
            0.96,
          ],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      })

      map.addLayer({
        id: 'pumps-selected',
        type: 'circle',
        source: 'pumps',
        filter: ['==', ['get', 'feature_id'], ''],
        paint: {
          'circle-radius': 16,
          'circle-color': '#103D35',
          'circle-opacity': 0.22,
        },
      })

      map.addLayer({
        id: 'pumps-layer',
        type: 'symbol',
        source: 'pumps',
        layout: {
          'icon-image': ['concat', 'pump-', ['get', 'status']],
          'icon-size': [
            'interpolate',
            ['linear'],
            ['zoom'],
            11,
            0.76,
            15,
            1.02,
          ],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      })

      map.addLayer({
        id: 'reference-facilities-selected',
        type: 'circle',
        source: 'reference-facilities',
        filter: ['==', ['get', 'feature_id'], ''],
        paint: {
          'circle-radius': 15,
          'circle-color': '#60716B',
          'circle-opacity': 0.22,
        },
      })

      map.addLayer({
        id: 'reference-facilities-layer',
        type: 'symbol',
        source: 'reference-facilities',
        layout: {
          'icon-image': 'facility-ref',
          'icon-size': [
            'interpolate',
            ['linear'],
            ['zoom'],
            11,
            0.78,
            15,
            0.96,
          ],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      })

      map.addLayer({
        id: 'facilities-route-target',
        type: 'circle',
        source: 'facilities',
        filter: ['==', ['get', 'feature_id'], ''],
        paint: {
          'circle-radius': 23,
          'circle-color': '#00877D',
          'circle-opacity': 0.2,
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#00877D',
        },
      })

      map.addLayer({
        id: 'facilities-selected',
        type: 'circle',
        source: 'facilities',
        filter: ['==', ['get', 'feature_id'], ''],
        paint: {
          'circle-radius': 19,
          'circle-color': '#103D35',
          'circle-opacity': 0.24,
        },
      })

      map.addLayer({
        id: 'facilities-layer',
        type: 'symbol',
        source: 'facilities',
        layout: {
          'icon-image': [
            'concat',
            [
              'match',
              ['get', 'facility_category'],
              'emergency_directory',
              'facility-dir-',
              'facility-osm-',
            ],
            ['get', 'status'],
          ],
          'icon-size': [
            'interpolate',
            ['linear'],
            ['zoom'],
            11,
            0.86,
            15,
            1.1,
          ],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      })

      // 11. Geographic & Facility Labels (Canvas sprites with native collision avoidance)
      map.addLayer({
        id: 'facility-labels-layer',
        type: 'symbol',
        source: 'facility-labels',
        layout: {
          'icon-image': ['get', 'sprite_id'],
          'icon-anchor': 'top',
          'icon-offset': [0, 14],
          'icon-allow-overlap': false,
          'icon-padding': 4,
        },
      })
      map.addLayer({
        id: 'synthetic-labels-layer',
        type: 'symbol',
        source: 'synthetic-labels',
        layout: {
          'icon-image': ['get', 'sprite_id'],
          'icon-anchor': 'bottom',
          'icon-offset': [0, -10],
          'icon-allow-overlap': true,
          'icon-padding': 4,
        },
      })
      map.addLayer({
        id: 'road-labels-layer',
        type: 'symbol',
        source: 'road-labels',
        minzoom: 13.6,
        layout: {
          'icon-image': ['get', 'sprite_id'],
          'symbol-sort-key': ['get', 'sort_key'],
          'icon-allow-overlap': false,
          'icon-padding': 10,
        },
      })

      map.addLayer({
        id: 'lake-label-layer',
        type: 'symbol',
        source: 'lake-label',
        layout: {
          'icon-image': ['get', 'sprite_id'],
          'icon-allow-overlap': false,
          'icon-padding': 4,
        },
      })

      map.addLayer({
        id: 'localities-layer',
        type: 'symbol',
        source: 'localities',
        layout: {
          'icon-image': ['get', 'sprite_id'],
          'symbol-sort-key': ['get', 'sort_key'],
          'icon-allow-overlap': false,
          'icon-padding': 8,
        },
      })

      // Optional OSM inventory. Keep outside routed facilities and asset indexes.
      map.addSource('health-inventory', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      map.addLayer({
        id: 'inventory-area', type: 'fill', source: 'health-inventory',
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'fill-color': '#9333ea', 'fill-opacity': 0.32, 'fill-outline-color': '#581c87' },
      }, 'reference-facilities-selected')
      map.addLayer({
        id: 'inventory-point', type: 'circle', source: 'health-inventory',
        filter: ['==', ['geometry-type'], 'Point'],
        paint: { 'circle-color': '#7e22ce', 'circle-radius': 5, 'circle-stroke-width': 2, 'circle-stroke-color': '#fff' },
      }, 'reference-facilities-selected')

      const interactiveLayers: Array<{
        layerId: string
        kind: SelectedAssetRef['kind']
      }> = [
        { layerId: 'facilities-layer', kind: 'facility' },
        { layerId: 'reference-facilities-layer', kind: 'reference_facility' },
        { layerId: 'pumps-layer', kind: 'pump' },
        { layerId: 'supplies-layer', kind: 'supply' },
        { layerId: 'zones-layer', kind: 'zone' },
        { layerId: 'roads-layer', kind: 'road' },
      ]

      map.on('mousemove', (event: MapMouseEvent) => {
        const hits = map.queryRenderedFeatures(event.point, {
          layers: interactiveLayers.map((l) => l.layerId),
        }) as MapGeoJSONFeature[]

        if (!hits.length) {
          map.getCanvas().style.cursor = ''
          popup.remove()
          return
        }

        map.getCanvas().style.cursor = 'pointer'
        const hit = hits[0]
        const props = hit.properties ?? {}
        const layerMatch = interactiveLayers.find(
          (l) => l.layerId === hit.layer.id,
        )
        if (!layerMatch) return

        const status =
          (props.status as RenderedAssetStatus) ?? 'baseline_unavailable'
        const statusText = STATUS_LABEL[status] ?? status

        let title = String(props.feature_id ?? '')
        let subtitle = statusText

        if (layerMatch.kind === 'facility') {
          title = String(props.name || props.feature_id)
          const cat =
            (props.facility_category as FacilityCategory) ?? 'emergency_osm'
          subtitle = `${FACILITY_CATEGORY_LABEL[cat]} · ${statusText}`
        } else if (layerMatch.kind === 'reference_facility') {
          title = String(props.name || props.feature_id)
          subtitle = FACILITY_CATEGORY_LABEL.reference
        } else if (layerMatch.kind === 'pump') {
          subtitle = `Drainage Pump · ${statusText}`
        } else if (layerMatch.kind === 'supply') {
          subtitle = `Power Supply · ${statusText}`
        } else if (layerMatch.kind === 'zone') {
          const travel =
            typeof props.travel_min === 'number'
              ? ` · ${props.travel_min.toFixed(1)} min`
              : ''
          const acc =
            status === 'restored'
              ? 'newly timely'
              : props.access_status
                ? String(props.access_status)
                : statusText
          subtitle = `Residential Origin · ${acc}${travel}`
        } else if (layerMatch.kind === 'road') {
          title = String(props.road_name || props.feature_id)
          const cls = props.highway ? String(props.highway) : 'road'
          const exp =
            typeof props.exposure === 'number'
              ? ` · exp ${props.exposure.toFixed(1)}`
              : ''
          subtitle = `${cls}${exp} · ${statusText}`
        }

        popup
          .setLngLat(event.lngLat)
          .setHTML(
            `<div style="font-size:12px;line-height:1.35;"><div style="font-weight:600;color:#172522;">${escapeHtml(title)}</div><div style="font-size:11px;color:#454745;">${escapeHtml(subtitle)}</div></div>`,
          )
          .addTo(map)
      })

      container.addEventListener('mouseleave', () => {
        map.getCanvas().style.cursor = ''
        popup.remove()
      })

      const inventoryPopup = new Popup({ closeOnClick: false, maxWidth: '250px' })
      inventoryPopupRef.current = inventoryPopup
      map.on('click', (event: MapMouseEvent) => {
        const hits = map.queryRenderedFeatures(event.point, {
          layers: [...interactiveLayers.map((l) => l.layerId), 'inventory-point', 'inventory-area'],
        }) as MapGeoJSONFeature[]

        inventoryPopup.remove()
        if (hits[0]?.source === 'health-inventory') {
          popup.remove()
          const info = hits[0].properties
          const card = document.createElement('div')
          card.style.cssText = 'color:#33164b;padding:5px;line-height:1.5'
          const title = document.createElement('strong')
          title.textContent = info.name
          card.append(title, document.createElement('br'), 'Reference only · Services unverified',
            document.createElement('br'), 'Distance to road node: ' + Number(info.snap_m).toFixed(1) + ' m',
            document.createElement('br'), info.source)
          inventoryPopup.setLngLat(event.lngLat).setDOMContent(card).addTo(map)
          return
        }
        if (!hits.length) {
          onSelectAssetRef.current(null)
          return
        }

        const topHit = hits[0]
        const layerMatch = interactiveLayers.find(
          (l) => l.layerId === topHit.layer.id,
        )
        const featureId = topHit.properties?.feature_id
        if (layerMatch && typeof featureId === 'string') {
          onSelectAssetRef.current({ kind: layerMatch.kind, id: featureId })
        }
      })

      setMapReady(true)
    })

    const resizeObserver = new ResizeObserver(() => {
      map.resize()
    })
    resizeObserver.observe(container)

    return () => {
      resizeObserver.disconnect()
      popup.remove()
      hoverPopupRef.current = null
      setMapReady(false)
      map.remove()
      mapRef.current = null
    }
  }, [])

  // Fallback to Sankar's compressed .geojson.gz only if primary OSM basemap is missing
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || !useFallbackBasemap) return
    const controller = new AbortController()
    const clear = loadCompressedContextFallback(map, controller.signal)
    return () => {
      controller.abort()
      clear()
    }
  }, [mapReady, useFallbackBasemap])

  // Sync utility overlays (grid-pump dashed links + 400m flood stress circles)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    const prev = appliedUtilityRef.current
    const visible = Boolean(useLiveGeo && layerVisibility.utilities)
    if (
      prev &&
      prev.net === networkData &&
      prev.base === baselineData &&
      prev.visible === visible &&
      prev.live === useLiveGeo
    ) {
      return
    }
    appliedUtilityRef.current = {
      net: networkData,
      base: baselineData,
      visible,
      live: useLiveGeo,
    }
    const source = map.getSource('utilities') as GeoJSONSource | undefined
    source?.setData(
      visible
        ? utilities(networkData, baselineData)
        : { type: 'FeatureCollection', features: [] },
    )
  }, [baselineData, layerVisibility.utilities, mapReady, networkData, useLiveGeo])

  // Sync static offline OSM basemap sources ONCE when basemap availability changes
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return

    const basemapKey = useOsmBasemap
      ? `osm:${basemap?.metadata?.extracted_utc ?? 'loaded'}:${mapData?.dataset_version ?? ''}`
      : 'none'
    if (appliedBasemapKeyRef.current === basemapKey) return
    appliedBasemapKeyRef.current = basemapKey

    const emptyFc = { type: 'FeatureCollection' as const, features: [] }

    if (useOsmBasemap && basemap) {
      // Prevent duplicate rendering with fallback compressed context when primary OSM basemap is active
      ;(map.getSource('fallback-context') as GeoJSONSource | undefined)?.setData(
        emptyFc,
      )
    }

    if (!useOsmBasemap || !basemap) {
      ;(map.getSource('greenery') as GeoJSONSource | undefined)?.setData(emptyFc)
      ;(map.getSource('water') as GeoJSONSource | undefined)?.setData(emptyFc)
      ;(map.getSource('buildings') as GeoJSONSource | undefined)?.setData(
        emptyFc,
      )
      ;(map.getSource('context-roads') as GeoJSONSource | undefined)?.setData(
        emptyFc,
      )
      ;(map.getSource('study-boundary') as GeoJSONSource | undefined)?.setData(
        emptyFc,
      )
      ;(map.getSource('localities') as GeoJSONSource | undefined)?.setData(
        emptyFc,
      )
      ;(map.getSource('lake-label') as GeoJSONSource | undefined)?.setData(
        emptyFc,
      )
      ;(map.getSource('road-labels') as GeoJSONSource | undefined)?.setData(
        emptyFc,
      )
      return
    }

    ;(map.getSource('greenery') as GeoJSONSource | undefined)?.setData(
      basemap.greenery ?? emptyFc,
    )
    ;(map.getSource('water') as GeoJSONSource | undefined)?.setData(
      basemap.water ?? emptyFc,
    )
    ;(map.getSource('buildings') as GeoJSONSource | undefined)?.setData(
      basemap.buildings ?? emptyFc,
    )
    ;(map.getSource('context-roads') as GeoJSONSource | undefined)?.setData(
      basemap.contextRoads ?? emptyFc,
    )

    if (mapData?.buffer && mapData.buffer.length === 4) {
      const [w, s, e, n] = mapData.buffer
      ;(map.getSource('study-boundary') as GeoJSONSource | undefined)?.setData({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            id: 'bellandur-modeled-boundary',
            geometry: {
              type: 'LineString',
              coordinates: [
                [w, s],
                [e, s],
                [e, n],
                [w, n],
                [w, s],
              ],
            },
            properties: {},
          },
        ],
      })
    } else {
      ;(map.getSource('study-boundary') as GeoJSONSource | undefined)?.setData(
        emptyFc,
      )
    }

    const localityFeatures = (basemap.localities?.features ?? []).map((loc) => {
      const spriteId = `label-loc-${loc.id}`
      const place = loc.properties.place
      const isMajor = place === 'suburb' || place === 'quarter'
      registerTextSprite(map, spriteId, loc.properties.name, {
        font: isMajor
          ? '600 12px Manrope, Inter, system-ui, sans-serif'
          : '500 10.5px Inter, system-ui, sans-serif',
        fillColor: isMajor ? '#172522' : '#454745',
        haloColor: '#F4F5F2',
        haloWidth: 3.5,
      })
      const sortKey = place === 'suburb' ? 1 : place === 'quarter' ? 2 : 3
      return {
        ...loc,
        properties: {
          ...loc.properties,
          sprite_id: spriteId,
          sort_key: sortKey,
        },
      }
    })
    ;(map.getSource('localities') as GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: localityFeatures,
    })

    const lakeFeature = basemap.water?.features.find((f) =>
      String(f.properties.name ?? '')
        .toLowerCase()
        .includes('bellandur'),
    )
    const lakePt = lakeFeature
      ? computePolygonLabelPoint(lakeFeature.geometry)
      : null
    if (lakePt && lakeFeature?.properties.name) {
      const lakeSpriteId = 'label-lake-bellandur'
      registerTextSprite(map, lakeSpriteId, lakeFeature.properties.name, {
        font: 'italic 600 12px Inter, system-ui, sans-serif',
        fillColor: '#295F73',
        haloColor: '#B4D7E5',
        haloWidth: 3.5,
      })
      ;(map.getSource('lake-label') as GeoJSONSource | undefined)?.setData({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            id: 'bellandur-lake-label',
            geometry: { type: 'Point', coordinates: lakePt },
            properties: { sprite_id: lakeSpriteId },
          },
        ],
      })
    } else {
      ;(map.getSource('lake-label') as GeoJSONSource | undefined)?.setData(
        emptyFc,
      )
    }

    const bestByName = new Map<
      string,
      {
        name: string
        rank: number
        length: number
        midpoint: [number, number]
      }
    >()

    for (const road of geoCollections.roads.features) {
      const roadName = road.properties.road_name
      if (!roadName) continue
      const cls = road.properties.road_class as RoadHierarchyClass
      const rank = ROAD_LABEL_RANK[cls]
      if (rank > 4) continue
      const coords = road.geometry.coordinates
      if (coords.length < 2) continue
      const mid = coords[Math.floor(coords.length / 2)]
      if (!isValidCoordinatePair(mid)) continue
      const len = Number(road.properties.length_m ?? 0)
      const prev = bestByName.get(roadName)
      if (!prev || rank < prev.rank || (rank === prev.rank && len > prev.length)) {
        bestByName.set(roadName, { name: roadName, rank, length: len, midpoint: mid })
      }
    }

    const selectedRoadLabels = Array.from(bestByName.values())
      .sort((a, b) => a.rank - b.rank || b.length - a.length)
      .slice(0, 28)
      .map((item, idx) => {
        const spriteId = `label-road-${idx}`
        const display =
          item.name.length > 26 ? `${item.name.slice(0, 25)}…` : item.name
        registerTextSprite(map, spriteId, display, {
          font: '500 10px Inter, system-ui, sans-serif',
          fillColor: '#3A4A46',
          haloColor: '#FCFDFA',
          haloWidth: 3.0,
        })
        return {
          type: 'Feature' as const,
          id: spriteId,
          geometry: { type: 'Point' as const, coordinates: item.midpoint },
          properties: {
            sprite_id: spriteId,
            sort_key: item.rank,
          },
        }
      })

    ;(map.getSource('road-labels') as GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: selectedRoadLabels,
    })
  }, [
    basemap,
    geoCollections.roads.features,
    mapData?.buffer,
    mapData?.dataset_version,
    mapReady,
    useOsmBasemap,
  ])

  // Sync dynamic dataset/simulation GeoJSON ONLY when references actually change
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return

    const prev = appliedDynamicRef.current
    if (
      prev &&
      prev.mode === dataMode &&
      prev.map === mapData &&
      prev.net === networkData &&
      prev.base === baselineData &&
      prev.before === before &&
      prev.roadMeta === roadMetadata
    ) {
      return
    }
    appliedDynamicRef.current = {
      mode: dataMode,
      map: mapData,
      net: networkData,
      base: baselineData,
      before,
      roadMeta: roadMetadata,
    }
    hoverPopupRef.current?.remove()
    inventoryPopupRef.current?.remove()

    ;(map.getSource('roads') as GeoJSONSource | undefined)?.setData(
      geoCollections.roads,
    )
    ;(map.getSource('zones') as GeoJSONSource | undefined)?.setData(
      geoCollections.zones,
    )
    ;(map.getSource('facilities') as GeoJSONSource | undefined)?.setData(
      geoCollections.facilities,
    )
    ;(map.getSource('reference-facilities') as GeoJSONSource | undefined)?.setData(
      geoCollections.referenceFacilities,
    )
    ;(map.getSource('pumps') as GeoJSONSource | undefined)?.setData(
      geoCollections.pumps,
    )
    ;(map.getSource('supplies') as GeoJSONSource | undefined)?.setData(
      geoCollections.supplies,
    )

    const facilityLabelFeatures = geoCollections.facilities.features.map((f) => {
      const spriteId = `label-fac-${dataMode}-${f.properties.facility_category}-${f.id}`
      const tag =
        f.properties.source === 'synthetic'
          ? 'Synthetic Facility'
          : f.properties.facility_category === 'emergency_directory'
            ? 'Emergency · Directory'
            : 'Emergency · OSM'
      const labelText = `${f.properties.name || f.id} (${tag})`
      registerTextSprite(map, spriteId, labelText, {
        font: '600 10.5px Manrope, Inter, system-ui, sans-serif',
        fillColor: '#103D35',
        haloColor: '#FFFFFF',
        haloWidth: 3.5,
      })
      return {
        type: 'Feature' as const,
        id: spriteId,
        geometry: f.geometry,
        properties: { sprite_id: spriteId },
      }
    })
    ;(map.getSource('facility-labels') as GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: facilityLabelFeatures,
    })

    const syntheticLabelFeatures =
      dataMode === 'synthetic'
        ? [
            ...geoCollections.zones.features.map((z) => {
              const travel =
                typeof z.properties.travel_min === 'number'
                  ? ` (${z.properties.travel_min}m)`
                  : ' (disconnected)'
              const spriteId = `label-syn-zone-${z.id}-${typeof z.properties.travel_min === 'number' ? z.properties.travel_min : 'disc'}`
              registerTextSprite(map, spriteId, `Zone ${z.id}${travel}`, {
                font: '600 10.5px Manrope, Inter, system-ui, sans-serif',
                fillColor:
                  z.properties.access_status === 'disconnected'
                    ? '#9B2C2C'
                    : z.properties.status === 'restored'
                      ? '#5B21B6'
                      : '#172522',
                haloColor: '#FFFFFF',
                haloWidth: 3.5,
              })
              return {
                type: 'Feature' as const,
                id: spriteId,
                geometry: z.geometry,
                properties: { sprite_id: spriteId },
              }
            }),
            ...geoCollections.roads.features
              .filter((r) => r.geometry.coordinates.length >= 2)
              .map((r) => {
                const coords = r.geometry.coordinates
                const start = coords[0]
                const end = coords[coords.length - 1]
                const mid: [number, number] = [
                  (start[0] + end[0]) / 2,
                  (start[1] + end[1]) / 2,
                ]
                const roadId = String(r.properties.feature_id)
                const spriteId = `label-syn-road-${roadId}-${r.properties.status}`
                const suffix =
                  r.properties.status === 'direct_failure' ||
                  r.properties.status === 'cascading_failure'
                    ? ' (closed)'
                    : r.properties.status === 'restored'
                      ? ' (reopened)'
                      : ''
                registerTextSprite(map, spriteId, `${roadId}${suffix}`, {
                  font: '600 10px Inter, system-ui, sans-serif',
                  fillColor:
                    suffix === ' (closed)'
                      ? '#9B2C2C'
                      : suffix === ' (reopened)'
                        ? '#5B21B6'
                        : '#3A4A46',
                  haloColor: '#FCFDFA',
                  haloWidth: 3.2,
                })
                return {
                  type: 'Feature' as const,
                  id: spriteId,
                  geometry: { type: 'Point' as const, coordinates: mid },
                  properties: { sprite_id: spriteId },
                }
              }),
          ]
        : []
    ;(map.getSource('synthetic-labels') as GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: syntheticLabelFeatures,
    })
  }, [
    baselineData,
    before,
    dataMode,
    geoCollections,
    mapData,
    mapReady,
    networkData,
    roadMetadata,
  ])

  // Sync layer visibility
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return

    const setVis = (layerId: string, visible: boolean) => {
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, 'visibility', visible ? 'visible' : 'none')
      }
    }

    setVis('buildings-fill', useOsmBasemap && layerVisibility.buildings)
    setVis('buildings-outline', useOsmBasemap && layerVisibility.buildings)
    setVis('fallback-buildings', !useOsmBasemap && layerVisibility.buildings)

    setVis('greenery-vegetation', useOsmBasemap && layerVisibility.greenery)
    setVis('greenery-parks', useOsmBasemap && layerVisibility.greenery)
    setVis('fallback-green', !useOsmBasemap && layerVisibility.greenery)

    setVis('water-polygons', useOsmBasemap && layerVisibility.water)
    setVis('water-outlines', useOsmBasemap && layerVisibility.water)
    setVis('waterway-lines', useOsmBasemap && layerVisibility.water)
    setVis('fallback-water', !useOsmBasemap && layerVisibility.water)

    setVis('context-roads-layer', useOsmBasemap && layerVisibility.roads)
    setVis('study-boundary-layer', useOsmBasemap && layerVisibility.roads)
    setVis('fallback-streets', !useOsmBasemap && layerVisibility.roads)
    setVis('fallback-major', !useOsmBasemap && layerVisibility.roads)
    setVis('roads-casing', layerVisibility.roads)
    setVis('roads-layer', layerVisibility.roads)
    setVis('roads-hazard', layerVisibility.roads)
    setVis('roads-selected', layerVisibility.roads)
    setVis('cascade-roads-revealed', layerVisibility.roads)
    setVis('cascade-roads-active', layerVisibility.roads)
    setVis('cascade-points-revealed', layerVisibility.infrastructure)
    setVis('cascade-points-active', layerVisibility.infrastructure)
    setVis('cascade-chain-links', layerVisibility.infrastructure)
    setVis('cascade-chain-nodes', layerVisibility.infrastructure)

    setVis('route-historical-casing', layerVisibility.routes)
    setVis('route-historical-line', layerVisibility.routes)
    setVis('route-current-casing', layerVisibility.routes)
    setVis('route-current-baseline-line', layerVisibility.routes)
    setVis('route-current-line', layerVisibility.routes)
    setVis('facilities-route-target', layerVisibility.routes && layerVisibility.infrastructure)

    setVis('road-labels-layer', useOsmBasemap && layerVisibility.labels)
    setVis('lake-label-layer', useOsmBasemap && layerVisibility.labels)
    setVis('localities-layer', useOsmBasemap && layerVisibility.labels)
    setVis('facility-labels-layer', layerVisibility.infrastructure)
    setVis('synthetic-labels-layer', dataMode === 'synthetic' && layerVisibility.infrastructure)

    setVis('zones-layer', layerVisibility.infrastructure)
    setVis('zones-selected', layerVisibility.infrastructure)
    setVis('zones-disconnected-selected', layerVisibility.infrastructure)
    setVis('reference-facilities-layer', layerVisibility.infrastructure)
    setVis('reference-facilities-selected', layerVisibility.infrastructure)
    setVis('facilities-layer', layerVisibility.infrastructure)
    setVis('facilities-selected', layerVisibility.infrastructure)
    setVis('pumps-layer', layerVisibility.infrastructure)
    setVis('pumps-selected', layerVisibility.infrastructure)
    setVis('supplies-layer', layerVisibility.infrastructure)
    setVis('supplies-selected', layerVisibility.infrastructure)

    setVis('utility-stress-areas', layerVisibility.utilities)
    setVis('utility-stress-outlines', layerVisibility.utilities)
    setVis('utility-grid-links', layerVisibility.utilities)
  }, [dataMode, layerVisibility, mapReady, useOsmBasemap])

  // Reconstruct route exclusively for the selected residential zone without rebuilding roads
  const activeRoute: ReconstructedRoute | null = useMemo(() => {
    if (!selectedAsset || selectedAsset.kind !== 'zone' || !mapData) return null
    return reconstructZoneRoute({
      zoneId: selectedAsset.id,
      roadFeaturesById: indexes.roadFeaturesById,
      currentResult: baselineData,
      baselineResult: normalBaselineData,
      beforeResult: before,
    })
  }, [
    baselineData,
    before,
    indexes.roadFeaturesById,
    mapData,
    normalBaselineData,
    selectedAsset,
  ])

  // Sync dedicated route GeoJSON sources & destination/disconnected highlights
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return

    const emptyFc = { type: 'FeatureCollection' as const, features: [] }
    const currentSource = map.getSource('route-current') as GeoJSONSource | undefined
    const historicalSource = map.getSource('route-historical') as
      | GeoJSONSource
      | undefined

    if (!activeRoute || !layerVisibility.routes) {
      currentSource?.setData(emptyFc)
      historicalSource?.setData(emptyFc)
    } else {
      currentSource?.setData({
        type: 'FeatureCollection',
        features: activeRoute.features,
      })
      historicalSource?.setData({
        type: 'FeatureCollection',
        features:
          showHistoricalRoute && activeRoute.routeKind === 'disconnected'
            ? activeRoute.historicalFallbackFeatures
            : [],
      })
    }

    if (map.getLayer('facilities-route-target')) {
      const targetFacId = activeRoute?.facilityId ?? ''
      map.setFilter('facilities-route-target', [
        '==',
        ['get', 'feature_id'],
        targetFacId,
      ])
      if (activeRoute && activeRoute.routeKind !== 'disconnected') {
        const targetColor = ROUTE_COLORS[activeRoute.routeKind]
        map.setPaintProperty(
          'facilities-route-target',
          'circle-color',
          targetColor,
        )
        map.setPaintProperty(
          'facilities-route-target',
          'circle-stroke-color',
          targetColor,
        )
      }
    }

    if (map.getLayer('zones-disconnected-selected')) {
      const discId =
        activeRoute?.routeKind === 'disconnected' ? activeRoute.zoneId : ''
      map.setFilter('zones-disconnected-selected', [
        '==',
        ['get', 'feature_id'],
        discId,
      ])
    }
  }, [activeRoute, layerVisibility.routes, mapReady, showHistoricalRoute])

  // Progressive Cascade Playback overlays (never rebuilds full roads source)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return

    const emptyFc = { type: 'FeatureCollection' as const, features: [] }
    const cascadeRoadsSource = map.getSource('cascade-roads') as
      | GeoJSONSource
      | undefined
    const cascadePointsSource = map.getSource('cascade-points') as
      | GeoJSONSource
      | undefined

    const playbackActive = cascadeStepIndex >= 0 && cascadeSteps.length > 0

    if (map.getLayer('roads-layer')) {
      map.setPaintProperty(
        'roads-layer',
        'line-color',
        playbackActive ? NEUTRAL_ROAD_COLOR : ROAD_COLOR_EXPRESSION,
      )
    }
    if (map.getLayer('roads-hazard')) {
      map.setPaintProperty(
        'roads-hazard',
        'line-opacity',
        playbackActive ? 0.16 : 0.45,
      )
    }

    if (!playbackActive) {
      cascadeRoadsSource?.setData(emptyFc)
      cascadePointsSource?.setData(emptyFc)
      return
    }

    const roadFeatures: Array<{
      type: 'Feature'
      id: string
      geometry: { type: 'LineString'; coordinates: [number, number][] }
      properties: {
        edge_id: string
        parallel_key: string
        failure_kind: 'direct_failure' | 'cascading_failure'
        is_current: boolean
      }
    }> = []

    const pointFeatures: Array<{
      type: 'Feature'
      id: string
      geometry: { type: 'Point'; coordinates: [number, number] }
      properties: {
        asset_id: string
        failure_kind: 'direct_failure' | 'cascading_failure'
        is_current: boolean
      }
    }> = []

    const maxIdx = Math.min(cascadeStepIndex, cascadeSteps.length - 1)
    for (let i = 0; i <= maxIdx; i++) {
      const stepGroup = cascadeSteps[i]
      const isCurrent = i === maxIdx
      for (const ev of stepGroup.events) {
        const failureKind: 'direct_failure' | 'cascading_failure' =
          resolveAssetStatus(baselineData, ev.asset_id) === 'cascading_failure' ||
          ev.cause_ids.some((c) => c !== 'storm' && c !== 'flood')
            ? 'cascading_failure'
            : 'direct_failure'

        const roadGeo = indexes.roadFeaturesById[ev.asset_id]
        if (roadGeo) {
          roadFeatures.push({
            type: 'Feature',
            id: `croad-${ev.step}-${ev.asset_id}`,
            geometry: roadGeo.geometry,
            properties: {
              edge_id: ev.asset_id,
              parallel_key: String(roadGeo.properties.parallel_key ?? '0'),
              failure_kind: failureKind,
              is_current: isCurrent,
            },
          })
          continue
        }

        const supply = indexes.suppliesById[ev.asset_id]
        const pump = indexes.pumpsById[ev.asset_id]
        const fac = indexes.facilityFeaturesById[ev.asset_id]
        const coord = supply
          ? (supply.geometry?.coordinates ?? supply.center)
          : pump
            ? (pump.geometry?.coordinates ?? pump.center)
            : fac?.geometry?.coordinates
        if (isValidCoordinatePair(coord)) {
          pointFeatures.push({
            type: 'Feature',
            id: `cpt-${ev.step}-${ev.asset_id}`,
            geometry: { type: 'Point', coordinates: coord },
            properties: {
              asset_id: ev.asset_id,
              failure_kind: failureKind,
              is_current: isCurrent,
            },
          })
        }
      }
    }

    cascadeRoadsSource?.setData({
      type: 'FeatureCollection',
      features: roadFeatures,
    })
    cascadePointsSource?.setData({
      type: 'FeatureCollection',
      features: pointFeatures,
    })
  }, [
    baselineData,
    cascadeStepIndex,
    cascadeSteps,
    indexes.facilityFeaturesById,
    indexes.pumpsById,
    indexes.roadFeaturesById,
    indexes.suppliesById,
    mapReady,
  ])

  // Subtle pulse on current playback step (respects prefers-reduced-motion)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    if (cascadeStepIndex < 0 || prefersReducedMotion) {
      if (map.getLayer('cascade-points-active')) {
        map.setPaintProperty('cascade-points-active', 'circle-radius', 20)
        map.setPaintProperty('cascade-points-active', 'circle-opacity', 0.3)
      }
      if (map.getLayer('cascade-roads-active')) {
        map.setPaintProperty('cascade-roads-active', 'line-width', 9)
        map.setPaintProperty('cascade-roads-active', 'line-opacity', 0.38)
      }
      return
    }

    let phase = 0
    const timer = window.setInterval(() => {
      phase = (phase + 1) % 2
      if (map.getLayer('cascade-points-active')) {
        map.setPaintProperty(
          'cascade-points-active',
          'circle-radius',
          phase === 0 ? 18 : 23,
        )
        map.setPaintProperty(
          'cascade-points-active',
          'circle-opacity',
          phase === 0 ? 0.36 : 0.16,
        )
      }
      if (map.getLayer('cascade-roads-active')) {
        map.setPaintProperty(
          'cascade-roads-active',
          'line-width',
          phase === 0 ? 8 : 12,
        )
        map.setPaintProperty(
          'cascade-roads-active',
          'line-opacity',
          phase === 0 ? 0.44 : 0.2,
        )
      }
    }, 320)

    return () => {
      window.clearInterval(timer)
    }
  }, [cascadeStepIndex, mapReady, prefersReducedMotion])

  // Highlight selected failed asset's dependency chain (upstream + downstream)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return

    const emptyFc = { type: 'FeatureCollection' as const, features: [] }
    const linksSource = map.getSource('cascade-chain-links') as
      | GeoJSONSource
      | undefined
    const nodesSource = map.getSource('cascade-chain-nodes') as
      | GeoJSONSource
      | undefined

    const selectedId = selectedAsset?.id
    const node = selectedId ? cascadeAnalysis.nodes.get(selectedId) : undefined
    if (
      !selectedId ||
      !node ||
      (node.events.length === 0 && node.dependentIds.size === 0)
    ) {
      linksSource?.setData(emptyFc)
      nodesSource?.setData(emptyFc)
      return
    }

    const upstream = traceUpstream(cascadeAnalysis, selectedId)
    const downstream = traceDownstream(cascadeAnalysis, selectedId)
    const upstreamSet = new Set(upstream.map((u) => u.id))
    const downstreamSet = new Set(downstream.map((d) => d.id))
    const chainIds = new Set<string>([selectedId, ...upstreamSet, ...downstreamSet])

    const linkFeatures: Array<{
      type: 'Feature'
      id: string
      geometry: { type: 'LineString'; coordinates: [number, number][] }
      properties: { direction: 'upstream' | 'downstream' }
    }> = []

    const seenEdges = new Set<string>()
    for (const id of chainIds) {
      const chainNode = cascadeAnalysis.nodes.get(id)
      if (!chainNode) continue
      const toCoord = resolveCascadeAssetCoordinate(id, indexes)
      if (!toCoord) continue
      for (const causeId of chainNode.causeIds) {
        if (!chainIds.has(causeId)) continue
        const fromCoord = resolveCascadeAssetCoordinate(causeId, indexes)
        if (!fromCoord) continue
        const edgeKey = `${causeId}->${id}`
        if (seenEdges.has(edgeKey)) continue
        seenEdges.add(edgeKey)
        const dir: 'upstream' | 'downstream' =
          upstreamSet.has(id) || id === selectedId ? 'upstream' : 'downstream'
        linkFeatures.push({
          type: 'Feature',
          id: edgeKey,
          geometry: { type: 'LineString', coordinates: [fromCoord, toCoord] },
          properties: { direction: dir },
        })
      }
    }

    const nodeFeatures: Array<{
      type: 'Feature'
      id: string
      geometry: { type: 'Point'; coordinates: [number, number] }
      properties: { role: 'upstream' | 'downstream' }
    }> = []

    for (const up of upstream) {
      if (up.events.length === 0) continue
      const c = resolveCascadeAssetCoordinate(up.id, indexes)
      if (c) {
        nodeFeatures.push({
          type: 'Feature',
          id: `up-${up.id}`,
          geometry: { type: 'Point', coordinates: c },
          properties: { role: 'upstream' },
        })
      }
    }
    for (const down of downstream) {
      if (down.events.length === 0) continue
      const c = resolveCascadeAssetCoordinate(down.id, indexes)
      if (c && !indexes.roadFeaturesById[down.id]) {
        nodeFeatures.push({
          type: 'Feature',
          id: `down-${down.id}`,
          geometry: { type: 'Point', coordinates: c },
          properties: { role: 'downstream' },
        })
      }
    }

    linksSource?.setData({ type: 'FeatureCollection', features: linkFeatures })
    nodesSource?.setData({ type: 'FeatureCollection', features: nodeFeatures })
  }, [cascadeAnalysis, indexes, mapReady, selectedAsset])

  // Escape key clears active selection (unless modal dialog is open)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (document.querySelector('dialog[open]')) return
      if (selectedAsset) {
        onSelectAssetRef.current(null)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [selectedAsset])

  // Explicit Fit Route action from toolbar or Inspector
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || !activeRoute) return
    if (handledRouteFitNonceRef.current === routeFitNonce) return
    handledRouteFitNonceRef.current = routeFitNonce

    const zoneCoord =
      indexes.zoneFeaturesById[activeRoute.zoneId]?.geometry.coordinates ?? null
    const targetFacId =
      activeRoute.facilityId ??
      (showHistoricalRoute ? activeRoute.historicalFacilityId : null)
    const facilityCoord = targetFacId
      ? (indexes.facilityFeaturesById[targetFacId]?.geometry.coordinates ?? null)
      : null

    const coords = collectRouteBoundsCoordinates(
      activeRoute,
      isValidCoordinatePair(zoneCoord) ? zoneCoord : null,
      isValidCoordinatePair(facilityCoord) ? facilityCoord : null,
    )
    if (coords.length === 0) return

    const bounds = new LngLatBounds()
    for (const pt of coords) {
      if (isValidCoordinatePair(pt)) bounds.extend(pt)
    }
    if (!bounds.isEmpty()) {
      map.fitBounds(bounds, {
        padding: 72,
        maxZoom: 15.8,
        duration: prefersReducedMotion ? 0 : 320,
      })
    }
  }, [
    activeRoute,
    indexes.facilityFeaturesById,
    indexes.zoneFeaturesById,
    mapReady,
    prefersReducedMotion,
    routeFitNonce,
    showHistoricalRoute,
  ])

  // Sync selection highlight & focus transition (preserve zoom for residential zones & simulation updates)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return

    const setFilterFor = (layerId: string, kind: SelectedAssetRef['kind']) => {
      if (map.getLayer(layerId)) {
        const targetId =
          selectedAsset && selectedAsset.kind === kind ? selectedAsset.id : ''
        map.setFilter(layerId, ['==', ['get', 'feature_id'], targetId])
      }
    }

    setFilterFor('roads-selected', 'road')
    setFilterFor('zones-selected', 'zone')
    setFilterFor('reference-facilities-selected', 'reference_facility')
    setFilterFor('facilities-selected', 'facility')
    setFilterFor('pumps-selected', 'pump')
    setFilterFor('supplies-selected', 'supply')

    const selKey = selectedAsset
      ? `${selectedAsset.kind}:${selectedAsset.id}`
      : ''
    if (!selKey || selKey === focusedSelectionKeyRef.current) {
      if (!selKey) focusedSelectionKeyRef.current = ''
      return
    }
    focusedSelectionKeyRef.current = selKey

    if (selectedAsset?.kind === 'zone') {
      // Preserve user's existing zoom on zone click; only pan gently if outside viewport
      const zoneCoord =
        indexes.zoneFeaturesById[selectedAsset.id]?.geometry.coordinates ?? null
      if (isValidCoordinatePair(zoneCoord) && !map.getBounds().contains(zoneCoord)) {
        map.panTo(zoneCoord, {
          duration: prefersReducedMotion ? 0 : 280,
        })
      }
      return
    }

    if (selectedAsset?.kind === 'road') {
      const roadFeature = indexes.roadFeaturesById[selectedAsset.id]
      if (roadFeature && roadFeature.geometry.coordinates.length >= 2) {
        const b = new LngLatBounds()
        for (const c of roadFeature.geometry.coordinates) {
          if (isValidCoordinatePair(c)) b.extend(c)
        }
        if (!b.isEmpty()) {
          map.fitBounds(b, {
            padding: 120,
            maxZoom: 15.8,
            duration: prefersReducedMotion ? 0 : 320,
          })
        }
      }
      return
    }

    let targetCoord: [number, number] | null = null
    if (selectedAsset?.kind === 'facility') {
      targetCoord =
        indexes.facilityFeaturesById[selectedAsset.id]?.geometry.coordinates ??
        null
    } else if (selectedAsset?.kind === 'reference_facility') {
      targetCoord =
        indexes.referenceFacilityFeaturesById[selectedAsset.id]?.geometry
          .coordinates ?? null
    } else if (selectedAsset?.kind === 'pump') {
      const p = indexes.pumpsById[selectedAsset.id]
      targetCoord = p?.geometry?.coordinates ?? p?.center ?? null
    } else if (selectedAsset?.kind === 'supply') {
      const s = indexes.suppliesById[selectedAsset.id]
      targetCoord = s?.geometry?.coordinates ?? s?.center ?? null
    }

    if (isValidCoordinatePair(targetCoord)) {
      map.easeTo({
        center: targetCoord,
        zoom: Math.max(map.getZoom(), 14.3),
        duration: prefersReducedMotion ? 0 : 320,
      })
    }
  }, [indexes, mapReady, prefersReducedMotion, selectedAsset])

  // Initial core fit per dataset + explicit extent requests (never resets zoom on simulation updates)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || !hasAnyGeometry) return

    const datasetKey = `${dataMode}:${provenanceMode}:${mapData?.dataset_version ?? ''}`
    const isNewDataset = fittedDatasetKeyRef.current !== datasetKey
    const isExplicitRequest =
      handledExtentNonceRef.current !== mapExtentRequest.nonce

    if (!isNewDataset && !isExplicitRequest) return

    fittedDatasetKeyRef.current = datasetKey
    handledExtentNonceRef.current = mapExtentRequest.nonce

    fitMapToExtent(map, isExplicitRequest ? mapExtentRequest.mode : 'core')
  }, [
    dataMode,
    fitMapToExtent,
    hasAnyGeometry,
    mapData?.dataset_version,
    mapExtentRequest,
    mapReady,
    provenanceMode,
  ])

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement))
      mapRef.current?.resize()
    }
    document.addEventListener('fullscreenchange', handleFsChange)
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange)
    }
  }, [])

  const handleZoom = (delta: number) => {
    const map = mapRef.current
    if (!map) return
    map.zoomTo(map.getZoom() + delta, {
      duration: prefersReducedMotion ? 0 : 180,
    })
  }

  const handleResetNorth = () => {
    const map = mapRef.current
    if (!map) return
    map.resetNorthPitch({ duration: prefersReducedMotion ? 0 : 200 })
  }

  const handleToggleFullscreen = async () => {
    const el = containerWrapperRef.current
    if (!el) return
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen()
      } else {
        await document.exitFullscreen()
      }
    } catch {
      // Ignore fullscreen denial in restricted contexts
    }
  }

  const layerToggles: Array<{
    key: keyof LayerVisibility
    label: string
    basemapOnly?: boolean
    osmLabelsOnly?: boolean
    liveOnly?: boolean
  }> = [
    { key: 'buildings', label: 'Buildings', basemapOnly: true },
    { key: 'greenery', label: 'Greenery', basemapOnly: true },
    { key: 'water', label: 'Water', basemapOnly: true },
    { key: 'roads', label: 'Road network' },
    { key: 'routes', label: 'Healthcare routes' },
    { key: 'labels', label: 'Locality labels', osmLabelsOnly: true },
    { key: 'infrastructure', label: 'Infrastructure' },
    { key: 'utilities', label: 'Grid links & stress', liveOnly: true },
  ]

  const basemapAvailable = useOsmBasemap || useFallbackBasemap
  const activeLayerCount = layerToggles.filter((l) => {
    if (l.basemapOnly && !basemapAvailable) return false
    if (l.osmLabelsOnly && !useOsmBasemap) return false
    if (l.liveOnly && !useLiveGeo) return false
    return layerVisibility[l.key]
  }).length + Number(useLiveGeo && showInventory)

  return (
    <div
      ref={containerWrapperRef}
      className="relative flex-1 min-h-[380px] h-full bg-[#F4F5F2] overflow-hidden"
    >
      <div
        ref={mapContainerRef}
        className="absolute inset-0 w-full h-full"
        aria-label="Interactive infrastructure network map"
      />

      {/* Top-Left Compact Expandable Layers Control + Active Route Bar */}
      <div className="absolute top-3 left-3 right-16 z-10 flex flex-col items-start gap-1.5 pointer-events-none">
        <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
          <button
            type="button"
            aria-expanded={layersOpen}
            onClick={() => setLayersOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border font-label text-label-sm transition-colors duration-state-change ease-state-change ${
              layersOpen
                ? 'bg-light-secondary-container border-light-primary text-light-primary'
                : 'bg-light-surface-bright border-light-outline-variant text-light-on-surface hover:border-light-primary'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-light-primary" aria-hidden="true" />
            <span>Layers</span>
            <span className="text-light-on-surface-variant tabular-nums">
              ({activeLayerCount})
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-state-change ${
                layersOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {activeRoute && (
            <div
              role="region"
              aria-label="Selected residential route controls"
              className="inline-flex flex-wrap items-center gap-1.5 bg-light-surface-bright border border-light-outline-variant rounded-sm px-2 py-1"
            >
              <span
                className={`inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded-sm border font-label text-[11px] tabular-nums ${ROUTE_KIND_META[activeRoute.routeKind].badgeClass}`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${ROUTE_KIND_META[activeRoute.routeKind].dotClass}`}
                  aria-hidden="true"
                />
                {ROUTE_KIND_META[activeRoute.routeKind].label}
                {activeRoute.travelMin !== null &&
                  ` · ${activeRoute.travelMin.toFixed(1)} min`}
              </span>

              <button
                type="button"
                aria-pressed={layerVisibility.routes}
                onClick={() => onToggleLayer('routes')}
                title={layerVisibility.routes ? 'Hide route' : 'Show route'}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border border-light-outline-variant text-light-on-surface-variant hover:text-light-primary hover:border-light-primary font-label text-[11px]"
              >
                {layerVisibility.routes ? (
                  <Eye className="w-3 h-3" aria-hidden="true" />
                ) : (
                  <EyeOff className="w-3 h-3" aria-hidden="true" />
                )}
                <span>{layerVisibility.routes ? 'Hide route' : 'Show route'}</span>
              </button>

              {activeRoute.routeKind === 'disconnected' &&
                activeRoute.historicalFallbackFeatures.length > 0 && (
                  <button
                    type="button"
                    aria-pressed={showHistoricalRoute}
                    onClick={onToggleHistoricalRoute}
                    title="Show or hide historical normal baseline route (blocked under current hazard)"
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border font-label text-[11px] ${
                      showHistoricalRoute
                        ? 'border-[#5B7B8C]/45 bg-[#EDF4F7] text-[#285068]'
                        : 'border-light-outline-variant text-light-on-surface-variant hover:border-light-primary'
                    }`}
                  >
                    <Route className="w-3 h-3" aria-hidden="true" />
                    <span>Baseline ref (blocked)</span>
                  </button>
                )}

              <button
                type="button"
                disabled={
                  !layerVisibility.routes ||
                  (activeRoute.features.length === 0 &&
                    (!showHistoricalRoute ||
                      activeRoute.historicalFallbackFeatures.length === 0))
                }
                onClick={onFitRoute}
                title="Zoom to fit selected route"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border border-light-outline-variant text-light-on-surface-variant hover:text-light-primary hover:border-light-primary font-label text-[11px] disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Navigation className="w-3 h-3" aria-hidden="true" />
                <span>Fit route</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectAsset(null)}
                title="Clear selection (Escape)"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border border-light-outline-variant text-light-on-surface-variant hover:text-[#9B2C2C] hover:border-[#C13F3F]/40 font-label text-[11px]"
              >
                <X className="w-3 h-3" aria-hidden="true" />
                <span>Clear</span>
              </button>
            </div>
          )}

          <div
            className={`sm:hidden px-2.5 py-1 rounded-sm border font-label text-label-sm ${
              dataMode === 'synthetic'
                ? 'border-[#3B6E8C]/40 bg-[#EDF4F7] text-[#285068]'
                : provenanceMode === 'synthetic_demo'
                  ? 'border-[#B7791F]/40 bg-[#FEF7EC] text-[#8A5A12]'
                  : 'border-[#176B56]/35 bg-[#E3F5EF] text-[#103D35]'
            }`}
          >
            {dataMode === 'fixture'
              ? 'Offline Fixtures · Static'
              : dataMode === 'synthetic'
                ? 'Synthetic API · Interactive'
                : provenanceMode === 'synthetic_demo'
                  ? 'Synthetic Demo'
                  : 'Mapped geography · Simulated hazards'}
          </div>
        </div>

        {layersOpen && (
          <div
            role="group"
            aria-label="Map layer visibility"
            className="pointer-events-auto w-52 bg-light-surface-bright border border-light-outline-variant rounded-sm p-2 flex flex-col gap-1"
          >
            {useLiveGeo && <label className="flex items-center justify-between gap-2 px-1.5 py-1 text-xs text-purple-900 cursor-pointer">
              <span>{inventory === 'failed' ? 'Reference unavailable · Retry' : 'Healthcare reference'}
              {inventory === 'loading' ? ' …' : typeof inventory === 'number' ? ' (' + inventory + ')' : ''}</span>
              <input type="checkbox" className="accent-purple-700" checked={showInventory}
                onChange={() => setInventory(showInventory ? 'off' : 'loading')} />
            </label>}
            {layerToggles.map((layer) => {
              const unavailable =
                Boolean(layer.basemapOnly && !basemapAvailable) ||
                Boolean(layer.osmLabelsOnly && !useOsmBasemap) ||
                Boolean(layer.liveOnly && !useLiveGeo)
              const active = !unavailable && layerVisibility[layer.key]
              return (
                <label
                  key={layer.key}
                  className={`flex items-center justify-between gap-2 px-1.5 py-1 rounded-sm font-label text-label-sm ${
                    unavailable
                      ? 'text-light-outline opacity-50 cursor-not-allowed'
                      : 'text-light-on-surface hover:bg-light-surface-container-low cursor-pointer'
                  }`}
                >
                  <span>{layer.label}</span>
                  <input
                    type="checkbox"
                    checked={active}
                    disabled={unavailable}
                    onChange={() => onToggleLayer(layer.key)}
                    className="accent-[#103D35]"
                  />
                </label>
              )
            })}
          </div>
        )}
      </div>

      {/* Top-Right Zoom, Core/Full Extent, Fullscreen & North Controls */}
      <div className="absolute top-3 right-3 z-10 flex flex-col gap-2">
        <div className="flex flex-col bg-light-surface-bright border border-light-outline-variant rounded-sm divide-y divide-light-outline-variant">
          <button
            type="button"
            aria-label="Zoom in"
            title="Zoom in"
            onClick={() => handleZoom(0.75)}
            className="p-2 text-light-on-surface hover:bg-light-surface-container-low hover:text-light-primary transition-colors duration-state-change ease-state-change"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Zoom out"
            title="Zoom out"
            onClick={() => handleZoom(-0.75)}
            className="p-2 text-light-on-surface hover:bg-light-surface-container-low hover:text-light-primary transition-colors duration-state-change ease-state-change"
          >
            <Minus className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Focus core study area"
            title="Core study area"
            onClick={() => onRequestExtent('core')}
            className="p-2 text-light-on-surface hover:bg-light-surface-container-low hover:text-light-primary transition-colors duration-state-change ease-state-change"
          >
            <Crosshair className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Full network extent"
            title="Full network extent"
            onClick={() => onRequestExtent('full')}
            className="p-2 text-light-on-surface hover:bg-light-surface-container-low hover:text-light-primary transition-colors duration-state-change ease-state-change"
          >
            <Expand className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen map'}
            onClick={handleToggleFullscreen}
            className="p-2 text-light-on-surface hover:bg-light-surface-container-low hover:text-light-primary transition-colors duration-state-change ease-state-change"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <button
          type="button"
          aria-label="Reset bearing to North"
          onClick={handleResetNorth}
          title="North indicator (click to orient north)"
          className="bg-light-surface-bright border border-light-outline-variant rounded-sm p-1.5 flex flex-col items-center justify-center gap-0.5 text-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change ease-state-change"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M8 1.5L11.5 13L8 10L4.5 13L8 1.5Z"
              stroke="currentColor"
              strokeWidth="1.25"
              strokeLinejoin="round"
              fill="currentColor"
              fillOpacity="0.18"
            />
          </svg>
          <span className="font-label text-[10px] font-semibold leading-none text-light-on-surface">
            N
          </span>
        </button>
      </div>

      {/* Bottom-Left Recovery Callout + Collapsible Legend (above ScaleControl) */}
      <div className="hidden sm:flex flex-col items-start gap-1.5 absolute bottom-10 left-2.5 z-10">
        {before && (
          <div className="px-2.5 py-1 rounded-sm border border-[#7139CE]/35 bg-[#F5F0FC] text-[#5B21B6] font-label text-label-sm">
            Purple: reopened roads &amp; newly timely zones
          </div>
        )}
        {useLiveGeo && typeof inventory === 'number' && <div className="bg-white/95 text-purple-900 rounded p-1 text-xs">
          ● Site · ▧ Footprint · Reference only<br />Services unverified · Excluded from routing
        </div>}
        <MapLegend />
      </div>

      {/* Bottom-Right Provenance & OpenStreetMap ODbL Attribution */}
      <div className="absolute bottom-3 right-3 z-10 bg-light-surface-bright border border-light-outline-variant rounded-sm px-2.5 py-1 font-label text-label-sm text-light-on-surface-variant flex items-center gap-2">
        {dataMode === 'synthetic' ? (
          <span>Synthetic API network · Local vector style</span>
        ) : provenanceMode === 'synthetic_demo' ? (
          <span>Offline fixture geometry · Local vector style</span>
        ) : useFallbackBasemap ? (
          <span>
            <a
              href="https://openfreemap.org"
              target="_blank"
              rel="noreferrer"
              className="text-light-primary hover:underline"
            >
              OpenFreeMap
            </a>{' '}
            ·{' '}
            <a
              href="https://www.openmaptiles.org/"
              target="_blank"
              rel="noreferrer"
              className="text-light-primary hover:underline"
            >
              © OpenMapTiles
            </a>{' '}
            · Data ©{' '}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
              className="text-light-primary hover:underline"
            >
              OpenStreetMap contributors
            </a>
          </span>
        ) : (
          <span>
            Map data ©{' '}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
              className="text-light-primary hover:underline"
            >
              OpenStreetMap contributors
            </a>{' '}
            (
            <a
              href="https://opendatacommons.org/licenses/odbl/1-0/"
              target="_blank"
              rel="noreferrer"
              className="text-light-primary hover:underline"
            >
              ODbL 1.0
            </a>
            ) · Synthetic utilities
          </span>
        )}
      </div>

      {/* Loading State */}
      {loading && (
        <div
          role="status"
          aria-live="polite"
          className="absolute inset-0 z-20 bg-light-surface/85 flex flex-col items-center justify-center gap-2"
        >
          <Loader2
            className="w-6 h-6 text-light-primary animate-spin"
            aria-hidden="true"
          />
          <span className="font-label text-label-lg text-light-on-surface">
            {dataMode === 'synthetic'
              ? 'Loading synthetic network…'
              : dataMode === 'fixture'
                ? 'Loading offline fixture…'
                : 'Loading Bellandur dataset…'}
          </span>
        </div>
      )}

      {/* Error State */}
      {!loading && (error || mapRuntimeError) && (
        <div
          role="alert"
          className="absolute inset-0 z-20 bg-light-surface/95 flex items-center justify-center p-6"
        >
          <div className="max-w-md w-full p-5 rounded-sm border border-[#C13F3F]/40 bg-light-surface-bright flex flex-col gap-3">
            <div className="flex items-center gap-2 text-[#9B2C2C]">
              <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <h3 className="font-headline text-title-md">
                {error ? 'Dataset Unavailable' : 'Map Initialization Error'}
              </h3>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {error ?? mapRuntimeError}
            </p>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setMapRuntimeError(null)
                  onRetry()
                }}
                className="px-3 py-1.5 rounded-sm bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-on-primary-container transition-colors duration-state-change ease-state-change"
              >
                Retry
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Empty Geometry State */}
      {!loading && !error && !mapRuntimeError && mapData && !hasAnyGeometry && (
        <div className="absolute inset-0 z-20 flex items-center justify-center p-6 pointer-events-none">
          <div className="pointer-events-auto p-4 rounded-sm border border-light-outline-variant bg-light-surface-bright text-center max-w-sm">
            <p className="font-label text-label-lg text-light-on-surface">
              No spatial features available
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
              The active dataset returned zero mappable roads, zones, facilities, or utilities.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
