import type { AnyOptimizationResponse, Intervention } from '../../types/contracts'
import {
  analyzePortfolio,
  formatInvestment,
  formatPoints,
  type PortfolioSummary,
} from '../../utils/portfolioAnalysis'

export interface PortfolioComparisonProps {
  result?: AnyOptimizationResponse | null
  interventions: readonly Intervention[]
  error?: string | null
  loading?: boolean
}

function Money({ amount }: { amount: number | null }) {
  return (
    <span title={formatInvestment(amount, false)}>
      {formatInvestment(amount)}
    </span>
  )
}

function PortfolioCard({ row }: { row: PortfolioSummary }) {
  const exact = row.key === 'exact'
  const metrics = [
    ['Timely origins', row.timely],
    ['Delayed', row.delayed],
    ['Disconnected', row.disconnected],
    [
      'Median reachable time',
      row.median === null ? null : `${row.median.toFixed(2)} min`,
    ],
    ['Direct failures', row.direct],
    ['Cascading failures', row.cascading],
    ['Closed roads', row.closed],
    ['Spent', <Money key="spent" amount={row.spent} />],
    ['Unspent', <Money key="left" amount={row.remaining} />],
  ] as const

  return (
    <article
      aria-label={row.label}
      className={`min-w-0 rounded-lg border bg-white p-3 ${
        exact ? 'border-light-primary' : 'border-light-outline-variant'
      }`}
    >
      <h3 className="font-headline text-base font-bold text-light-primary">
        {row.label}
      </h3>
      <div className="mt-2 font-label text-xs text-light-on-surface-variant">
        Timely access
      </div>
      <div className="font-headline text-2xl font-bold text-light-primary">
        {row.access === null ? 'Unavailable' : `${row.access.toFixed(2)}%`}
      </div>
      {row.access !== null && (
        <div
          role="meter"
          aria-label={`${row.label} timely access`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={row.access}
          aria-valuetext={`${row.access.toFixed(2)}%`}
          className="my-2 h-2 overflow-hidden rounded-full bg-light-surface-container"
        >
          <div
            className={`h-full rounded-full ${
              exact
                ? 'bg-evergreen'
                : row.key === 'no_action'
                  ? 'bg-light-outline'
                  : 'bg-water'
            }`}
            style={{ width: `${row.access}%` }}
          />
        </div>
      )}
      <p className="text-xs font-semibold text-light-primary">
        {row.key === 'no_action'
          ? 'Reference under selected hazards'
          : `${formatPoints(row.improvement)} vs no action`}
      </p>
      <dl className="my-3 divide-y divide-light-surface-container text-[13px]">
        {metrics.map(([label, metric]) => (
          <div
            key={label}
            className="flex flex-wrap justify-between gap-x-2 py-1.5"
          >
            <dt className="text-light-on-surface-variant">{label}</dt>
            <dd className="font-semibold">{metric ?? 'Unavailable'}</dd>
          </div>
        ))}
      </dl>
      <h4 className="font-label text-xs font-bold text-light-primary">
        Selected interventions
      </h4>
      {!row.investments?.length ? (
        <p className="mt-1 text-xs">
          {row.investments ? 'None' : 'Unavailable'}
        </p>
      ) : (
        <ul className="mt-2 space-y-2 text-xs">
          {row.investments.map((item) => (
            <li
              key={item.id}
              className="rounded bg-light-surface-container-low p-2"
            >
              <div className="flex flex-wrap justify-between gap-1 font-semibold">
                <span>{item.name}</span>
                <Money amount={item.cost} />
              </div>
              {item.name !== item.id && (
                <code className="text-light-on-surface-variant">{item.id}</code>
              )}
            </li>
          ))}
        </ul>
      )}
    </article>
  )
}

export function PortfolioComparison({
  result,
  interventions,
  error,
  loading = false,
}: PortfolioComparisonProps) {
  if (error) {
    return (
      <p role="alert" className="text-sm text-[#9B2C2C]">
        {error}
      </p>
    )
  }
  if (loading) return <p role="status">Comparing investment portfolios…</p>
  if (!result) {
    return (
      <p role="status">Run optimization to compare investment portfolios.</p>
    )
  }

  const analysis = analyzePortfolio(result, interventions)
  if ('error' in analysis) return <p role="alert">{analysis.error}</p>
  const input = result.input_snapshot

  return (
    <section
      aria-label="Portfolio comparison"
      className="@container min-w-0 space-y-3 rounded-lg bg-light-surface p-3 font-body text-sm text-light-on-surface tabular-nums [overflow-wrap:anywhere]"
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-headline text-lg font-bold text-light-primary">
            Investment comparison
          </h2>
          <p className="text-xs text-light-on-surface-variant">
            Flood {input.flood_severity} · Storm {input.storm_severity} ·{' '}
            {input.access_threshold_min} min threshold
          </p>
        </div>
        <div className="rounded-md bg-light-primary px-3 py-2 text-xs text-white">
          Budget <strong>{formatInvestment(input.budget_inr, false)}</strong>
        </div>
      </header>
      <div className="grid grid-cols-1 gap-3 @min-[42rem]:grid-cols-3">
        {analysis.portfolios.map((row) => (
          <PortfolioCard key={row.key} row={row} />
        ))}
      </div>
      <div className="rounded-md bg-light-primary-container p-3 text-light-on-primary-container">
        <h3 className="font-headline font-bold">
          What changes with the exact plan?
        </h3>
        <p className="mt-1 leading-relaxed">{analysis.explanation}</p>
      </div>
      <p className="text-xs text-light-on-surface-variant">
        pp = percentage points · ₹1L = ₹1,00,000 ·{' '}
        {result.evaluated_portfolios ?? 'Unavailable'} portfolios evaluated
      </p>
      {!!result.warnings?.length && (
        <details className="text-xs text-light-on-surface-variant">
          <summary className="cursor-pointer font-semibold">
            Model assumptions and limitations
          </summary>
          {result.warnings.map((warning) => (
            <p className="mt-2" key={warning}>
              {warning}
            </p>
          ))}
        </details>
      )}
    </section>
  )
}
