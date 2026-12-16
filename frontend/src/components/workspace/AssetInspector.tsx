import { Info, X, Zap } from 'lucide-react'
import type { JoinedIndexes } from '../../store/workspaceStore'
import type {
  AssetStatus,
  SelectedAssetRef,
  SimulationResponse,
} from '../../types/contracts'

interface AssetInspectorProps {
  selectedAsset: SelectedAssetRef | null
  indexes: JoinedIndexes
  baselineData: SimulationResponse | null
  onSelectAsset: (asset: SelectedAssetRef | null) => void
  onClose: () => void
}

const STATUS_BADGE_STYLES: Record<
  AssetStatus,
  { label: string; className: string }
> = {
  operational: {
    label: 'Operational',
    className: 'border-[#176B56]/40 bg-[#E3F5EF] text-[#103D35]',
  },
  direct_failure: {
    label: 'Direct Failure',
    className: 'border-[#C13F3F]/40 bg-[#FDF2F2] text-[#9B2C2C]',
  },
  cascading_failure: {
    label: 'Cascading Failure',
    className: 'border-[#D97706]/40 bg-[#FEF7EC] text-[#92400E]',
  },
  baseline_unavailable: {
    label: 'Baseline Unavailable',
    className: 'border-[#757875]/40 bg-[#F0F1EE] text-[#454745]',
  },
}

function PropertyRow({
  label,
  value,
  fallback = 'Not provided',
}: {
  label: string
  value: string | number | boolean | null | undefined
  fallback?: string
}) {
  const formatted =
    value === null ||
    value === undefined ||
    value === '' ||
    (typeof value === 'number' && !Number.isFinite(value))
      ? fallback
      : typeof value === 'boolean'
        ? value
          ? 'Yes'
          : 'No'
        : String(value)

  return (
    <div className="grid grid-cols-5 gap-2 py-2 border-b border-light-outline-variant items-baseline">
      <dt className="col-span-2 font-label text-label-sm text-light-on-surface-variant">
        {label}
      </dt>
      <dd className="col-span-3 font-body text-body-sm text-light-on-surface tabular-nums break-words">
        {formatted}
      </dd>
    </div>
  )
}

