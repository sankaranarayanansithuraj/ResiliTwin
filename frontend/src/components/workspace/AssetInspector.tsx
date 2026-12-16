import { GitBranch, Info, Navigation, Play, X, Zap } from 'lucide-react'
import { useState } from 'react'
import type { CascadePlayback, PlaybackSpeed } from '../../hooks/useCascadePlayback'
import { resolveAssetStatus } from '../../services/apiNormalization'
import {
  findZoneAccessibility,
  reconstructZoneRoute,
} from '../../services/routes'
import type { JoinedIndexes } from '../../store/workspaceStore'
import type {
  AssetStatus,
  DataMode,
  SelectedAssetRef,
  SimulationResponse,
  ZoneAccessStatus,
} from '../../types/contracts'
import {
  explainFailure,
  traceDownstream,
  traceUpstream,
  type CascadeAnalysis,
} from '../../utils/cascadeAnalysis'
import {
  resolveCascadeAssetCoordinate,
  resolveCascadeAssetLabel,
  resolveCascadeAssetRef,
} from '../../utils/cascadeLookup'

interface AssetInspectorProps {
  dataMode?: DataMode
  selectedAsset: SelectedAssetRef | null
  indexes: JoinedIndexes
  baselineData: SimulationResponse | null
  normalBaselineData?: SimulationResponse | null
  postInvestmentData?: SimulationResponse | null
  beforeData?: SimulationResponse | null
  cascadeAnalysis: CascadeAnalysis
  cascadePlayback: CascadePlayback
  onSelectAsset: (asset: SelectedAssetRef | null) => void
  onFitRoute?: () => void
  onPlayCascadeChain?: (assetId: string) => void
  onClose: () => void
}

