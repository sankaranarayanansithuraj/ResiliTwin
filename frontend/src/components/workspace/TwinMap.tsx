import { installContext, loadContext, utilities } from './contextMap'
import {
  AlertCircle,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
} from 'lucide-react'
import {
  Popup,
  LngLatBounds,
  Map as MapLibreMap,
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
import type { JoinedIndexes } from '../../store/workspaceStore'
import type {
  AssetStatus,
  LayerVisibility,
  MapResponse,
  NetworkResponse,
  PumpAsset,
  SelectedAssetRef,
  SimulationResponse,
} from '../../types/contracts'
import { MapLegend } from './MapLegend'

interface TwinMapProps {
  before?: SimulationResponse
  mapData: MapResponse | null
  networkData: NetworkResponse | null
  baselineData: SimulationResponse | null
  indexes: JoinedIndexes
  loading: boolean
  error: string | null
  isSyntheticDemo: boolean
  layerVisibility: LayerVisibility
  selectedAsset: SelectedAssetRef | null
  mapResetNonce: number
  onToggleLayer: (layer: keyof LayerVisibility) => void
  onSelectAsset: (asset: SelectedAssetRef | null) => void
  onResetBounds: () => void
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
        'background-color': '#F8F9F6',
      },
    },
  ],
}

const STATUS_COLOR_MATCH: ExpressionSpecification = [
  'match',
  ['get', 'status'],
  'restored', '#7139ce',
  'operational',
  '#176B56',
  'direct_failure',
  '#C13F3F',
  'cascading_failure',
  '#D97706',
  'baseline_unavailable',
  '#757875',
  '#757875',
]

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

function getValidPumps(networkData: NetworkResponse | null): PumpAsset[] {
  if (!networkData) return []
  return networkData.assets.filter(
    (asset): asset is PumpAsset =>
      asset.kind === 'pump' && isValidCoordinatePair(asset.center),
  )
}

