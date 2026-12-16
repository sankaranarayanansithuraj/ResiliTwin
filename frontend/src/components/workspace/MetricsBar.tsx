import type {
  DatasetProvenanceMode,
  SimulationResponse,
} from '../../types/contracts'

interface MetricsBarProps {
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

export function MetricsBar({
  baselineData,
  provenanceMode,
  loading,
  hasUnappliedChanges,
  isOptimizationResult = false,
}: MetricsBarProps) {
  const summary = baselineData?.summary
  const snap = baselineData?.input_snapshot

  const accessLabel = isOptimizationResult
    ? 'Optimized Access'
    : snap && (snap.flood_severity > 0 || snap.storm_severity > 0)
      ? 'Scenario Access'
      : 'Baseline Access'

  return (
    <footer
      aria-label="Scenario metrics summary"
      className="shrink-0 w-full border-t border-light-outline-variant bg-light-surface-bright px-4 sm:px-5 py-1.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1">
        {loading ? (
          <span className="font-body text-body-sm text-light-on-surface-variant">
            Loading Bellandur simulation metrics…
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
                {summary.accessibility_percent.toFixed(1)}%
              </span>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Zones (Timely / Delayed / Disconnected)
              </span>
              <span className="font-label text-label-lg text-light-on-surface tabular-nums">
                {summary.timely_zones.length} / {summary.delayed_zones.length} /{' '}
                {summary.disconnected_zones.length}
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
                {summary.direct_failures} / {summary.cascading_failures}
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
          <span>
            {provenanceMode === 'synthetic_demo'
              ? 'Synthetic demo'
              : 'Mapped geography · Simulated hazards'}
          </span>
        </div>
      </div>
    </footer>
  )
}