function FailureControls({
  cascadePlayback,
  indexes,
  onSelectAsset,
}: Pick<AssetInspectorProps, 'cascadePlayback' | 'indexes' | 'onSelectAsset'>) {
  const player = cascadePlayback
  if (!player.totalSteps) return null
  const playing = player.status === 'playing'
  const end = player.status === 'completed'
  function asset(id: string) {
    const targetRef = resolveCascadeAssetRef(id, indexes)
    if (!targetRef) return <span key={id}>{id}</span>
    return (
      <button
        type="button"
        key={id}
        className="underline break-all text-teal-800"
        onClick={() => {
          player.pause()
          onSelectAsset(targetRef)
        }}
      >
        {id}
      </button>
    )
  }
  const style =
    'rounded border border-light-outline-variant px-2 py-1 hover:bg-white disabled:opacity-40'
  return (
    <section
      aria-label="Failure playback"
      className="border-b border-light-outline-variant bg-[#f3f8f6] px-4 py-3 text-xs space-y-2"
    >
      <div className="flex justify-between">
        <strong>Failure sequence</strong>
        <span>
          {player.stepIndex + 1} / {player.totalSteps}
        </span>
      </div>
      <div className="flex gap-1 items-center">
        <button
          type="button"
          className={style}
          disabled={player.stepIndex < 0}
          onClick={player.previousStep}
        >
          Back
        </button>
        {!player.reducedMotion && (
          <button
            type="button"
            className={style}
            onClick={
              playing ? player.pause : end ? player.replay : player.play
            }
          >
            {playing ? 'Pause' : end ? 'Replay' : 'Play'}
          </button>
        )}
        <button
          type="button"
          className={style}
          disabled={end}
          onClick={player.nextStep}
        >
          Next
        </button>
        <button type="button" className={style} onClick={player.reset}>
          Reset
        </button>
        {!player.reducedMotion && (
          <select
            className="ml-auto"
            aria-label="Playback speed"
            value={player.speed}
            onChange={(e) =>
              player.setSpeed(Number(e.target.value) as PlaybackSpeed)
            }
          >
            {[0.5, 1, 2, 4].map((n) => (
              <option key={n} value={n}>
                {n}×
              </option>
            ))}
          </select>
        )}
      </div>
      <p className="text-slate-600">
        Evaluation order only. Use Cascade Explorer for progressive map playback.
      </p>
      {player.currentStep?.events.map((event, i) => (
        <div key={i} className="rounded bg-white p-2">
          <div className="flex gap-1 flex-wrap">
            {event.cause_ids.map(asset)} → {asset(event.asset_id)}
          </div>
          <p className="mt-1">{event.reason}</p>
        </div>
      ))}
    </section>
  )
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

function formatTravelTime(minutes: number | null | undefined): string {
  if (minutes === undefined) return 'Not provided'
  if (minutes === null) return 'Disconnected'
  if (!Number.isFinite(minutes)) return 'Not provided'
  return `${minutes.toFixed(2)} min`
}

const ZONE_ACCESS_BADGES: Record<
  ZoneAccessStatus | 'restored',
  { label: string; className: string }
> = {
  timely: {
    label: 'Timely',
    className: 'border-[#00877D]/40 bg-[#E3F5EF] text-[#08372F]',
  },
  delayed: {
    label: 'Delayed',
    className: 'border-[#D97706]/40 bg-[#FEF7EC] text-[#92400E]',
  },
  disconnected: {
    label: 'Disconnected',
    className: 'border-[#C13F3F]/40 bg-[#FDF2F2] text-[#9B2C2C]',
  },
  restored: {
    label: 'Restored',
    className: 'border-[#7139CE]/40 bg-[#F5F0FC] text-[#5B21B6]',
  },
}

function CascadeChainSection({
  assetId,
  cascadeAnalysis,
  indexes,
  onSelectAsset,
  onPlayCascadeChain,
}: {
  assetId: string
  cascadeAnalysis: CascadeAnalysis
  indexes: JoinedIndexes
  onSelectAsset: (asset: SelectedAssetRef | null) => void
  onPlayCascadeChain?: (assetId: string) => void
}) {
  const [showAllDownstream, setShowAllDownstream] = useState(false)
  const node = cascadeAnalysis.nodes.get(assetId)
  if (!node || (node.events.length === 0 && node.dependentIds.size === 0)) {
    return null
  }

  const immediateCauses = Array.from(node.causeIds)
  const upstream = traceUpstream(cascadeAnalysis, assetId).filter(
    (n) => n.events.length > 0 || n.id === 'storm' || n.id === 'flood',
  )
  const downstream = traceDownstream(cascadeAnalysis, assetId).filter(
    (n) => n.events.length > 0,
  )
  const visibleDownstream = showAllDownstream
    ? downstream
    : downstream.slice(0, 10)

  const renderAssetButton = (id: string, tone: 'cause' | 'downstream') => {
    const targetRef = resolveCascadeAssetRef(id, indexes)
    const label = resolveCascadeAssetLabel(id, indexes)
    const hasCoord = resolveCascadeAssetCoordinate(id, indexes) !== null
    const toneClass =
      tone === 'cause'
        ? 'border-[#D97706]/40 bg-[#FEF7EC] text-[#92400E]'
        : 'border-[#C13F3F]/35 bg-[#FDF2F2] text-[#9B2C2C]'

    if (!targetRef) {
      return (
        <span
          key={id}
          className="inline-flex items-center px-2 py-0.5 rounded-sm border border-light-outline-variant bg-light-surface font-label text-[11px] text-light-on-surface-variant"
        >
          {label}
        </span>
      )
    }

    return (
      <button
        key={id}
        type="button"
        onClick={() => onSelectAsset(targetRef)}
        title={
          hasCoord
            ? `Inspect and focus ${label}`
            : `Inspect ${label} (no map coordinates)`
        }
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-sm border font-label text-[11px] hover:underline ${toneClass}`}
      >
        <span>{label}</span>
        {!hasCoord && <span className="opacity-70">(no coords)</span>}
      </button>
    )
  }

  return (
    <div className="px-4 pb-4 pt-3 border-t border-light-outline-variant flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-label text-label-sm uppercase tracking-wider text-light-primary">
          <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
          Failure Cascade Chain
        </span>
        {onPlayCascadeChain && (
          <button
            type="button"
            onClick={() => onPlayCascadeChain(assetId)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-forest text-white font-label text-[11px] hover:bg-evergreen"
          >
            <Play className="w-3 h-3" aria-hidden="true" />
            <span>Play chain</span>
          </button>
        )}
      </div>

      {node.events.length > 0 && (
        <div className="flex flex-col gap-1.5">
          {node.events.map((ev) => (
            <p
              key={`${ev.step}-${ev.asset_id}`}
              className="p-2 rounded-sm border border-light-outline-variant bg-light-surface font-body text-[12px] leading-4 text-light-on-surface"
            >
              {explainFailure(ev)}
            </p>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-1">
        <span className="font-label text-[11px] text-light-on-surface-variant">
          Immediate Causes ({immediateCauses.length})
        </span>
        {immediateCauses.length === 0 ? (
          <span className="font-body text-[12px] text-light-outline">
            None reported.
          </span>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {immediateCauses.map((id) => renderAssetButton(id, 'cause'))}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <span className="font-label text-[11px] text-light-on-surface-variant">
          Upstream Dependencies ({upstream.length})
        </span>
        {upstream.length === 0 ? (
          <span className="font-body text-[12px] text-light-outline">
            Direct trigger (no upstream nodes).
          </span>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {upstream.map((u) => renderAssetButton(u.id, 'cause'))}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <span className="font-label text-[11px] text-light-on-surface-variant">
          Downstream Consequences ({downstream.length})
        </span>
        {downstream.length === 0 ? (
          <span className="font-body text-[12px] text-light-outline">
            No downstream asset failures triggered.
          </span>
        ) : (
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap gap-1.5">
              {visibleDownstream.map((d) =>
                renderAssetButton(d.id, 'downstream'),
              )}
            </div>
            {downstream.length > 10 && (
              <button
                type="button"
                onClick={() => setShowAllDownstream((prev) => !prev)}
                className="self-start font-label text-[11px] text-light-primary hover:underline"
              >
                {showAllDownstream
                  ? 'Show fewer'
                  : `Show all ${downstream.length} affected assets`}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export function AssetInspector({
  dataMode,
  selectedAsset,
  indexes,
  baselineData,
  normalBaselineData,
  postInvestmentData,
  beforeData,
  cascadeAnalysis,
  cascadePlayback,
  onSelectAsset,
  onFitRoute,
  onPlayCascadeChain,
  onClose,
}: AssetInspectorProps) {
  const supplyAssets = Object.values(indexes.suppliesById)
  const pumpAssets = Object.values(indexes.pumpsById)

  const getAssetStatus = (id: string): AssetStatus =>
    resolveAssetStatus(baselineData, id)

  const resolveAssetRef = (id: string): SelectedAssetRef | null => {
    if (indexes.suppliesById[id]) return { kind: 'supply', id }
    if (indexes.pumpsById[id]) return { kind: 'pump', id }
    if (indexes.roadFeaturesById[id]) return { kind: 'road', id }
    if (indexes.facilityFeaturesById[id]) return { kind: 'facility', id }
    if (indexes.zoneFeaturesById[id]) return { kind: 'zone', id }
    return null
  }

  const renderDetails = () => {
    if (!selectedAsset) {
      const failedAssets = baselineData?.failed_assets ?? []
      const closedRoadIds = baselineData?.closed_road_ids ?? []
      const showZoneRoutes =
        Boolean(baselineData?.zone_accessibility.length) &&
        (dataMode === 'synthetic' ||
          (baselineData?.zone_accessibility.length ?? 0) <= 12)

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

          {showZoneRoutes && baselineData && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
                  Zone Accessibility &amp; Routes
                </span>
                <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                  {baselineData.zone_accessibility.length}
                </span>
              </div>
              <ul className="flex flex-col gap-1.5">
                {baselineData.zone_accessibility.map((za) => {
                  const beforeZa = findZoneAccessibility(beforeData, za.zone_id)
                  const restored = Boolean(
                    beforeData &&
                      za.status === 'timely' &&
                      beforeZa &&
                      beforeZa.status !== 'timely',
                  )
                  const badge = restored
                    ? ZONE_ACCESS_BADGES.restored
                    : ZONE_ACCESS_BADGES[za.status]
                  return (
                    <li key={za.zone_id}>
                      <button
                        type="button"
                        onClick={() =>
                          onSelectAsset({ kind: 'zone', id: za.zone_id })
                        }
                        className="w-full p-2.5 rounded-sm border border-light-outline-variant bg-light-surface hover:border-light-primary text-left flex flex-col gap-1 transition-colors duration-state-change ease-state-change"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-label text-label-sm text-light-on-surface">
                            Zone {za.zone_id}
                            {za.facility_id ? ` → ${za.facility_id}` : ''}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded-sm border font-label text-[11px] ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <div className="font-body text-[12px] text-light-on-surface-variant tabular-nums">
                          {za.travel_min !== null
                            ? `${za.travel_min} min · ${za.path_edge_ids.join(' → ') || 'Direct'}`
                            : 'No passable route'}
                        </div>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}

          {baselineData && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
                  Failed Assets &amp; Closed Roads
                </span>
                <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                  {failedAssets.length}
                </span>
              </div>
              <div className="font-body text-[12px] text-light-on-surface-variant">
                Closed roads:{' '}
                <span className="font-medium text-light-on-surface">
                  {closedRoadIds.length > 0 ? closedRoadIds.join(', ') : 'None'}
                </span>
              </div>
              {failedAssets.length === 0 ? (
                <p className="font-body text-body-sm text-light-outline">
                  No failed assets under current conditions.
                </p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {failedAssets.map((id) => {
                    const status = getAssetStatus(id)
                    const badge = STATUS_BADGE_STYLES[status]
                    const ref = resolveAssetRef(id)
                    return (
                      <li key={id}>
                        <button
                          type="button"
                          disabled={!ref}
                          onClick={() => ref && onSelectAsset(ref)}
                          className="w-full p-2 rounded-sm border border-light-outline-variant bg-light-surface hover:border-light-primary text-left flex items-center justify-between gap-2 disabled:opacity-75"
                        >
                          <span className="font-label text-label-sm text-light-on-surface truncate">
                            {id}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded-sm border font-label text-[11px] shrink-0 ${badge.className}`}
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
          )}

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
                Simulated Grid Nodes
              </span>
              <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                {supplyAssets.length + (pumpAssets.length <= 4 ? pumpAssets.length : 0)}
              </span>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Supply locations and dependencies are illustrative. Select a node to inspect its status.
            </p>

            {supplyAssets.length === 0 && pumpAssets.length === 0 ? (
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
                {pumpAssets.length <= 4 &&
                  pumpAssets.map((pump) => {
                    const status = getAssetStatus(pump.id)
                    const badge = STATUS_BADGE_STYLES[status]
                    return (
                      <li key={pump.id}>
                        <button
                          type="button"
                          onClick={() =>
                            onSelectAsset({ kind: 'pump', id: pump.id })
                          }
                          className="w-full p-2.5 rounded-sm border border-light-outline-variant bg-light-surface hover:border-light-primary text-left flex items-center justify-between gap-2 transition-colors duration-state-change ease-state-change"
                        >
                          <span className="font-label text-label-sm text-light-on-surface">
                            {pump.id} (pump)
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
      const access = findZoneAccessibility(baselineData, selectedAsset.id)
      const normalAccess = findZoneAccessibility(
        normalBaselineData,
        selectedAsset.id,
      )
      const beforeAccess = findZoneAccessibility(beforeData, selectedAsset.id)
      const postAccess = findZoneAccessibility(
        postInvestmentData,
        selectedAsset.id,
      )

      const routeInfo = reconstructZoneRoute({
        zoneId: selectedAsset.id,
        roadFeaturesById: indexes.roadFeaturesById,
        currentResult: baselineData,
        baselineResult: normalBaselineData ?? null,
        beforeResult: beforeData,
      })

      const isRestoredNow = routeInfo.routeKind === 'restored'
      const willRestoreAfter = Boolean(
        !beforeData &&
          postAccess &&
          postAccess.status === 'timely' &&
          access &&
          access.status !== 'timely',
      )

      const restoredSummary = isRestoredNow
        ? 'Yes — investment restored timely access'
        : willRestoreAfter
          ? 'Restored under post-investment plan'
          : beforeData && access?.status === 'disconnected'
            ? 'No — remains disconnected'
            : beforeData && beforeAccess?.status === 'timely' && access?.status === 'timely'
              ? 'No — already timely before investment'
              : postInvestmentData
                ? 'No'
                : 'No investment applied'

      const statusBadge = isRestoredNow
        ? ZONE_ACCESS_BADGES.restored
        : access
          ? ZONE_ACCESS_BADGES[access.status]
          : null

      const assignedFacId = access?.facility_id ?? null
      const assignedFacilityName = assignedFacId
        ? (indexes.facilityFeaturesById[assignedFacId]?.properties.name ??
          indexes.networkFacilitiesById[assignedFacId]?.name ??
          assignedFacId)
        : null

      const thresholdMin = baselineData?.input_snapshot.access_threshold_min
      const hasAnyRouteGeom =
        routeInfo.features.length > 0 ||
        routeInfo.historicalFallbackFeatures.length > 0

      return (
        <div className="p-4 flex flex-col gap-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="font-label text-label-sm uppercase tracking-wider text-light-primary">
                Residential Origin
              </span>
              <h3 className="font-headline text-headline-md text-light-on-surface break-words">
                {props.name || selectedAsset.id}
              </h3>
            </div>
            {statusBadge && (
              <span
                className={`px-2 py-0.5 rounded-sm border font-label text-label-sm shrink-0 ${statusBadge.className}`}
              >
                {statusBadge.label}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {onFitRoute && (
              <button
                type="button"
                disabled={!hasAnyRouteGeom}
                onClick={onFitRoute}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border border-light-outline-variant bg-light-surface font-label text-label-sm text-light-on-surface hover:border-light-primary hover:text-light-primary disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Fit route</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onSelectAsset(null)}
              className="px-2.5 py-1 rounded-sm border border-light-outline-variant bg-light-surface font-label text-label-sm text-light-on-surface-variant hover:text-[#9B2C2C] hover:border-[#C13F3F]/40"
            >
              Clear selection
            </button>
          </div>

          {access?.status === 'disconnected' &&
            routeInfo.historicalFallbackFeatures.length > 0 && (
              <div className="px-2.5 py-2 rounded-sm border border-[#5B7B8C]/40 bg-[#EDF4F7] text-[#285068] font-body text-[12px] leading-4">
                Currently <strong>Disconnected</strong>. Dashed slate path on the
                map is the normal baseline route for historical reference only —
                corridors along it are blocked.
              </div>
            )}

          {routeInfo.missingEdgeIds.length > 0 && (
            <div className="px-2.5 py-2 rounded-sm border border-[#B7791F]/40 bg-[#FEF7EC] text-[#6B440A] font-body text-[12px] leading-4">
              {routeInfo.missingEdgeIds.length} route edge ID(s) not present in
              map road geometry; skipped without straight-line bridging.
            </div>
          )}

          <dl className="border-t border-light-outline-variant">
            <PropertyRow label="Origin ID" value={props.id} />
            <PropertyRow label="Origin Name" value={props.name} />
            <div className="grid grid-cols-5 gap-2 py-2 border-b border-light-outline-variant items-baseline">
              <dt className="col-span-2 font-label text-label-sm text-light-on-surface-variant">
                Assigned Hospital
              </dt>
              <dd className="col-span-3 font-body text-body-sm text-light-on-surface break-words">
                {assignedFacId && assignedFacilityName ? (
                  <button
                    type="button"
                    onClick={() =>
                      onSelectAsset({ kind: 'facility', id: assignedFacId })
                    }
                    className="text-left text-light-primary underline hover:text-light-on-primary-container"
                  >
                    {assignedFacilityName}
                  </button>
                ) : (
                  <span className="text-[#9B2C2C] font-medium">
                    Disconnected (None reachable)
                  </span>
                )}
              </dd>
            </div>
            <PropertyRow
              label="Baseline Travel"
              value={
                normalBaselineData
                  ? formatTravelTime(normalAccess?.travel_min ?? null)
                  : undefined
              }
            />
            <PropertyRow
              label="Current Travel"
              value={
                baselineData
                  ? formatTravelTime(access?.travel_min ?? null)
                  : undefined
              }
            />
            {postInvestmentData && (
              <PropertyRow
                label="Post-Investment"
                value={formatTravelTime(postAccess?.travel_min ?? null)}
              />
            )}
            <PropertyRow
              label="Access Status"
              value={
                isRestoredNow
                  ? 'Restored (Timely)'
                  : access
                    ? ZONE_ACCESS_BADGES[access.status].label
                    : undefined
              }
            />
            <PropertyRow
              label="Route Segments"
              value={
                access !== null
                  ? access.path_edge_ids.length
                  : undefined
              }
            />
            <PropertyRow
              label="Access Threshold"
              value={
                thresholdMin !== undefined ? `${thresholdMin} min` : undefined
              }
            />
            <PropertyRow label="Access Restored" value={restoredSummary} />
            <PropertyRow label="Road Node" value={props.road_node} />
            <PropertyRow label="Weight" value={props.weight} />
            <PropertyRow label="Weight Basis" value={props.weight_basis} />
            <PropertyRow label="Baseline Connected" value={props.baseline_connected} />
            <PropertyRow
              label="Path Edges"
              value={
                access?.path_edge_ids.length
                  ? access.path_edge_ids.join(' → ')
                  : access?.status === 'disconnected'
                    ? 'None (Disconnected)'
                    : undefined
              }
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
        : props.source === 'synthetic'
          ? 'Emergency Hospital · Synthetic Fixture'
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
          <PropertyRow label="Dependency Rule" value={supply.dependency_rule} />
          <PropertyRow label="Exposure" value={supply.exposure} />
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

      <FailureControls
        cascadePlayback={cascadePlayback}
        indexes={indexes}
        onSelectAsset={onSelectAsset}
      />
      <div className="flex-1">
        {renderDetails()}
        {selectedAsset && (
          <CascadeChainSection
            assetId={selectedAsset.id}
            cascadeAnalysis={cascadeAnalysis}
            indexes={indexes}
            onSelectAsset={onSelectAsset}
            onPlayCascadeChain={onPlayCascadeChain}
          />
        )}
      </div>
    </aside>
  )
}
