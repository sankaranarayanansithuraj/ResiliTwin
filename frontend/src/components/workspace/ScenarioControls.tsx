import { Lock, SlidersHorizontal } from 'lucide-react'
import type { HazardFocus, Intervention } from '../../types/contracts'

interface ScenarioControlsProps {
  hazardFocus: HazardFocus
  onHazardFocusChange: (focus: HazardFocus) => void
  floodSeverity: number
  onFloodSeverityChange: (value: number) => void
  stormSeverity: number
  onStormSeverityChange: (value: number) => void
  accessThresholdMin: number
  onAccessThresholdChange: (value: number) => void
  budgetInr: number
  onBudgetInrChange: (value: number) => void
  interventions: Intervention[]
}

const HAZARD_OPTIONS: readonly { id: HazardFocus; label: string }[] = [
  { id: 'combined', label: 'Combined' },
  { id: 'flood', label: 'Flood' },
  { id: 'storm', label: 'Storm' },
]

function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount)
}

export function ScenarioControls({
  hazardFocus,
  onHazardFocusChange,
  floodSeverity,
  onFloodSeverityChange,
  stormSeverity,
  onStormSeverityChange,
  accessThresholdMin,
  onAccessThresholdChange,
  budgetInr,
  onBudgetInrChange,
  interventions,
}: ScenarioControlsProps) {
  const floodDisabled = hazardFocus === 'storm'
  const stormDisabled = hazardFocus === 'flood'

  return (
    <aside
      aria-label="Scenario configuration"
      className="w-full lg:w-[280px] shrink-0 border-b lg:border-b-0 lg:border-r border-light-outline-variant bg-light-surface-bright flex flex-col lg:h-full overflow-y-auto"
    >
      <div className="px-4 py-3 border-b border-light-outline-variant flex items-center justify-between">
        <div className="flex items-center gap-2">
          <SlidersHorizontal
            className="w-4 h-4 text-light-primary"
            aria-hidden="true"
          />
          <h2 className="font-headline text-title-md text-light-on-surface">
            Scenario Controls
          </h2>
        </div>
        <span className="font-label text-label-sm text-light-on-surface-variant">
          Bellandur
        </span>
      </div>

      <div className="p-4 flex flex-col gap-5 flex-1">
        {/* Hazard Selector */}
        <div className="flex flex-col gap-2">
          <span className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
            Hazard Focus
          </span>
          <div
            role="group"
            aria-label="Hazard selector"
            className="grid grid-cols-3 border border-light-outline-variant rounded-sm bg-light-surface p-0.5 gap-0.5"
          >
            {HAZARD_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={hazardFocus === option.id}
                onClick={() => onHazardFocusChange(option.id)}
                className={`py-1.5 rounded-sm font-label text-label-sm transition-colors duration-state-change ease-state-change ${
                  hazardFocus === option.id
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {/* Flood Severity */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="flood-severity-slider"
              className="font-label text-label-lg text-light-on-surface"
            >
              Flood Severity
            </label>
            <span className="font-label text-label-sm text-light-primary tabular-nums">
              {floodSeverity.toFixed(2)}
            </span>
          </div>
          <input
            id="flood-severity-slider"
            type="range"
            min={0}
            max={1}
            step={0.05}
            disabled={floodDisabled}
            value={floodSeverity}
            onChange={(e) => onFloodSeverityChange(Number(e.target.value))}
            className="w-full accent-[#103D35] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          />
          <div className="flex justify-between font-label text-label-sm text-light-outline tabular-nums">
            <span>0.0</span>
            <span>0.5</span>
            <span>1.0</span>
          </div>
        </div>

        {/* Storm Severity */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="storm-severity-slider"
              className="font-label text-label-lg text-light-on-surface"
            >
              Storm Severity
            </label>
            <span className="font-label text-label-sm text-light-primary tabular-nums">
              {stormSeverity.toFixed(2)}
            </span>
          </div>
          <input
            id="storm-severity-slider"
            type="range"
            min={0}
            max={1}
            step={0.05}
            disabled={stormDisabled}
            value={stormSeverity}
            onChange={(e) => onStormSeverityChange(Number(e.target.value))}
            className="w-full accent-[#103D35] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          />
          <div className="flex justify-between font-label text-label-sm text-light-outline tabular-nums">
            <span>0.0</span>
            <span>0.5</span>
            <span>1.0</span>
          </div>
        </div>

        {/* Accessibility Threshold */}
        <div className="flex flex-col gap-1.5 pt-2 border-t border-light-outline-variant">
          <div className="flex items-center justify-between">
            <label
              htmlFor="access-threshold-input"
              className="font-label text-label-lg text-light-on-surface"
            >
              Access Threshold
            </label>
            <span className="font-label text-label-sm text-light-on-surface-variant">
              minutes
            </span>
          </div>
          <input
            id="access-threshold-input"
            type="number"
            min={1}
            step={1}
            value={accessThresholdMin}
            onChange={(e) => onAccessThresholdChange(Number(e.target.value))}
            className="w-full px-2.5 py-1.5 rounded-sm border border-light-outline-variant bg-light-surface font-body text-body-sm text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
          />
        </div>

        {/* Capital Budget (INR) */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="budget-inr-input"
              className="font-label text-label-lg text-light-on-surface"
            >
              Capital Budget
            </label>
            <span className="font-label text-label-sm text-light-primary tabular-nums">
              {formatInr(budgetInr)}
            </span>
          </div>
          <input
            id="budget-inr-input"
            type="number"
            min={0}
            step={100000}
            value={budgetInr}
            onChange={(e) => onBudgetInrChange(Number(e.target.value))}
            className="w-full px-2.5 py-1.5 rounded-sm border border-light-outline-variant bg-light-surface font-body text-body-sm text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
          />
        </div>

        {/* Contract Candidate Interventions (Read-Only Inventory) */}
        <div className="flex flex-col gap-2 pt-2 border-t border-light-outline-variant">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
              Candidate Upgrades
            </span>
            <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
              {interventions.length}
            </span>
          </div>

          {interventions.length === 0 ? (
            <p className="font-body text-body-sm text-light-on-surface-variant">
              No interventions loaded.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {interventions.map((item) => (
                <li
                  key={item.id}
                  className="p-2.5 rounded-sm border border-light-outline-variant bg-light-surface flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-label-sm text-light-on-surface truncate">
                      {item.id}
                    </span>
                    <span className="font-label text-label-sm text-light-primary tabular-nums shrink-0">
                      {formatInr(item.cost_inr)}
                    </span>
                  </div>
                  <div className="font-body text-body-sm text-light-on-surface-variant">
                    {item.changes
                      .map((c) => `${c.target_id}.${c.field} = ${String(c.value)}`)
                      .join(', ')}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Disabled Phase Actions */}
      <div className="p-4 border-t border-light-outline-variant bg-light-surface flex flex-col gap-2">
        <button
          type="button"
          disabled
          title="Simulation execution is scheduled for the next implementation phase."
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-sm border border-light-outline-variant bg-light-surface-container text-light-on-surface-variant font-label text-label-lg opacity-70 cursor-not-allowed"
        >
          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Run Simulation</span>
        </button>
        <button
          type="button"
          disabled
          title="Budget portfolio optimization is scheduled for the optimization implementation phase."
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-sm border border-light-outline-variant bg-light-surface text-light-on-surface-variant font-label text-label-sm opacity-70 cursor-not-allowed"
        >
          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Optimize Portfolio</span>
        </button>
        <p className="font-body text-body-sm text-light-outline text-center">
          Baseline inspection active. Simulation &amp; optimization actions unlock in subsequent steps.
        </p>
      </div>
    </aside>
  )
}
