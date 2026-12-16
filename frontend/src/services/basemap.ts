import type {
  GeoFeatureCollection,
  LineStringGeometry,
  PointGeometry,
} from '../types/contracts'

export interface BasemapPolygonGeometry {
  type: 'Polygon'
  coordinates: [number, number][][]
}

export interface BasemapMultiPolygonGeometry {
  type: 'MultiPolygon'
  coordinates: [number, number][][][]
}

export type WaterGeometry =
  | BasemapPolygonGeometry
  | BasemapMultiPolygonGeometry
  | LineStringGeometry

export type AreaGeometry = BasemapPolygonGeometry | BasemapMultiPolygonGeometry

export interface WaterFeatureProperties {
  id: string
  osm_type: string
  osm_id: number
  name: string | null
  natural: string | null
  water: string | null
  waterway: string | null
}

export interface BuildingFeatureProperties {
  id: string
  building: string
  name?: string
  levels?: string
}

export interface GreeneryFeatureProperties {
  id: string
  category: string
  name?: string
}

export interface LocalityFeatureProperties {
  id: string
  name: string
  place: string
}

export interface RoadWayMetadata {
  highway: string | null
  name?: string
  ref?: string
  oneway?: string
  bridge?: string
  tunnel?: string
}

export interface RoadMetadataCatalog {
  source: string
  license: string
  attribution: string
  bbox: {
    south: number
    west: number
    north: number
    east: number
  }
  extracted_utc: string
  way_count: number
  named_way_count: number
  ways: Record<string, RoadWayMetadata>
}

export interface BasemapMetadata {
  extracted_utc: string
  source: string
  license: string
  attribution: string
  bbox: {
    south: number
    west: number
    north: number
    east: number
  }
  files: Record<string, Record<string, number>>
  bellandur_lake: {
    available: boolean
    matches: Array<{ id: string; name: string; geometry_type: string }>
  }
}

export interface ContextRoadFeatureProperties {
  id: string
  road_class: RoadHierarchyClass
  name?: string
}

export interface LoadedBasemap {
  water: GeoFeatureCollection<WaterGeometry, WaterFeatureProperties> | null
  buildings: GeoFeatureCollection<AreaGeometry, BuildingFeatureProperties> | null
  greenery: GeoFeatureCollection<AreaGeometry, GreeneryFeatureProperties> | null
  localities: GeoFeatureCollection<PointGeometry, LocalityFeatureProperties> | null
  contextRoads: GeoFeatureCollection<
    LineStringGeometry,
    ContextRoadFeatureProperties
  > | null
  roadMetadata: RoadMetadataCatalog | null
  metadata: BasemapMetadata | null
}

let cachedBasemapPromise: Promise<LoadedBasemap> | null = null

async function fetchLocalAsset<T>(url: string): Promise<T | null> {
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) return null
    return (await response.json()) as T
  } catch {
    return null
  }
}

/**
 * Load static local Bellandur basemap files from public/basemap/ once per session.
 * Missing or unavailable files resolve cleanly to null without failing map rendering.
 */
export function loadBellandurBasemap(): Promise<LoadedBasemap> {
  if (!cachedBasemapPromise) {
    cachedBasemapPromise = Promise.all([
      fetchLocalAsset<
        GeoFeatureCollection<WaterGeometry, WaterFeatureProperties>
      >('/basemap/water.geojson'),
      fetchLocalAsset<
        GeoFeatureCollection<AreaGeometry, BuildingFeatureProperties>
      >('/basemap/buildings.geojson'),
      fetchLocalAsset<
        GeoFeatureCollection<AreaGeometry, GreeneryFeatureProperties>
      >('/basemap/greenery.geojson'),
      fetchLocalAsset<
        GeoFeatureCollection<PointGeometry, LocalityFeatureProperties>
      >('/basemap/localities.geojson'),
      fetchLocalAsset<
        GeoFeatureCollection<LineStringGeometry, ContextRoadFeatureProperties>
      >('/basemap/context-roads.geojson'),
      fetchLocalAsset<RoadMetadataCatalog>('/basemap/road-metadata.json'),
      fetchLocalAsset<BasemapMetadata>('/basemap/metadata.json'),
    ]).then(
      ([
        water,
        buildings,
        greenery,
        localities,
        contextRoads,
        roadMetadata,
        metadata,
      ]) => ({
        water,
        buildings,
        greenery,
        localities,
        contextRoads,
        roadMetadata,
        metadata,
      }),
    )
  }
  return cachedBasemapPromise
}

export type RoadHierarchyClass =
  | 'motorway_trunk'
  | 'primary'
  | 'secondary'
  | 'tertiary'
  | 'residential'
  | 'service'

const HIGHWAY_PRIORITY: Record<string, { rank: number; cls: RoadHierarchyClass }> =
  {
    motorway: { rank: 6, cls: 'motorway_trunk' },
    motorway_link: { rank: 6, cls: 'motorway_trunk' },
    trunk: { rank: 6, cls: 'motorway_trunk' },
    trunk_link: { rank: 6, cls: 'motorway_trunk' },
    primary: { rank: 5, cls: 'primary' },
    primary_link: { rank: 5, cls: 'primary' },
    secondary: { rank: 4, cls: 'secondary' },
    secondary_link: { rank: 4, cls: 'secondary' },
    tertiary: { rank: 3, cls: 'tertiary' },
    tertiary_link: { rank: 3, cls: 'tertiary' },
    unclassified: { rank: 2, cls: 'residential' },
    residential: { rank: 2, cls: 'residential' },
    living_street: { rank: 2, cls: 'residential' },
    service: { rank: 1, cls: 'service' },
  }

export function parseOsmWayIds(raw: string | undefined): string[] {
  if (!raw) return []
  return raw
    .replace(/[[\]]/g, '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
}

export function resolveRoadMetadata(
  osmWayRaw: string | undefined,
  catalog: RoadMetadataCatalog | null,
): { roadClass: RoadHierarchyClass; highway: string | null; roadName: string | null } {
  if (!catalog || !osmWayRaw) {
    return { roadClass: 'residential', highway: null, roadName: null }
  }

  const ids = parseOsmWayIds(osmWayRaw)
  let bestRank = -1
  let bestClass: RoadHierarchyClass = 'residential'
  let bestHighway: string | null = null
  let bestName: string | null = null

  for (const id of ids) {
    const entry = catalog.ways[id]
    if (!entry) continue
    const hw = entry.highway ?? ''
    const mapped = HIGHWAY_PRIORITY[hw]
    const rank = mapped ? mapped.rank : 1
    if (rank > bestRank) {
      bestRank = rank
      bestClass = mapped ? mapped.cls : 'service'
      bestHighway = entry.highway
    }
    if (!bestName && (entry.name || entry.ref)) {
      bestName = entry.name ?? entry.ref ?? null
    }
  }

  return { roadClass: bestClass, highway: bestHighway, roadName: bestName }
}
