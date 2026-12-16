import { useState } from 'react'
import {
  getSensitivity, protections, referenceKey, sameSelection, thresholds,
  type SensitivityRow,
} from '../../services/sensitivityData'

export interface SensitivityPanelProps {
  /** Pass networkData.dataset_version for a workspace-bound comparison. */
  networkVersion?: string | null
}

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 0,
})
const pct = (value: number) => `${value.toFixed(2)}%`

function intervention(id: string) {
  const match = /^pump-(\d+)-(backup|protection)$/.exec(id)
  return match ? `Pump ${match[1]} ${match[2] === 'backup' ? 'backup power' : 'protection upgrade'}` : id
}

function plan(row: SensitivityRow) {
  return row.selected.map(intervention).join(' + ') || 'No interventions'
}

function shade(access: number) {
  if (access >= 85) return 'bg-light-primary text-white'
  if (access >= 75) return 'bg-evergreen text-white'
  if (access >= 50) return 'bg-light-primary-container text-light-on-primary-container'
  return 'bg-light-surface-container-low text-light-on-surface'
}

export function SensitivityPanel({ networkVersion }: SensitivityPanelProps) {
  const [selectedKey, setSelectedKey] = useState(referenceKey)
  const data = getSensitivity(networkVersion)
  if ('error' in data) {
    return <p role="status" className="break-words rounded-md border p-3 text-sm">
      Sensitivity findings unavailable. {data.error}
    </p>
  }
  const { experiment, cases, reference, retained } = data
  const active = cases.get(selectedKey) ?? reference
  const changed = !sameSelection(active, reference)
  const scores = [
    ['No action', active.no_action],
    ['Greedy', active.greedy],
    ['Original plan', active.original_plan],
    ['Best achievable', active.best],
  ] as const

  return (
    <section aria-label="Bellandur sensitivity findings"
      className="@container min-w-0 space-y-3 rounded-lg border border-light-outline-variant bg-light-surface-bright p-3 font-body text-[13px] leading-5 text-light-on-surface tabular-nums [overflow-wrap:anywhere]">
      <header>
        <p className="font-label text-xs font-semibold uppercase tracking-wide text-evergreen">
          Bellandur · Precomputed experiments
        </p>
        <h2 className="font-headline text-lg font-bold text-light-primary">How stable is the investment plan?</h2>
        <p>These results stay fixed when you move the workspace sliders.</p>
        <p className="mt-1 font-semibold">
          {inr.format(experiment.budget_inr)} budget · Flood {experiment.flood_severity} · Storm {experiment.storm_severity}
        </p>
        <code className="text-xs text-light-on-surface-variant">{experiment.dataset_version}</code>
      </header>

      <div className="rounded-md bg-light-primary-container p-2.5 text-light-on-primary-container">
        <strong>The original plan stays selected in {retained} of {cases.size} cases.</strong>
        <p>{plan(reference)} at {reference.minutes} min and {reference.protection.toFixed(2)} protection
          {' '}({inr.format(reference.cost_inr)}). This count describes the tested settings and gives no probability of success.</p>
      </div>

      <div className="grid min-w-0 gap-3 @min-[40rem]:grid-cols-2">
        <div className="min-w-0">
          <table className="w-full table-fixed border-separate border-spacing-1 text-center text-xs">
            <caption className="pb-1 text-left text-[13px] font-semibold">
              Best timely access by threshold and pump protection
            </caption>
            <thead>
              <tr>
                <th scope="col" className="w-[18%]">Min</th>
                {protections.map(p => <th key={p} scope="col">{p.toFixed(2)}</th>)}
              </tr>
            </thead>
            <tbody>
              {thresholds.map(minutes => (
                <tr key={minutes}>
                  <th scope="row">{minutes}</th>
                  {protections.map(protection => {
                    const key = `${minutes}/${protection}`
                    const row = cases.get(key)
                    if (!row) return <td key={key}>Unavailable</td>
                    const different = !sameSelection(row, reference)
                    const label = key === referenceKey ? 'Original' : different ? 'Changed' : 'Same'
                    return (
                      <td key={key}>
                        <button type="button" aria-pressed={active === row}
                          aria-label={`${minutes} minutes, pump protection ${protection}, best timely access ${pct(row.best)}, ${label} plan`}
                          onClick={() => setSelectedKey(key)}
                          className={`min-h-12 w-full rounded-md py-1 font-semibold aria-pressed:ring-2 aria-pressed:ring-light-primary aria-pressed:ring-offset-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-water ${shade(row.best)}`}>
                          {pct(row.best)}
                          <span className="block text-[11px] font-normal">{label}</span>
                        </button>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs leading-4 text-light-on-surface-variant">
            Select a cell to inspect its results. Darker cells show higher access.
            “Changed” means the selected interventions differ from the original plan.
          </p>
        </div>

        <div aria-live="polite" aria-atomic="true" className="min-w-0 rounded-md bg-light-surface p-3">
          <h3 className="font-semibold">{active.minutes} min · {active.protection.toFixed(2)} protection</h3>
          <dl className="my-2 space-y-1">
            {scores.map(([label, score]) => (
              <div key={label} className="flex flex-wrap justify-between gap-x-2">
                <dt>{label}</dt><dd className="font-semibold">{pct(score)}</dd>
              </div>
            ))}
            <div className="flex flex-wrap justify-between gap-x-2 border-t border-light-outline-variant pt-1">
              <dt>Best minus original</dt><dd className="font-bold">{active.gap_pp.toFixed(2)} pp</dd>
            </div>
          </dl>
          <p className="text-xs text-light-on-surface-variant">pp = percentage points</p>
          <h4 className={`mt-2 font-bold ${changed ? 'text-[#804806]' : 'text-light-primary'}`}>
            {changed ? 'Recommendation changed' : 'Original recommendation retained'}
          </h4>
          <p>{plan(active)}</p>
          <p className="font-semibold">{inr.format(active.cost_inr)} investment</p>
        </div>
      </div>

      <div className="space-y-1.5 border-t border-light-outline-variant pt-2 text-xs leading-4 text-light-on-surface-variant">
        <h3 className="font-bold text-light-on-surface">Evidence and limitations</h3>
        <p><strong>Mapped geography.</strong> Roads mapped by © OpenStreetMap contributors and mapped hospital sites provide geographic context. Emergency hospital availability and entrances are unverified.</p>
        <p><strong>Synthetic infrastructure.</strong> Utility locations, pump protection and intervention costs are illustrative.</p>
        <p><strong>Operational stress simulation.</strong> Timely access is the share of 15 equally weighted residential origins reaching a destination within the threshold at an assumed 20 km/h. The model has not been validated against historical flood behavior.</p>
        <p><strong>Preliminary geographic screening.</strong> The separate 100 m tagged-lake screen at the 0 m relative height cutoff flagged 110 road edges for review. It provides no evidence of observed flooding and does not drive these simulations.</p>
      </div>
    </section>
  )
}
