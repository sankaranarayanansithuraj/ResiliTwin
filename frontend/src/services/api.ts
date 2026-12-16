import type {
  DataMode,
  DatasetVersionStatus,
  MapResponse,
  NetworkResponse,
  SimulationResponse,
} from '../types/contracts'
import { BELLANDUR_FIXTURES } from './fixtures'

export interface LoadedWorkspaceDataset {
  mode: DataMode
  map: MapResponse
  network: NetworkResponse
  baseline: SimulationResponse | null
  versionStatus: DatasetVersionStatus
}

interface ApiErrorPayload {
  detail?: unknown
}

async function parseApiError(response: Response, endpoint: string): Promise<Error> {
  if (response.status === 404) {
    try {
      const payload = (await response.json()) as ApiErrorPayload
      if (typeof payload.detail === 'string' && payload.detail.trim()) {
        return new Error(`404 (${endpoint}): ${payload.detail}`)
      }
    } catch {
      // Ignore non-JSON 404 bodies
    }
    return new Error(`Map or network dataset not found at ${endpoint} (HTTP 404).`)
  }

  if (response.status === 422) {
    try {
      const payload = (await response.json()) as ApiErrorPayload
      const detail =
        typeof payload.detail === 'string'
          ? payload.detail
          : JSON.stringify(payload.detail)
      return new Error(`Validation error (HTTP 422): ${detail}`)
    } catch {
      return new Error(`Invalid request parameters for ${endpoint} (HTTP 422).`)
    }
  }

  return new Error(`Request to ${endpoint} failed with HTTP ${response.status}.`)
}

async function fetchJson<T>(endpoint: string): Promise<T> {
  const response = await fetch(endpoint, {
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) {
    throw await parseApiError(response, endpoint)
  }
  return (await response.json()) as T
}

/**
 * Per contracts/bellandur-v1/README.md, network.dataset_version appends a
 * stress-model suffix (e.g. "-stress-v1") to map.dataset_version.
 * Reject unrelated datasets rather than silently mixing mismatched versions.
 */
export function evaluateDatasetCompatibility(
  mapVersion: string,
  networkVersion: string,
  baselineVersion?: string,
): DatasetVersionStatus {
  const isCompatible =
    networkVersion === mapVersion ||
    networkVersion.startsWith(`${mapVersion}-`)

  const baselineCompatible = Boolean(
    baselineVersion && baselineVersion === networkVersion,
  )

  let note: string | null = null
  if (!isCompatible) {
    note = `Dataset version mismatch: map is "${mapVersion}" while network is "${networkVersion}". Refusing to join unrelated datasets.`
  } else if (networkVersion !== mapVersion) {
    note = `Map "${mapVersion}" paired with stress-model network "${networkVersion}".`
  }

  return {
    mapVersion,
    networkVersion,
    baselineVersion: baselineVersion ?? null,
    isCompatible,
    baselineCompatible,
    note,
  }
}

export async function loadBellandurDataset(
  mode: DataMode,
): Promise<LoadedWorkspaceDataset> {
  if (mode === 'fixture') {
    const { map, network, baseline } = BELLANDUR_FIXTURES
    const versionStatus = evaluateDatasetCompatibility(
      map.dataset_version,
      network.dataset_version,
      baseline.dataset_version,
    )

    if (!versionStatus.isCompatible) {
      throw new Error(
        versionStatus.note ?? 'Fixture map and network versions are incompatible.',
      )
    }

    return {
      mode: 'fixture',
      map,
      network,
      baseline: versionStatus.baselineCompatible ? baseline : null,
      versionStatus,
    }
  }

  const [map, network] = await Promise.all([
    fetchJson<MapResponse>('/api/map/bellandur'),
    fetchJson<NetworkResponse>('/api/bellandur/network'),
  ])

  const fixtureBaseline = BELLANDUR_FIXTURES.baseline
  const versionStatus = evaluateDatasetCompatibility(
    map.dataset_version,
    network.dataset_version,
    fixtureBaseline.dataset_version,
  )

  if (!versionStatus.isCompatible) {
    throw new Error(
      versionStatus.note ?? 'Live map and network dataset versions do not match.',
    )
  }

  return {
    mode: 'live',
    map,
    network,
    baseline: versionStatus.baselineCompatible ? fixtureBaseline : null,
    versionStatus,
  }
}
