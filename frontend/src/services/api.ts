import type {
  DataMode,
  DatasetVersionStatus,
  GenericOptimizationRequest,
  GenericOptimizationResponse,
  MapResponse,
  NetworkResponse,
  OptimizationRequest,
  OptimizationResponse,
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

export async function fetchJson<T>(
  endpoint: string,
  body?: object,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(endpoint, {
    method: body !== undefined ? 'POST' : 'GET',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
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

/** Typed Bellandur budget-based optimization client (strict schema, never sends candidate_ids). */
export function optimizeBellandurPortfolio(
  request: OptimizationRequest,
  signal?: AbortSignal,
): Promise<OptimizationResponse> {
  return fetchJson<OptimizationResponse>(
    '/api/bellandur/optimize',
    {
      flood_severity: request.flood_severity,
      storm_severity: request.storm_severity,
      access_threshold_min: request.access_threshold_min,
      budget_inr: request.budget_inr,
    },
    signal,
  )
}

/** Typed synthetic/generic candidate-based optimization client (separate contract). */
export function optimizeGenericPortfolio(
  request: GenericOptimizationRequest,
  signal?: AbortSignal,
): Promise<GenericOptimizationResponse> {
  return fetchJson<GenericOptimizationResponse>('/api/optimize', request, signal)
}

export async function loadBellandurDataset(
  mode: DataMode,
  signal?: AbortSignal,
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

  const [map, network, baseline] = await Promise.all([
    fetchJson<MapResponse>('/api/map/bellandur', undefined, signal),
    fetchJson<NetworkResponse>('/api/bellandur/network', undefined, signal),
    fetchJson<SimulationResponse>(
      '/api/bellandur/simulate',
      {
        flood_severity: 0,
        storm_severity: 0,
        access_threshold_min: 15,
        selected_ids: [],
      },
      signal,
    ),
  ])

  const versionStatus = evaluateDatasetCompatibility(
    map.dataset_version,
    network.dataset_version,
    baseline.dataset_version,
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
    baseline: versionStatus.baselineCompatible ? baseline : null,
    versionStatus,
  }
}
