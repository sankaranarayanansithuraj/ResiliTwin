import type { FeatureCollection } from 'geojson'
import type { GeoJSONSource, Map as MapView } from 'maplibre-gl'
import type { NetworkResponse, SimulationResponse } from '../../types/contracts'

/**
 * Inspect actual gzip magic bytes (0x1f 0x8b) before invoking DecompressionStream.
 * Vite / static servers often serve `.geojson.gz` with `Content-Encoding: gzip`,
 * causing browsers to transparently decompress the payload prior to reading `response`.
 */
async function decodePossiblyGzippedJson(
  response: Response,
): Promise<FeatureCollection> {
  const bytes = new Uint8Array(await response.arrayBuffer())
  const isGzip = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b

  if (isGzip && typeof DecompressionStream !== 'undefined') {
    const stream = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream('gzip'))
    return (await new Response(stream).json()) as FeatureCollection
  }

  return JSON.parse(new TextDecoder().decode(bytes)) as FeatureCollection
}

export function installFallbackContext(map: MapView): void {
  const empty: FeatureCollection = { type: 'FeatureCollection', features: [] }
  if (!map.getSource('fallback-context')) {
    map.addSource('fallback-context', { type: 'geojson', data: empty })
    for (const [kind, color, layerId] of [
      ['green', '#E1ECE0', 'fallback-green'],
      ['buildings', '#E8E6E1', 'fallback-buildings'],
      ['water', '#B4D7E5', 'fallback-water'],
    ] as const) {
      map.addLayer({
        id: layerId,
        type: 'fill',
        source: 'fallback-context',
        filter: ['==', ['get', 'kind'], kind],
        paint: { 'fill-color': color },
      })
    }
    for (const [kind, layerId] of [
      ['streets', 'fallback-streets'],
      ['major', 'fallback-major'],
    ] as const) {
      const major = kind === 'major'
      map.addLayer({
        id: layerId,
        type: 'line',
        source: 'fallback-context',
        filter: ['==', ['get', 'kind'], kind],
        paint: {
          'line-color': major ? '#E9DFC8' : '#E3E2DD',
          'line-width': [
            'interpolate',
            ['linear'],
            ['zoom'],
            12,
            major ? 1.8 : 0.7,
            16,
            major ? 5.5 : 2.2,
          ],
        },
      })
    }
  }
}

export function installUtilityOverlays(map: MapView): void {
  const empty: FeatureCollection = { type: 'FeatureCollection', features: [] }
  if (!map.getSource('utilities')) {
    map.addSource('utilities', { type: 'geojson', data: empty })
    map.addLayer({
      id: 'utility-stress-areas',
      source: 'utilities',
      type: 'fill',
      filter: ['==', ['geometry-type'], 'Polygon'],
      paint: {
        'fill-color': '#287FD3',
        'fill-opacity': ['get', 'opacity'],
      },
    })
    map.addLayer({
      id: 'utility-stress-outlines',
      source: 'utilities',
      type: 'line',
      filter: ['==', ['geometry-type'], 'Polygon'],
      paint: {
        'line-color': '#287FD3',
        'line-width': 1,
        'line-opacity': 0.35,
        'line-dasharray': [3, 2],
      },
    })
    map.addLayer({
      id: 'utility-grid-links',
      source: 'utilities',
      type: 'line',
      filter: ['==', ['geometry-type'], 'LineString'],
      layout: { 'line-cap': 'round' },
      paint: {
        'line-color': '#564770',
        'line-dasharray': [4, 3],
        'line-width': 1.8,
        'line-opacity': 0.8,
      },
    })
  }
}

export function loadCompressedContextFallback(
  map: MapView,
  signal: AbortSignal,
): () => void {
  const source = map.getSource('fallback-context') as GeoJSONSource | undefined
  if (!source) return () => {}

  void (async () => {
    const response = await fetch('/bellandur.geojson.gz', { signal })
    if (!response.ok) {
      throw new Error(`Fallback basemap HTTP ${response.status}`)
    }
    const data = await decodePossiblyGzippedJson(response)
    if (!signal.aborted && map.getSource('fallback-context')) {
      source.setData(data)
    }
  })().catch((err) => {
    if (!signal.aborted) {
      console.warn('Fallback basemap unavailable', err)
    }
  })

  return () => {
    const currentSource = map.getSource('fallback-context') as
      | GeoJSONSource
      | undefined
    currentSource?.setData({ type: 'FeatureCollection', features: [] })
  }
}

export function utilities(
  network: NetworkResponse | null,
  result: SimulationResponse | null,
): FeatureCollection {
  const features: FeatureCollection['features'] = []
  const flood = result?.input_snapshot.flood_severity ?? 0

  for (const asset of network?.assets ?? []) {
    const coords = asset.geometry?.coordinates ?? asset.center
    if (!coords) continue

    if (asset.kind === 'pump') {
      for (const upstreamId of asset.upstream_ids) {
        const grid = network?.assets.find((a) => a.id === upstreamId)
        const gridCoords = grid?.geometry?.coordinates ?? grid?.center
        if (gridCoords) {
          features.push({
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: [gridCoords, coords] },
          })
        }
      }

      if (flood > 0) {
        const [x, y] = coords
        const ring: [number, number][] = Array.from({ length: 48 }, (_, i) => [
          x + (400 * Math.cos((i * Math.PI) / 24)) / 108500,
          y + (400 * Math.sin((i * Math.PI) / 24)) / 110600,
        ])
        ring.push(ring[0])
        features.push({
          type: 'Feature',
          properties: { opacity: Math.min(0.24, 0.18 * flood) },
          geometry: { type: 'Polygon', coordinates: [ring] },
        })
      }
    }
  }

  return { type: 'FeatureCollection', features }
}
