import { ChevronDown, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import type {
  DataMode,
  HazardFocus,
  Intervention,
  SyntheticScenarioPreset,
} from '../../types/contracts'

interface ScenarioControlsProps {
  dataMode: DataMode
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
  syntheticScenarios?: SyntheticScenarioPreset[]
  selectedInterventionIds?: string[]
  onToggleIntervention?: (id: string) => void
  onClearInterventions?: () => void
  children: React.ReactNode
}

const HAZARD_OPTIONS: readonly { id: HazardFocus; label: string }[] = [
  { id: 'combined', label: 'Combined' },
  { id: 'flood', label: 'Flood' },
  { id: 'storm', label: 'Storm' },
]

const SCENARIO_PRESETS = [
  { label: 'Normal', flood: 0, storm: 0 },
  { label: 'Flood only', flood: 1, storm: 0 },
  { label: 'Storm only', flood: 0, storm: 1 },
  { label: 'Compound', flood: 1, storm: 1 },
] as const

const BUDGET_PRESETS = [
  { label: '₹10L', value: 1000000 },
  { label: '₹25L', value: 2500000 },
  { label: '₹40L', value: 4000000 },
] as const

function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount)
}

function formatScenarioLabel(scenarioId: string): string {
  if (scenarioId === 'baseline') return 'Baseline'
  if (scenarioId === 'flood') return 'Flood'
  if (scenarioId === 'storm') return 'Storm'
  if (scenarioId === 'compound') return 'Compound'
  return scenarioId
}

