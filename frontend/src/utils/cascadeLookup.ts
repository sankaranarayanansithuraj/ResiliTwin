import type { RoadMetadataCatalog } from '../services/basemap'
import { resolveRoadMetadata } from '../services/basemap'
import type { JoinedIndexes } from '../store/workspaceStore'
import type { SelectedAssetRef } from '../types/contracts'
import {
  traceDownstream,
  traceUpstream,
  type CascadeAnalysis,
  type CascadeStep,
} from './cascadeAnalysis'

function isValidCoord(coord: unknown): coord is [number, number] {
  return (
    Array.isArray(coord) &&
    coord.length >= 2 &&
    typeof coord[0] === 'number' &&
    typeof coord[1] === 'number' &&
    Number.isFinite(coord[0]) &&
    Number.isFinite(coord[1])
  )
}

export function resolveCascadeAssetRef(
  assetId: string,
  indexes: JoinedIndexes,
): SelectedAssetRef | null {
  if (indexes.suppliesById[assetId]) return { kind: 'supply', id: assetId }
  if (indexes.pumpsById[assetId]) return { kind: 'pump', id: assetId }
  if (indexes.roadFeaturesById[assetId] || indexes.networkRoadsById[assetId]) {
    return { kind: 'road', id: assetId }
  }
  if (indexes.facilityFeaturesById[assetId]) {
    return { kind: 'facility', id: assetId }
  }
  if (indexes.referenceFacilityFeaturesById[assetId]) {
    return { kind: 'reference_facility', id: assetId }
  }
  if (indexes.zoneFeaturesById[assetId]) return { kind: 'zone', id: assetId }
  return null
}

export function resolveCascadeAssetLabel(
  assetId: string,
  indexes: JoinedIndexes,
  roadMetadata?: RoadMetadataCatalog | null,
): string {
  if (assetId === 'storm') return 'Storm hazard'
  if (assetId === 'flood') return 'Flood hazard'

  const fac =
    indexes.facilityFeaturesById[assetId] ??
    indexes.referenceFacilityFeaturesById[assetId]
  if (fac?.properties.name) return fac.properties.name

  const geoRoad = indexes.roadFeaturesById[assetId]
  const netRoad = indexes.networkRoadsById[assetId]
  if (geoRoad || netRoad) {
    const osmWay = geoRoad?.properties.osm_way ?? netRoad?.osm_way
    const meta = resolveRoadMetadata(osmWay, roadMetadata ?? null)
    if (meta.roadName) return `${meta.roadName} (${assetId})`
    return `Road ${assetId}`
  }

  const zone = indexes.zoneFeaturesById[assetId]
  if (zone) return zone.properties.name ?? `Zone ${assetId}`

  return assetId
}

export function resolveCascadeAssetCoordinate(
  assetId: string,
  indexes: JoinedIndexes,
): [number, number] | null {
  const supply = indexes.suppliesById[assetId]
  if (supply) {
    const c = supply.geometry?.coordinates ?? supply.center
    return isValidCoord(c) ? c : null
  }
  const pump = indexes.pumpsById[assetId]
  if (pump) {
    const c = pump.geometry?.coordinates ?? pump.center
    return isValidCoord(c) ? c : null
  }
  const fac =
    indexes.facilityFeaturesById[assetId] ??
    indexes.referenceFacilityFeaturesById[assetId]
  if (fac) {
    return isValidCoord(fac.geometry?.coordinates) ? fac.geometry.coordinates : null
  }
  const zone = indexes.zoneFeaturesById[assetId]
  if (zone) {
    return isValidCoord(zone.geometry?.coordinates) ? zone.geometry.coordinates : null
  }
  const road = indexes.roadFeaturesById[assetId]
  if (road?.geometry?.coordinates?.length) {
    const mid =
      road.geometry.coordinates[Math.floor(road.geometry.coordinates.length / 2)]
    return isValidCoord(mid) ? mid : null
  }
  return null
}

export function collectFocusedAssetIds(
  analysis: CascadeAnalysis,
  assetId: string,
): Set<string> {
  const node = analysis.nodes.get(assetId)
  if (!node) return new Set()
  const ids = new Set<string>([assetId])
  for (const up of traceUpstream(analysis, assetId)) {
    if (up.events.length > 0) ids.add(up.id)
  }
  for (const down of traceDownstream(analysis, assetId)) {
    if (down.events.length > 0) ids.add(down.id)
  }
  return ids
}

export function filterCascadeStepsForChain(
  analysis: CascadeAnalysis,
  assetId: string | null,
): readonly CascadeStep[] {
  if (!assetId) return []
  const focusedIds = collectFocusedAssetIds(analysis, assetId)
  if (focusedIds.size === 0) return []

  const filtered: CascadeStep[] = []
  for (const step of analysis.steps) {
    const matchingEvents = step.events.filter((ev) => focusedIds.has(ev.asset_id))
    if (matchingEvents.length > 0) {
      filtered.push({ step: step.step, events: matchingEvents })
    }
  }
  return filtered
}
