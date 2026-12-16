import { isZoneTimelyInSimulation } from './apiNormalization'
import type {
  GeoFeature,
  LineStringGeometry,
  PointGeometry,
  SimulationResponse,
  ZoneAccessibility,
} from '../types/contracts'

export type RouteVisualKind =
  | 'baseline'
  | 'timely'
  | 'delayed'
  | 'restored'
  | 'disconnected'

export interface RouteSegmentProperties {
  edge_id: string
  from_node: string
  to_node: string
  parallel_key: string
  sequence_index: number
  route_kind: Exclude<RouteVisualKind, 'disconnected'>
  historical: boolean
}

export interface ReconstructedRoute {
  zoneId: string
  routeKind: RouteVisualKind
  facilityId: string | null
  travelMin: number | null
  segmentCount: number
  missingEdgeIds: string[]
  reversedSegmentCount: number
  features: GeoFeature<LineStringGeometry, RouteSegmentProperties>[]
  historicalFallbackFeatures: GeoFeature<
    LineStringGeometry,
    RouteSegmentProperties
  >[]
  historicalFacilityId: string | null
  historicalMissingEdgeIds: string[]
}

function sqDist(a: [number, number], b: [number, number]): number {
  const dx = a[0] - b[0]
  const dy = a[1] - b[1]
  return dx * dx + dy * dy
}

function orientCoordinatesForChain(
  coords: [number, number][],
  prevEndpoint: [number, number] | null,
  nextFeatureCoords: [number, number][] | null,
): { coordinates: [number, number][]; reversed: boolean } {
  if (coords.length < 2) return { coordinates: coords, reversed: false }
  const start = coords[0]
  const end = coords[coords.length - 1]

  if (prevEndpoint) {
    const dStart = sqDist(prevEndpoint, start)
    const dEnd = sqDist(prevEndpoint, end)
    if (dEnd + 1e-12 < dStart) {
      return { coordinates: [...coords].reverse(), reversed: true }
    }
    return { coordinates: coords, reversed: false }
  }

  if (nextFeatureCoords && nextFeatureCoords.length >= 2) {
    const nextStart = nextFeatureCoords[0]
    const nextEnd = nextFeatureCoords[nextFeatureCoords.length - 1]
    const minDistFromEnd = Math.min(sqDist(end, nextStart), sqDist(end, nextEnd))
    const minDistFromStart = Math.min(
      sqDist(start, nextStart),
      sqDist(start, nextEnd),
    )
    if (minDistFromStart + 1e-12 < minDistFromEnd) {
      return { coordinates: [...coords].reverse(), reversed: true }
    }
  }

  return { coordinates: coords, reversed: false }
}

function buildOrderedRouteFeatures(
  edgeIds: string[],
  roadFeaturesById: Record<
    string,
    GeoFeature<LineStringGeometry, { from_node: string; to_node: string; parallel_key: string }>
  >,
  routeKind: Exclude<RouteVisualKind, 'disconnected'>,
  historical: boolean,
): {
  features: GeoFeature<LineStringGeometry, RouteSegmentProperties>[]
  missingEdgeIds: string[]
  reversedSegmentCount: number
} {
  const features: GeoFeature<LineStringGeometry, RouteSegmentProperties>[] = []
  const missingEdgeIds: string[] = []
  let reversedSegmentCount = 0
  let prevEndpoint: [number, number] | null = null

  for (let i = 0; i < edgeIds.length; i++) {
    const edgeId = String(edgeIds[i])
    const road = roadFeaturesById[edgeId]
    if (!road || !road.geometry?.coordinates || road.geometry.coordinates.length < 2) {
      missingEdgeIds.push(edgeId)
      prevEndpoint = null
      continue
    }

    const nextEdge = i + 1 < edgeIds.length ? roadFeaturesById[String(edgeIds[i + 1])] : undefined
    const oriented = orientCoordinatesForChain(
      road.geometry.coordinates,
      prevEndpoint,
      nextEdge?.geometry?.coordinates ?? null,
    )
    if (oriented.reversed) reversedSegmentCount += 1

    prevEndpoint = oriented.coordinates[oriented.coordinates.length - 1] ?? null

    features.push({
      type: 'Feature',
      id: `${historical ? 'hist' : 'curr'}-${i}-${edgeId}`,
      geometry: {
        type: 'LineString',
        coordinates: oriented.coordinates,
      },
      properties: {
        edge_id: edgeId,
        from_node: road.properties.from_node,
        to_node: road.properties.to_node,
        parallel_key: String(road.properties.parallel_key ?? '0'),
        sequence_index: i,
        route_kind: routeKind,
        historical,
      },
    })
  }

  return { features, missingEdgeIds, reversedSegmentCount }
}

