import type { DatasetVersionStatus, SimulationResponse } from '../../types/contracts'

interface MetricsBarProps {
  baselineData: SimulationResponse | null
  versionStatus: DatasetVersionStatus | null
  isSyntheticDemo: boolean
}

export function MetricsBar({
  baselineData,
  versionStatus,
  isSyntheticDemo,
}: MetricsBarProps) {
  const summary = baselineData?.summary

  return (
    <footer
      aria-label="Scenario metrics summary"
      className="shrink-0 w-full border-t border-light-outline-variant bg-light-surface-bright px-4 sm:px-5 py-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        {summary ? (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <div className="flex items-baseline gap-2">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Timely access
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
                {summary.median_reachable_min !== null
                  ? `${summary.median_reachable_min.toFixed(2)} min`
                  : '—'}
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
          {baselineData?.model_version && (
            <span>Model: {baselineData.model_version}</span>
          )}
          {versionStatus && (
            <span>
              Dataset: {versionStatus.networkVersion}
              {isSyntheticDemo ? ' (Synthetic demo)' : ''}
            </span>
          )}
        </div>
      </div>
    </footer>
  )
}