export function ScenarioControls({
  dataMode,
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
  syntheticScenarios = [],
  selectedInterventionIds = [],
  onToggleIntervention,
  onClearInterventions,
  children,
}: ScenarioControlsProps) {
  const floodDisabled = hazardFocus === 'storm'
  const stormDisabled = hazardFocus === 'flood'
  const [upgradesOpen, setUpgradesOpen] = useState(false)
  const isSyntheticMode = dataMode === 'synthetic'

  const effectiveFlood = floodDisabled ? 0 : floodSeverity
  const effectiveStorm = stormDisabled ? 0 : stormSeverity

  const activePresets =
    isSyntheticMode && syntheticScenarios.length > 0
      ? syntheticScenarios.map((p) => ({
          label: formatScenarioLabel(p.scenario_id),
          flood: p.flood_severity,
          storm: p.storm_severity,
          threshold: p.access_threshold_min,
        }))
      : SCENARIO_PRESETS.map((p) => ({
          label: p.label,
          flood: p.flood,
          storm: p.storm,
          threshold: undefined as number | undefined,
        }))

  const selectedCostInr = interventions
    .filter((item) => selectedInterventionIds.includes(item.id))
    .reduce((sum, item) => sum + item.cost_inr, 0)

  const modeBadgeLabel =
    dataMode === 'synthetic'
      ? 'Synthetic Fixture'
      : dataMode === 'fixture'
        ? 'Offline Fixture'
        : 'Bellandur'

  return (
    <aside
      aria-label="Scenario configuration"
      className="w-full lg:w-[272px] xl:w-[288px] shrink-0 border-b lg:border-b-0 lg:border-r border-light-outline-variant bg-light-surface-bright flex flex-col lg:h-full overflow-hidden"
    >
      <div className="px-4 py-2.5 border-b border-light-outline-variant flex items-center justify-between shrink-0">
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
          {modeBadgeLabel}
        </span>
      </div>

      <div className="p-3.5 flex flex-col gap-3 flex-1 min-h-0 overflow-y-auto">
        {/* Scenario Presets */}
        <div className="flex flex-col gap-1.5">
          <span className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
            Scenario Presets
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {activePresets.map((preset) => {
              const active =
                hazardFocus === 'combined' &&
                Math.abs(effectiveFlood - preset.flood) < 0.01 &&
                Math.abs(effectiveStorm - preset.storm) < 0.01
              return (
                <button
                  key={preset.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    onHazardFocusChange('combined')
                    onFloodSeverityChange(preset.flood)
                    onStormSeverityChange(preset.storm)
                    if (preset.threshold !== undefined) {
                      onAccessThresholdChange(preset.threshold)
                    }
                  }}
                  className={`px-2 py-1.5 rounded-sm border font-label text-label-sm transition-colors duration-state-change ease-state-change ${
                    active
                      ? 'border-light-primary bg-light-secondary-container text-light-primary'
                      : 'border-light-outline-variant bg-light-surface text-light-on-surface-variant hover:border-light-primary hover:text-light-on-surface'
                  }`}
                >
                  {preset.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Hazard Selector */}
        <div className="flex flex-col gap-1.5">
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
                className={`py-1 rounded-sm font-label text-label-sm transition-colors duration-state-change ease-state-change ${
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

        {/* Flood & Storm Severity Sliders */}
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <label
                htmlFor="flood-severity-slider"
                className="font-label text-label-lg text-light-on-surface"
              >
                Flood Severity
              </label>
              <span className="px-1.5 py-0.5 rounded-sm bg-light-surface border border-light-outline-variant font-label text-label-sm text-light-primary tabular-nums">
                {floodDisabled ? '0.00' : floodSeverity.toFixed(2)}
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
            <div className="flex justify-between font-label text-[11px] text-light-outline tabular-nums">
              <span>0.0 Baseline</span>
              <span>1.0 Severe</span>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <label
                htmlFor="storm-severity-slider"
                className="font-label text-label-lg text-light-on-surface"
              >
                Storm Severity
              </label>
              <span className="px-1.5 py-0.5 rounded-sm bg-light-surface border border-light-outline-variant font-label text-label-sm text-light-primary tabular-nums">
                {stormDisabled ? '0.00' : stormSeverity.toFixed(2)}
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
            <div className="flex justify-between font-label text-[11px] text-light-outline tabular-nums">
              <span>0.0 Baseline</span>
              <span>1.0 Severe</span>
            </div>
          </div>
        </div>

        {/* Access Threshold & Capital Budget */}
        <div className="flex flex-col gap-2.5 pt-2.5 border-t border-light-outline-variant">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="access-threshold-input"
              className="font-label text-label-lg text-light-on-surface"
            >
              Access Threshold
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="access-threshold-input"
                type="number"
                min={1}
                step={1}
                value={accessThresholdMin}
                onChange={(e) => onAccessThresholdChange(Number(e.target.value))}
                className="w-16 px-2 py-1 rounded-sm border border-light-outline-variant bg-light-surface font-body text-body-sm text-light-on-surface text-right tabular-nums focus:border-light-primary focus:outline-none"
              />
              <span className="font-label text-label-sm text-light-on-surface-variant">
                min
              </span>
            </div>
          </div>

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
              className="w-full px-2.5 py-1 rounded-sm border border-light-outline-variant bg-light-surface font-body text-body-sm text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none"
            />
            <div className="grid grid-cols-3 gap-1">
              {BUDGET_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => onBudgetInrChange(preset.value)}
                  className={`py-1 rounded-sm border font-label text-label-sm tabular-nums transition-colors duration-state-change ease-state-change ${
                    budgetInr === preset.value
                      ? 'border-light-primary bg-light-secondary-container text-light-primary'
                      : 'border-light-outline-variant bg-light-surface text-light-on-surface-variant hover:border-light-primary'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Interactive Intervention Selection in Synthetic Mode; Collapsible Candidate Upgrades otherwise */}
        {isSyntheticMode ? (
          <div className="pt-2 border-t border-light-outline-variant flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
                Interventions ({interventions.length})
              </span>
              <div className="flex items-center gap-2">
                {selectedInterventionIds.length > 0 && onClearInterventions && (
                  <button
                    type="button"
                    onClick={onClearInterventions}
                    className="font-label text-[11px] text-light-primary hover:underline"
                  >
                    Clear ({selectedInterventionIds.length})
                  </button>
                )}
              </div>
            </div>

            {interventions.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant">
                No interventions loaded.
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {interventions.map((item) => {
                  const checked = selectedInterventionIds.includes(item.id)
                  return (
                    <li key={item.id}>
                      <label
                        className={`px-2.5 py-1.5 rounded-sm border flex flex-col gap-0.5 cursor-pointer transition-colors duration-state-change ease-state-change ${
                          checked
                            ? 'border-light-primary bg-light-secondary-container/70'
                            : 'border-light-outline-variant bg-light-surface hover:border-light-primary'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => onToggleIntervention?.(item.id)}
                              className="accent-[#103D35] shrink-0"
                            />
                            <span className="font-label text-label-sm text-light-on-surface truncate">
                              {item.name ?? item.id}
                            </span>
                          </span>
                          <span className="font-label text-label-sm text-light-primary tabular-nums shrink-0">
                            {formatInr(item.cost_inr)}
                          </span>
                        </div>
                        <div className="pl-5 font-body text-[11px] leading-4 text-light-on-surface-variant">
                          <code>{item.id}</code> ·{' '}
                          {item.changes
                            .map((c) => `${c.target_id}.${c.field} = ${String(c.value)}`)
                            .join(', ')}
                        </div>
                      </label>
                    </li>
                  )
                })}
              </ul>
            )}

            <div className="flex items-center justify-between font-label text-[11px] text-light-on-surface-variant tabular-nums">
              <span>Selected cost</span>
              <span
                className={
                  selectedCostInr > budgetInr
                    ? 'text-[#9B2C2C] font-semibold'
                    : 'text-light-primary font-semibold'
                }
              >
                {formatInr(selectedCostInr)}
                {selectedCostInr > budgetInr ? ' (over budget)' : ''}
              </span>
            </div>
          </div>
        ) : (
          <div className="pt-2 border-t border-light-outline-variant">
            <button
              type="button"
              aria-expanded={upgradesOpen}
              onClick={() => setUpgradesOpen((prev) => !prev)}
              className="w-full flex items-center justify-between py-1 text-left text-light-on-surface-variant hover:text-light-primary transition-colors duration-state-change ease-state-change"
            >
              <span className="font-label text-label-sm uppercase tracking-wider">
                Candidate Upgrades ({interventions.length})
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-state-change ${
                  upgradesOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {upgradesOpen && (
              <div className="mt-2">
                {interventions.length === 0 ? (
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    No interventions loaded.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {interventions.map((item) => (
                      <li
                        key={item.id}
                        className="px-2.5 py-1.5 rounded-sm border border-light-outline-variant bg-light-surface flex flex-col gap-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-label text-label-sm text-light-on-surface truncate">
                            {item.id}
                          </span>
                          <span className="font-label text-label-sm text-light-primary tabular-nums shrink-0">
                            {formatInr(item.cost_inr)}
                          </span>
                        </div>
                        <div className="font-body text-[12px] leading-4 text-light-on-surface-variant">
                          {item.changes
                            .map((c) => `${c.target_id}.${c.field} = ${String(c.value)}`)
                            .join(', ')}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {children}
    </aside>
  )
}
