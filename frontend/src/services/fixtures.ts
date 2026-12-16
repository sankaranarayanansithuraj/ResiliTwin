import baselineResponseJson from '../../../contracts/bellandur-v1/baseline.response.json'
import mapJson from '../../../contracts/bellandur-v1/map.json'
import networkJson from '../../../contracts/bellandur-v1/network.json'
import type {
  MapResponse,
  NetworkResponse,
  SimulationResponse,
} from '../types/contracts'

export const BELLANDUR_FIXTURES = {
  map: mapJson as unknown as MapResponse,
  network: networkJson as unknown as NetworkResponse,
  baseline: baselineResponseJson as unknown as SimulationResponse,
} as const