export function TwinMap({
  mapData,
  networkData,
  before,
  baselineData,
  indexes,
  loading,
  error,
  isSyntheticDemo,
  layerVisibility,
  selectedAsset,
  mapResetNonce,
  onToggleLayer,
  onSelectAsset,
  onResetBounds,
  onRetry,
}: TwinMapProps) {
  const prefersReducedMotion = useReducedMotion()
  const containerWrapperRef = useRef<HTMLDivElement | null>(null)
  const mapContainerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const popupRef = useRef<Popup | null>(null)
  const [mapReady, setMapReady] = useState(false)
  const [mapRuntimeError, setMapRuntimeError] = useState<string | null>(null)
  const [isFullscreen, setIsFullscreen] = useState(false)

  const onSelectAssetRef = useRef(onSelectAsset)
  useEffect(() => {
    onSelectAssetRef.current = onSelectAsset
  }, [onSelectAsset])

  const validPumps = useMemo(() => getValidPumps(networkData), [networkData])

  const resolveStatus = useCallback(
    (id: string): AssetStatus => {
      if (!baselineData) return 'baseline_unavailable'
      return (
        baselineData.asset_states[id] ??
        baselineData.facility_states[id] ??
        'baseline_unavailable'
      )
    },
    [baselineData],
  )

  const geoCollections = useMemo(() => {
    const closed = new Set(before?.closed_road_ids)
    const roadsFeatures = (mapData?.roads.features ?? []).map((feature) => {
      const featureId = String(feature.id)
      const netRoad = indexes.networkRoadsById[featureId]
      const parallelKey = String(
        netRoad?.parallel_key ?? feature.properties.parallel_key ?? '0',
      )
      return {
        type: 'Feature' as const,
        id: `${featureId}__${parallelKey}`,
        geometry: feature.geometry,
        properties: {
          ...feature.properties,
          feature_id: featureId,
          edge_uid: `${featureId}__${parallelKey}`,
          parallel_key: parallelKey,
          exposure: netRoad?.exposure ?? feature.properties.exposure,
          tolerance: netRoad?.tolerance ?? feature.properties.tolerance,
          pump_id: netRoad?.pump_id ?? null,
          status: closed.has(featureId) && resolveStatus(featureId) === 'operational' ? 'restored' : resolveStatus(featureId),
        },
      }
    })

    const zonesFeatures = (mapData?.zones.features ?? []).map((feature) => {
      const featureId = String(feature.id)
      const zoneAccess = baselineData?.zone_accessibility.find(
        (z) => z.zone_id === featureId,
      )
      const status: AssetStatus = zoneAccess
        ? zoneAccess.status === 'disconnected'
          ? 'direct_failure'
          : zoneAccess.status === 'delayed'
            ? 'cascading_failure'
            : 'operational'
        : 'baseline_unavailable'

      return {
        type: 'Feature' as const,
        id: featureId,
        geometry: feature.geometry,
        properties: {
          ...feature.properties,
          feature_id: featureId,
          status: before && status === 'operational' && !before.summary.timely_zones.includes(featureId) ? 'restored' : status,
        },
      }
    })

    const facilitiesFeatures = (mapData?.facilities.features ?? []).map(
      (feature) => {
        const featureId = String(feature.id)
        return {
          type: 'Feature' as const,
          id: featureId,
          geometry: feature.geometry,
          properties: {
            ...feature.properties,
            feature_id: featureId,
            status: resolveStatus(featureId),
          },
        }
      },
    )

    const pumpsFeatures = validPumps.map((pump) => ({
      type: 'Feature' as const,
      id: String(pump.id),
      geometry: {
        type: 'Point' as const,
        coordinates: pump.center as [number, number],
      },
      properties: {
        feature_id: String(pump.id),
        kind: pump.kind,
        dependency_rule: pump.dependency_rule,
        protection: pump.protection,
        status: resolveStatus(String(pump.id)),
      },
    }))

    return {
      roads: { type: 'FeatureCollection' as const, features: roadsFeatures },
      zones: { type: 'FeatureCollection' as const, features: zonesFeatures },
      facilities: {
        type: 'FeatureCollection' as const,
        features: facilitiesFeatures,
      },
      pumps: { type: 'FeatureCollection' as const, features: pumpsFeatures },
    }
  }, [before, baselineData, indexes.networkRoadsById, mapData, resolveStatus, validPumps])

  const hasAnyGeometry =
    geoCollections.roads.features.length > 0 ||
    geoCollections.zones.features.length > 0 ||
    geoCollections.facilities.features.length > 0 ||
    geoCollections.pumps.features.length > 0

  const fitMapToGeometry = useCallback(
    (map: MapLibreMap) => {
      const bounds = new LngLatBounds()
      let count = 0

      for (const road of isSyntheticDemo ? geoCollections.roads.features : []) {
        for (const coord of road.geometry.coordinates) {
          if (isValidCoordinatePair(coord)) {
            bounds.extend(coord)
            count += 1
          }
        }
      }
      for (const zone of geoCollections.zones.features) {
        if (isValidCoordinatePair(zone.geometry.coordinates)) {
          bounds.extend(zone.geometry.coordinates)
          count += 1
        }
      }
      for (const facility of geoCollections.facilities.features) {
        if (isValidCoordinatePair(facility.geometry.coordinates)) {
          bounds.extend(facility.geometry.coordinates)
          count += 1
        }
      }
      for (const pump of geoCollections.pumps.features) {
        if (isValidCoordinatePair(pump.geometry.coordinates)) {
          bounds.extend(pump.geometry.coordinates)
          count += 1
        }
      }

      for (const asset of networkData?.assets ?? []) {
        if (asset.center) bounds.extend(asset.center)
      }
      if (count > 0 && !bounds.isEmpty()) {
        map.fitBounds(bounds, {
          padding: { top: 90, bottom: Math.min(230, map.getContainer().clientHeight * 0.36), left: 52, right: 52 },
          maxZoom: 15.5,
          duration: prefersReducedMotion ? 0 : 280,
        })
      }
    },
    [geoCollections, prefersReducedMotion, isSyntheticDemo, networkData],
  )

  // Initialize MapLibre instance once
  useEffect(() => {
    const container = mapContainerRef.current
    if (!container) return

    setWorkerUrl(maplibreWorkerUrl)

    const map = new MapLibreMap({
      container,
      style: LOCAL_MAP_STYLE,
      center: [77.665, 12.925],
      zoom: 13.5,
      attributionControl: false,
    })

    mapRef.current = map
    setMapRuntimeError(null)

    map.on('error', (event) => {
      const msg = event.error?.message || 'MapLibre rendering error.'
      setMapRuntimeError(msg)
    })

    map.on('load', () => {
      installContext(map)
      map.addSource('roads', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
        promoteId: 'edge_uid',
      })
      map.addSource('zones', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
        promoteId: 'feature_id',
      })
      map.addSource('pumps', {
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
          'line-width': 10,
          'line-opacity': 0.25,
        },
      })

      map.addLayer({
        id: 'roads-layer',
        type: 'line',
        source: 'roads',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': STATUS_COLOR_MATCH,
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.65, 14, 1.5, 17, 3],
          'line-offset': [
            'case',
            ['!=', ['get', 'parallel_key'], '0'],
            3.5,
            0,
          ],
        },
      })

      map.addLayer({
        id: 'zones-selected',
        type: 'circle',
        source: 'zones',
        filter: ['==', ['get', 'feature_id'], ''],
        paint: {
          'circle-radius': 13,
          'circle-color': '#103D35',
          'circle-opacity': 0.2,
        },
      })

      map.addLayer({
        id: 'zones-layer',
        type: 'circle',
        source: 'zones',
        paint: {
          'circle-radius': 7,
          'circle-color': '#FCFDFA',
          'circle-stroke-width': 2.5,
          'circle-stroke-color': STATUS_COLOR_MATCH,
        },
      })

      map.addLayer({
        id: 'pumps-selected',
        type: 'circle',
        source: 'pumps',
        filter: ['==', ['get', 'feature_id'], ''],
        paint: {
          'circle-radius': 14,
          'circle-color': '#103D35',
          'circle-opacity': 0.2,
        },
      })

      map.addLayer({
        id: 'pumps-layer',
        type: 'circle',
        source: 'pumps',
        paint: {
          'circle-radius': 8,
          'circle-color': '#D5E6E0',
          'circle-stroke-width': 2.5,
          'circle-stroke-color': STATUS_COLOR_MATCH,
        },
      })

      map.addLayer({
        id: 'facilities-selected',
        type: 'circle',
        source: 'facilities',
        filter: ['==', ['get', 'feature_id'], ''],
        paint: {
          'circle-radius': 16,
          'circle-color': '#103D35',
          'circle-opacity': 0.22,
        },
      })

      map.addLayer({
        id: 'facilities-layer',
        type: 'circle',
        source: 'facilities',
        paint: {
          'circle-radius': 10,
          'circle-color': STATUS_COLOR_MATCH,
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#FCFDFA',
        },
      })

      map.addSource('health-ref', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      map.addLayer({
        id: 'health-area', type: 'fill', source: 'health-ref',
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'fill-color': '#9333ea', 'fill-opacity': 0.32, 'fill-outline-color': '#581c87' },
      }, 'facilities-selected')
      map.addLayer({
        id: 'health-point', type: 'circle', source: 'health-ref',
        filter: ['==', ['geometry-type'], 'Point'],
        paint: { 'circle-color': '#7e22ce', 'circle-radius': 5, 'circle-stroke-width': 2, 'circle-stroke-color': '#fff' },
      }, 'facilities-selected')
      const popup = new Popup({ closeOnClick: false, maxWidth: '245px' })
      popupRef.current = popup

      const interactiveLayers: Array<{
        layerId: string
        kind: SelectedAssetRef['kind']
      }> = [
        { layerId: 'facilities-layer', kind: 'facility' },
        { layerId: 'pumps-layer', kind: 'pump' },
        { layerId: 'zones-layer', kind: 'zone' },
        { layerId: 'roads-layer', kind: 'road' },
      ]

      for (const { layerId } of interactiveLayers) {
        map.on('mouseenter', layerId, () => {
          map.getCanvas().style.cursor = 'pointer'
        })
        map.on('mouseleave', layerId, () => {
          map.getCanvas().style.cursor = ''
        })
      }

      map.on('click', (event: MapMouseEvent) => {
        const hits = map.queryRenderedFeatures(event.point, {
          layers: [...interactiveLayers.map((l) => l.layerId), 'health-point', 'health-area'],
        }) as MapGeoJSONFeature[]

        popup.remove()
        const ref = hits.find(hit => hit.source === 'health-ref')
        if (ref && hits[0]?.source === 'health-ref') {
          const info = ref.properties
          const card = document.createElement('div')
          card.style.cssText = 'color:#33164b;padding:5px;line-height:1.5'
          const title = document.createElement('strong')
          title.textContent = info.name
          card.append(title, document.createElement('br'),
            'Reference only · Services unverified', document.createElement('br'),
            'Distance to road node: ' + Number(info.snap_m).toFixed(1) + ' m',
            document.createElement('br'), info.source)
          popup.setLngLat(event.lngLat).setDOMContent(card).addTo(map)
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
      setMapReady(false)
      map.remove()
      mapRef.current = null
    }
  }, [])

  const live = !!mapData && !isSyntheticDemo
  const [reference, setReference] = useState<'off' | 'loading' | 'failed' | number>('off')
  const enabled = reference === 'loading' || typeof reference === 'number'
  useEffect(() => {
    const map = mapRef.current
    if (!live || !mapReady || !map || !enabled) return
    const controller = new AbortController()
    const source = map.getSource('health-ref') as GeoJSONSource
    async function loadReference() {
      try {
        const response = await fetch('/api/bellandur/healthcare-reference', { signal: controller.signal })
        if (!response.ok) throw new Error()
        const data = await response.json()
        if (data.routing_enabled !== false || data.type !== 'FeatureCollection' || !Array.isArray(data.features)) throw new Error()
        if (controller.signal.aborted) return
        source.setData(data)
        setReference(data.features.length)
      } catch {
        if (!controller.signal.aborted) setReference('failed')
      }
    }
    void loadReference()
    return () => {
      controller.abort()
      popupRef.current?.remove()
      if (mapRef.current && map.getSource('health-ref')) source.setData({ type: 'FeatureCollection', features: [] })
    }
  }, [live, mapReady, enabled])
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || !live) return
    const controller = new AbortController()
    const clear = loadContext(map, controller.signal)
    return () => { controller.abort(); clear() }
  }, [live, mapReady])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    const source = map.getSource('utilities') as GeoJSONSource
    source.setData(utilities(live && layerVisibility.pumps ? networkData : null, baselineData))
  }, [live, mapReady, networkData, baselineData, layerVisibility.pumps])

  // Sync GeoJSON data into sources
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return

    const roadsSource = map.getSource('roads') as GeoJSONSource | undefined
    const zonesSource = map.getSource('zones') as GeoJSONSource | undefined
    const facilitiesSource = map.getSource('facilities') as
      | GeoJSONSource
      | undefined
    const pumpsSource = map.getSource('pumps') as GeoJSONSource | undefined

    roadsSource?.setData(geoCollections.roads)
    zonesSource?.setData(geoCollections.zones)
    facilitiesSource?.setData(geoCollections.facilities)
    pumpsSource?.setData(geoCollections.pumps)
  }, [geoCollections, mapReady])

  // Sync layer visibility
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return

    const setVis = (layerId: string, visible: boolean) => {
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, 'visibility', visible ? 'visible' : 'none')
      }
    }

    setVis('roads-layer', layerVisibility.roads)
    setVis('roads-selected', layerVisibility.roads)
    setVis('zones-layer', layerVisibility.zones)
    setVis('zones-selected', layerVisibility.zones)
    setVis('facilities-layer', layerVisibility.facilities)
    setVis('facilities-selected', layerVisibility.facilities)
    setVis('pumps-layer', layerVisibility.pumps)
    setVis('pumps-selected', layerVisibility.pumps)
  }, [layerVisibility, mapReady])

  // Sync selection highlight filters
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
    setFilterFor('facilities-selected', 'facility')
    setFilterFor('pumps-selected', 'pump')
  }, [selectedAsset, mapReady])

  const lastFit = useRef('')
  // Fit bounds when data loads or reset is triggered
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || !hasAnyGeometry) return
    const fitKey = mapData?.dataset_version + ':' + mapResetNonce
    if (fitKey === lastFit.current) return
    lastFit.current = fitKey
    fitMapToGeometry(map)
  }, [mapData, fitMapToGeometry, hasAnyGeometry, mapReady, mapResetNonce])

  // Listen to fullscreen state changes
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
    count: number
  }> = [
    { key: 'roads', label: 'Roads', count: geoCollections.roads.features.length },
    { key: 'zones', label: 'Zones', count: geoCollections.zones.features.length },
    {
      key: 'facilities',
      label: live ? 'Emergency sites' : 'Facilities',
      count: geoCollections.facilities.features.length,
    },
    { key: 'pumps', label: 'Pumps', count: geoCollections.pumps.features.length },
  ]

  return (
    <div
      ref={containerWrapperRef}
      className="relative flex-1 min-h-[380px] h-full bg-light-surface overflow-hidden"
    >
      {/* Subtle architectural grid backdrop behind transparent/ivory MapLibre canvas */}
      <div
        ref={mapContainerRef}
        className="absolute inset-0 w-full h-full"
        aria-label="Interactive infrastructure network map"
      />

      {/* Top-Left Layer Toggles & Synthetic Demo Notice */}
      <div className="absolute top-3 left-3 right-16 z-10 flex flex-wrap items-center gap-2 pointer-events-none">
        <div
          role="group"
          aria-label="Map layer visibility"
          className="pointer-events-auto inline-flex flex-wrap items-center gap-1 bg-light-surface-bright border border-light-outline-variant rounded-sm p-1"
        >
          {layerToggles.map((layer) => {
            const active = layerVisibility[layer.key]
            return (
              <button
                key={layer.key}
                type="button"
                aria-pressed={active}
                onClick={() => onToggleLayer(layer.key)}
                className={`px-2.5 py-1 rounded-sm font-label text-label-sm transition-colors duration-state-change ease-state-change tabular-nums ${
                  active
                    ? 'bg-light-secondary-container text-light-primary border border-light-primary/30'
                    : 'text-light-on-surface-variant border border-transparent hover:text-light-on-surface'
                }`}
              >
                {layer.label} ({layer.count})
              </button>
            )
          })}
          {live && <button type="button" aria-pressed={enabled}
            className="rounded-sm px-2.5 py-1 text-xs text-purple-900 hover:bg-purple-50 aria-pressed:bg-purple-100"
            onClick={() => setReference(enabled ? 'off' : 'loading')}>
            {reference === 'failed' ? 'Healthcare unavailable · Retry' : 'Healthcare reference'}
            {reference === 'loading' ? ' …' : typeof reference === 'number' ? ' (' + reference + ')' : ''}
          </button>}
        </div>

        {isSyntheticDemo && (
          <div className="pointer-events-auto md:hidden px-2.5 py-1 rounded-sm border border-[#B7791F]/40 bg-[#FEF7EC] text-[#8A5A12] font-label text-label-sm">
            Synthetic Demo
          </div>
        )}
      </div>

      {/* Top-Right Zoom, Reset, Fullscreen Controls */}
      <div className="absolute top-3 right-3 z-10 flex flex-col bg-light-surface-bright border border-light-outline-variant rounded-sm divide-y divide-light-outline-variant">
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => handleZoom(0.75)}
          className="p-2 text-light-on-surface hover:bg-light-surface-container-low hover:text-light-primary transition-colors duration-state-change ease-state-change"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => handleZoom(-0.75)}
          className="p-2 text-light-on-surface hover:bg-light-surface-container-low hover:text-light-primary transition-colors duration-state-change ease-state-change"
        >
          <Minus className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Reset map extent"
          onClick={onResetBounds}
          className="p-2 text-light-on-surface hover:bg-light-surface-container-low hover:text-light-primary transition-colors duration-state-change ease-state-change"
        >
          <RotateCcw className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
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

      {/* Bottom-Left Legend */}
      <div className="hidden sm:block absolute bottom-3 left-3 z-10">
        {live && layerVisibility.pumps && <div className="text-xs bg-white/95 p-2 rounded mb-1">
          <span className="text-[#564770]">● ┄ Simulated grid links</span>
          {!!baselineData?.input_snapshot.flood_severity && <span className="text-blue-700"> · 400 m stress areas</span>}
        </div>}
        {before && <div className="bg-white text-xs text-[#7139ce] p-2">● Reopened roads &amp; newly timely zones</div>}
        {live && typeof reference === 'number' && <div className="mb-1 rounded bg-white/95 p-2 text-xs text-purple-900">
          ● Site · ▧ Footprint · Reference only<br />Services unverified · Excluded from routing
        </div>}
        <MapLegend />
      </div>

      {/* Bottom-Right Provenance & Attribution */}
      <div className="absolute bottom-1 right-1 z-10 max-w-[45%] bg-light-surface-bright border border-light-outline-variant rounded-sm px-2.5 py-1.5 font-label text-label-sm text-light-on-surface-variant flex items-center gap-2">
        {isSyntheticDemo ? (
          <span>Synthetic demo geometry · Local vector style</span>
        ) : (
          <span>
            <a href="https://openfreemap.org">OpenFreeMap</a> · <a href="https://www.openmaptiles.org/">© OpenMapTiles</a> · Data ©{' '}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
              className="text-light-primary hover:underline"
            >
              OpenStreetMap contributors
            </a>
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
            Loading Bellandur dataset…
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
      {!loading && !error && mapData && !hasAnyGeometry && (
        <div className="absolute inset-0 z-20 flex items-center justify-center p-6 pointer-events-none">
          <div className="pointer-events-auto p-4 rounded-sm border border-light-outline-variant bg-light-surface-bright text-center max-w-sm">
            <p className="font-label text-label-lg text-light-on-surface">
              No spatial features available
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
              The active dataset returned zero mappable roads, zones, facilities, or pumps.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