export function findZoneAccessibility(
  sim: SimulationResponse | null | undefined,
  zoneId: string,
): ZoneAccessibility | null {
  if (!sim) return null
  return sim.zone_accessibility.find((z) => z.zone_id === zoneId) ?? null
}

export function isNormalBaselineResult(
  sim: SimulationResponse | null | undefined,
  beforeResult?: SimulationResponse | null,
): boolean {
  if (!sim || beforeResult) return false
  const snap = sim.input_snapshot
  const selectedCount =
    sim.selected_interventions?.length ?? snap.selected_ids?.length ?? 0
  return (
    snap.flood_severity === 0 &&
    snap.storm_severity === 0 &&
    selectedCount === 0
  )
}

export function reconstructZoneRoute(params: {
  zoneId: string
  roadFeaturesById: Record<
    string,
    GeoFeature<LineStringGeometry, { from_node: string; to_node: string; parallel_key: string }>
  >
  currentResult: SimulationResponse | null
  baselineResult: SimulationResponse | null
  beforeResult?: SimulationResponse | null
}): ReconstructedRoute {
  const {
    zoneId,
    roadFeaturesById,
    currentResult,
    baselineResult,
    beforeResult,
  } = params

  const currentAccess = findZoneAccessibility(currentResult, zoneId)
  const baselineAccess = findZoneAccessibility(baselineResult, zoneId)
  const beforeAccess = findZoneAccessibility(beforeResult, zoneId)

  if (!currentAccess || currentAccess.status === 'disconnected' || currentAccess.travel_min === null) {
    const histBuilt =
      baselineAccess && baselineAccess.path_edge_ids.length > 0
        ? buildOrderedRouteFeatures(
            baselineAccess.path_edge_ids,
            roadFeaturesById,
            'baseline',
            true,
          )
        : { features: [], missingEdgeIds: [], reversedSegmentCount: 0 }

    return {
      zoneId,
      routeKind: 'disconnected',
      facilityId: null,
      travelMin: null,
      segmentCount: currentAccess?.path_edge_ids.length ?? 0,
      missingEdgeIds: [],
      reversedSegmentCount: 0,
      features: [],
      historicalFallbackFeatures: histBuilt.features,
      historicalFacilityId: baselineAccess?.facility_id ?? null,
      historicalMissingEdgeIds: histBuilt.missingEdgeIds,
    }
  }

  const beforeWasTimely = beforeResult
    ? isZoneTimelyInSimulation(beforeResult, zoneId)
    : null
  const isRestored = Boolean(
    beforeResult &&
      currentAccess.status === 'timely' &&
      (beforeAccess
        ? beforeAccess.status !== 'timely'
        : beforeWasTimely === false),
  )

  let routeKind: Exclude<RouteVisualKind, 'disconnected'>
  if (isRestored) {
    routeKind = 'restored'
  } else if (currentAccess.status === 'delayed') {
    routeKind = 'delayed'
  } else if (isNormalBaselineResult(currentResult, beforeResult)) {
    routeKind = 'baseline'
  } else {
    routeKind = 'timely'
  }

  const built = buildOrderedRouteFeatures(
    currentAccess.path_edge_ids,
    roadFeaturesById,
    routeKind,
    false,
  )

  return {
    zoneId,
    routeKind,
    facilityId: currentAccess.facility_id,
    travelMin: currentAccess.travel_min,
    segmentCount: currentAccess.path_edge_ids.length,
    missingEdgeIds: built.missingEdgeIds,
    reversedSegmentCount: built.reversedSegmentCount,
    features: built.features,
    historicalFallbackFeatures: [],
    historicalFacilityId: null,
    historicalMissingEdgeIds: [],
  }
}

export function collectRouteBoundsCoordinates(
  route: ReconstructedRoute,
  zoneCoord: [number, number] | null,
  facilityCoord: [number, number] | null,
): [number, number][] {
  const coords: [number, number][] = []
  const activeFeatures =
    route.features.length > 0 ? route.features : route.historicalFallbackFeatures
  for (const f of activeFeatures) {
    for (const pt of f.geometry.coordinates) {
      coords.push(pt)
    }
  }
  if (zoneCoord) coords.push(zoneCoord)
  if (facilityCoord) coords.push(facilityCoord)
  return coords
}

export type ZonePointFeature = GeoFeature<PointGeometry, Record<string, unknown>>
