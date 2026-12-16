import {
  normalizeNonNegativeFinite,
  normalizeZoneCount,
} from '../../services/apiNormalization'
import type {
  DataMode,
  DatasetProvenanceMode,
  SimulationResponse,
} from '../../types/contracts'

interface MetricsBarProps {
  dataMode?: DataMode
  baselineData: SimulationResponse | null
  provenanceMode: DatasetProvenanceMode
  loading: boolean
  hasUnappliedChanges: boolean
  isOptimizationResult?: boolean
}

function formatMedianMinutes(minutes: number | null): string {
  if (minutes === null || !Number.isFinite(minutes)) return '—'
  return Number.isInteger(minutes)
    ? `${minutes} min`
    : `${minutes.toFixed(2)} min`
}

function formatAccessPercent(value: number, dataMode?: DataMode): string {
  if (dataMode === 'synthetic') {
    return Number.isInteger(value) ? `${value}%` : `${value.toFixed(2)}%`
  }
  return `${value.toFixed(1)}%`
}

export function MetricsBar({
  dataMode,
  baselineData,
  provenanceMode,
  loading,
  hasUnappliedChanges,
  isOptimizationResult = false,
}: MetricsBarProps) {
  const summary = baselineData?.summary
  const snap = baselineData?.input_snapshot
  const accessPct = summary
    ? normalizeNonNegativeFinite(summary.accessibility_percent, 100)
    : null
  const timelyCount = summary ? normalizeZoneCount(summary.timely_zones) : null
  const delayedCount = summary ? normalizeZoneCount(summary.delayed_zones) : null
  const disconnectedCount = summary
    ? normalizeZoneCount(summary.disconnected_zones)
    : null
  const directCount = summary ? normalizeZoneCount(summary.direct_failures) : null
  const cascadeCount = summary
    ? normalizeZoneCount(summary.cascading_failures)
    : null

  const accessLabel = isOptimizationResult
    ? 'Optimized Access'
    : snap && (snap.flood_severity > 0 || snap.storm_severity > 0)
      ? 'Scenario Access'
      : 'Baseline Access'

  const loadingText =
    dataMode === 'synthetic'
      ? 'Loading synthetic simulation metrics…'
      : dataMode === 'fixture'
        ? 'Loading offline fixture metrics…'
        : 'Loading Bellandur simulation metrics…'

  const provenanceText =
    dataMode === 'fixture'
      ? 'Offline fixture (static)'
      : dataMode === 'synthetic'
        ? 'Synthetic API (interactive)'
        : provenanceMode === 'synthetic_demo'
          ? 'Synthetic demo'
          : 'Mapped geography · Simulated hazards'

  return (
    <footer
      aria-label="Scenario metrics summary"
      className="shrink-0 w-full border-t border-light-outline-variant bg-light-surface-bright px-4 sm:px-5 py-1.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1">
        {loading ? (
          <span className="font-body text-body-sm text-light-on-surface-variant">
            {loadingText}
          </span>
        ) : summary ? (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            {hasUnappliedChanges && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-sm border border-[#B7791F]/45 bg-[#FEF7EC] text-[#8A5A12] font-label text-[11px] uppercase tracking-wider">
                Unapplied edits · Showing F {snap?.flood_severity ?? 0} / S{' '}
                {snap?.storm_severity ?? 0}
              </span>
            )}

            <div className="flex items-baseline gap-2">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                {accessLabel}
              </span>
              <span className="font-headline text-title-md text-light-primary tabular-nums">
                {accessPct !== null ? formatAccessPercent(accessPct, dataMode) : 'Unavailable'}
              </span>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Zones (Timely / Delayed / Disconnected)
              </span>
              <span className="font-label text-label-lg text-light-on-surface tabular-nums">
                {timelyCount ?? '—'} / {delayedCount ?? '—'} /{' '}
                {disconnectedCount ?? '—'}
              </span>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Median Reachable
              </span>
              <span className="font-label text-label-lg text-light-on-surface tabular-nums">
                {formatMedianMinutes(summary.median_reachable_min)}
              </span>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Failures (Direct / Cascade)
              </span>
              <span className="font-label text-label-lg text-light-on-surface tabular-nums">
                {directCount ?? '—'} / {cascadeCount ?? '—'}
              </span>
            </div>
          </div>
        ) : (
          <span className="font-body text-body-sm text-light-on-surface-variant">
            No compatible baseline simulation loaded for the active dataset version.
          </span>
        )}

        <div className="flex flex-wrap items-center gap-3 font-label text-label-sm text-light-on-surface-variant tabular-nums">
          {baselineData?.uncertainty?.mode && (
            <span>Uncertainty: {baselineData.uncertainty.mode}</span>
          )}
          {baselineData?.model_version && (
            <span>Model: {baselineData.model_version}</span>
          )}
          <span>{provenanceText}</span>
        </div>
      </div>
    </footer>
  )
}