export function AssetInspector({
  selectedAsset,
  indexes,
  baselineData,
  onSelectAsset,
  onClose,
}: AssetInspectorProps) {
  const supplyAssets = Object.values(indexes.suppliesById)

  const getAssetStatus = (id: string): AssetStatus => {
    if (!baselineData) return 'baseline_unavailable'
    return (
      baselineData.asset_states[id] ??
      baselineData.facility_states[id] ??
      'baseline_unavailable'
    )
  }

  const renderDetails = () => {
    if (!selectedAsset) {
      return (
        <div className="p-4 flex flex-col gap-5">
          <div className="p-3 rounded-sm border border-light-outline-variant bg-light-surface flex flex-col gap-1.5">
            <span className="font-label text-label-sm text-light-primary">
              Select a map feature
            </span>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Click any road segment, residential zone, facility, or pump on the map to inspect its joined GeoJSON, network, and scenario properties.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
                Simulated Grid Nodes
              </span>
              <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                {supplyAssets.length}
              </span>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Supply locations and dependencies are illustrative. Select a node to inspect its status.
            </p>

            {supplyAssets.length === 0 ? (
              <p className="font-body text-body-sm text-light-outline">
                No schematic supply nodes loaded.
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {supplyAssets.map((supply) => {
                  const status = getAssetStatus(supply.id)
                  const badge = STATUS_BADGE_STYLES[status]
                  return (
                    <li key={supply.id}>
                      <button
                        type="button"
                        onClick={() =>
                          onSelectAsset({ kind: 'supply', id: supply.id })
                        }
                        className="w-full p-2.5 rounded-sm border border-light-outline-variant bg-light-surface hover:border-light-primary text-left flex items-center justify-between gap-2 transition-colors duration-state-change ease-state-change"
                      >
                        <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-on-surface">
                          <Zap
                            className="w-3.5 h-3.5 text-light-primary"
                            aria-hidden="true"
                          />
                          {supply.id}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded-sm border font-label text-label-sm ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
      )
    }

    if (selectedAsset.kind === 'road') {
      const geo = indexes.roadFeaturesById[selectedAsset.id]
      const net = indexes.networkRoadsById[selectedAsset.id]
      if (!geo && !net) return null
      const props = geo?.properties
      const status = getAssetStatus(selectedAsset.id)
      const badge = STATUS_BADGE_STYLES[status]
      const stress = baselineData?.road_stress[selectedAsset.id]
      const isClosed = baselineData
        ? baselineData.closed_road_ids.includes(selectedAsset.id)
        : null

      return (
        <div className="p-4 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="font-label text-label-sm uppercase tracking-wider text-light-primary">
                Road Segment
              </span>
              <h3 className="font-headline text-headline-md text-light-on-surface">
                {selectedAsset.id}
              </h3>
            </div>
            <span
              className={`px-2 py-0.5 rounded-sm border font-label text-label-sm ${badge.className}`}
            >
              {badge.label}
            </span>
          </div>

          <dl className="border-t border-light-outline-variant">
            <PropertyRow label="From / To" value={`${net?.from_node ?? props?.from_node} → ${net?.to_node ?? props?.to_node}`} />
            <PropertyRow label="Parallel Key" value={net?.parallel_key ?? props?.parallel_key} />
            <PropertyRow label="Length (m)" value={net?.length_m ?? props?.length_m} />
            <PropertyRow label="Speed (km/h)" value={net?.speed_kmh ?? props?.speed_kmh} />
            <PropertyRow label="Travel (min)" value={net?.travel_min ?? props?.travel_min} />
            <PropertyRow label="Exposure" value={net?.exposure ?? props?.exposure} />
            <PropertyRow label="Tolerance" value={net?.tolerance ?? props?.tolerance} />
            <PropertyRow label="Pump ID" value={net?.pump_id} />
            <PropertyRow label="Road stress" value={stress} />
            <PropertyRow label="Closed" value={isClosed} />
            <PropertyRow label="Source" value={net?.source ?? props?.source} />
          </dl>
        </div>
      )
    }

    if (selectedAsset.kind === 'zone') {
      const geo = indexes.zoneFeaturesById[selectedAsset.id]
      if (!geo) return null
      const props = geo.properties
      const access = baselineData?.zone_accessibility.find(
        (z) => z.zone_id === selectedAsset.id,
      )

      return (
        <div className="p-4 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="font-label text-label-sm uppercase tracking-wider text-light-primary">
                Residential Zone
              </span>
              <h3 className="font-headline text-headline-md text-light-on-surface">
                Zone {selectedAsset.id}
              </h3>
            </div>
            {access && (
              <span className="px-2 py-0.5 rounded-sm border border-[#176B56]/40 bg-[#E3F5EF] text-[#103D35] font-label text-label-sm capitalize">
                {access.status}
              </span>
            )}
          </div>

          <dl className="border-t border-light-outline-variant">
            <PropertyRow label="Road Node" value={props.road_node} />
            <PropertyRow label="Weight" value={props.weight} />
            <PropertyRow label="Weight Basis" value={props.weight_basis} />
            <PropertyRow label="Baseline Connected" value={props.baseline_connected} />
            <PropertyRow label="Assigned Facility" value={access?.facility_id} />
            <PropertyRow
              label="Travel Time"
              value={access?.travel_min !== null && access?.travel_min !== undefined ? `${access.travel_min} min` : null}
            />
            <PropertyRow
              label="Path Edges"
              value={access?.path_edge_ids.length ? access.path_edge_ids.join(' → ') : null}
            />
            <PropertyRow label="Source" value={props.source} />
          </dl>
        </div>
      )
    }

    if (
      selectedAsset.kind === 'facility' ||
      selectedAsset.kind === 'reference_facility'
    ) {
      const isReference = selectedAsset.kind === 'reference_facility'
      const geo = isReference
        ? indexes.referenceFacilityFeaturesById[selectedAsset.id]
        : indexes.facilityFeaturesById[selectedAsset.id]
      if (!geo) return null
      const props = geo.properties
      const netFac = indexes.networkFacilitiesById[selectedAsset.id]
      const status = getAssetStatus(selectedAsset.id)
      const badge = isReference
        ? {
            label: 'Reference-only',
            className: 'border-[#60716B]/40 bg-[#F0F1EE] text-[#454745]',
          }
        : STATUS_BADGE_STYLES[status]
      const categoryText = isReference
        ? 'Reference Healthcare (Not Simulation-Eligible)'
        : Boolean(props.point_method) ||
            props.source?.toLowerCase().includes('openstreetmap')
          ? 'Emergency Hospital · OSM Footprint'
          : 'Emergency Hospital · Directory Record'
      const availabilityAssumed =
        props.availability_assumed ?? netFac?.availability_assumed

      return (
        <div className="p-4 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="font-label text-label-sm uppercase tracking-wider text-light-primary">
                {categoryText}
              </span>
              <h3 className="font-headline text-headline-md text-light-on-surface">
                {props.name || selectedAsset.id}
              </h3>
            </div>
            <span
              className={`px-2 py-0.5 rounded-sm border font-label text-label-sm shrink-0 ${badge.className}`}
            >
              {badge.label}
            </span>
          </div>

          <dl className="border-t border-light-outline-variant">
            <PropertyRow label="Facility ID" value={props.id} />
            <PropertyRow
              label="Routing Eligibility"
              value={isReference ? 'Excluded (reference only)' : 'Emergency destination'}
            />
            <PropertyRow label="Availability Assumed" value={availabilityAssumed} />
            <PropertyRow label="Road Node" value={props.road_node} />
            <PropertyRow label="Backup Power" value={props.backup} />
            <PropertyRow
              label="Supply IDs"
              value={
                Array.isArray(props.supply_ids)
                  ? props.supply_ids.length
                    ? props.supply_ids.join(', ')
                    : 'None'
                  : undefined
              }
            />
            <PropertyRow label="Service Assumption" value={props.service_assumption} />
            <PropertyRow label="Service Source" value={props.service_source} />
            <PropertyRow
              label="Snap Distance (m)"
              value={
                typeof props.snap_m === 'number' && Number.isFinite(props.snap_m)
                  ? props.snap_m.toFixed(1)
                  : undefined
              }
            />
            <PropertyRow label="Facility Source" value={props.facility_source} />
            <PropertyRow label="Point Method" value={props.point_method} />
            <PropertyRow label="Source" value={props.source} />
          </dl>
        </div>
      )
    }

    if (selectedAsset.kind === 'pump') {
      const pump = indexes.pumpsById[selectedAsset.id]
      if (!pump) return null
      const status = getAssetStatus(pump.id)
      const badge = STATUS_BADGE_STYLES[status]

      return (
        <div className="p-4 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="font-label text-label-sm uppercase tracking-wider text-light-primary">
                Drainage Pump
              </span>
              <h3 className="font-headline text-headline-md text-light-on-surface">
                {pump.id}
              </h3>
            </div>
            <span
              className={`px-2 py-0.5 rounded-sm border font-label text-label-sm ${badge.className}`}
            >
              {badge.label}
            </span>
          </div>

          <dl className="border-t border-light-outline-variant">
            <PropertyRow
              label="Upstream IDs"
              value={pump.upstream_ids.length ? pump.upstream_ids.join(', ') : 'None'}
            />
            <PropertyRow label="Dependency Rule" value={pump.dependency_rule} />
            <PropertyRow label="Protection" value={pump.protection} />
            <PropertyRow
              label="Protected Edges"
              value={pump.protected_edge_ids.join(', ')}
            />
            <PropertyRow
              label="Center [lon, lat]"
              value={
                pump.center
                  ? `${pump.center[0].toFixed(4)}, ${pump.center[1].toFixed(4)}`
                  : null
              }
            />
            <PropertyRow label="Source" value={pump.source} />
          </dl>
        </div>
      )
    }

    const supply = indexes.suppliesById[selectedAsset.id]
    if (!supply) return null
    const status = getAssetStatus(supply.id)
    const badge = STATUS_BADGE_STYLES[status]
    const coords = supply.geometry?.coordinates ?? supply.center

    return (
      <div className="p-4 flex flex-col gap-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="font-label text-label-sm uppercase tracking-wider text-light-primary">
              Supply Node (Schematic)
            </span>
            <h3 className="font-headline text-headline-md text-light-on-surface">
              {supply.id}
            </h3>
          </div>
          <span
            className={`px-2 py-0.5 rounded-sm border font-label text-label-sm ${badge.className}`}
          >
            {badge.label}
          </span>
        </div>

        <dl className="border-t border-light-outline-variant">
          <PropertyRow label="Kind" value={supply.kind} />
          <PropertyRow label="Storm Threshold" value={supply.storm_threshold} />
          <PropertyRow
            label="Coordinates [lon, lat]"
            value={
              coords ? `${coords[0].toFixed(4)}, ${coords[1].toFixed(4)}` : undefined
            }
          />
          <PropertyRow label="Source" value={supply.source} />
        </dl>
      </div>
    )
  }

  return (
    <aside
      aria-label="Asset inspector"
      className="w-full lg:w-[320px] shrink-0 border-t lg:border-t-0 lg:border-l border-light-outline-variant bg-light-surface-bright flex flex-col lg:h-full overflow-y-auto"
    >
      <div className="px-4 py-3 border-b border-light-outline-variant flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Info className="w-4 h-4 text-light-primary" aria-hidden="true" />
          <h2 className="font-headline text-title-md text-light-on-surface">
            Asset Inspector
          </h2>
        </div>

        <div className="flex items-center gap-1">
          {selectedAsset && (
            <button
              type="button"
              onClick={() => onSelectAsset(null)}
              className="px-2 py-1 rounded-sm font-label text-label-sm text-light-on-surface-variant hover:text-light-primary"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            aria-label="Close asset inspector"
            onClick={onClose}
            className="p-1 rounded-sm text-light-on-surface-variant hover:text-light-on-surface"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex-1">{renderDetails()}</div>
    </aside>
  )
}
