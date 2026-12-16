interface LedgerEntry {
  label: string
  detail: string
}

const DATA_LEDGER: readonly LedgerEntry[] = [
  {
    label: 'OpenStreetMap Data',
    detail:
      'Road network topology, building footprints, water bodies, and healthcare facility locations.',
  },
  {
    label: 'Flood & Storm Scenarios',
    detail:
      'Scenario-based flood and storm extent layers applied to test asset exposure under extreme weather.',
  },
  {
    label: 'Dependency Graphs',
    detail:
      'Directed infrastructure dependency graphs linking power substations, dewatering pumps, and road corridors.',
  },
  {
    label: 'Accessibility & Optimization',
    detail:
      'Dijkstra accessibility analysis paired with budget-constrained portfolio optimization across candidate upgrades.',
  },
  {
    label: 'Simulated Assumptions',
    detail:
      'All asset failure thresholds, pump capacities, and intervention costs are clearly disclosed simulated infrastructure assumptions.',
  },
]

export function Methodology() {
  return (
    <section
      id="methodology"
      className="w-full border-t border-light-outline-variant py-16 md:py-20 xl:py-section-lg bg-light-surface"
    >
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 xl:px-page-margin grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-gutter-lg">
        {/* Left Column: Scientific Methodology */}
        <div className="lg:col-span-5 flex flex-col gap-gutter-lg lg:pr-gutter-xl">
          <div className="flex flex-col gap-gutter-sm">
            <span className="font-label text-label-sm uppercase tracking-wider text-light-primary">
              Scientific Methodology
            </span>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface text-balance">
              Transparent network modeling and scenario analysis
            </h2>
          </div>

          <div className="flex flex-col gap-gutter-md">
            <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
              ResiliTwin models urban resilience as a coupled graph problem. OpenStreetMap street networks, healthcare locations, and scenario-based flood extents are combined into a directed infrastructure dependency graph.
            </p>
            <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
              For each storm scenario, Dijkstra accessibility analysis computes post-disruption travel impedance across surviving corridors, while budget-constrained portfolio optimization ranks candidate interventions under clearly disclosed simulated infrastructure assumptions.
            </p>
          </div>
        </div>

        {/* Right Column: Data Sources & Methodology Ledger */}
        <div id="data-sources" className="lg:col-span-7 flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-baseline justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant">
            <h3 className="font-headline text-title-lg text-light-on-surface">
              Data Sources &amp; Analytical Components
            </h3>
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Disclosed Model Scope
            </span>
          </div>

          <div className="flex flex-col">
            {DATA_LEDGER.map((entry) => (
              <div
                key={entry.label}
                className="grid grid-cols-1 sm:grid-cols-7 gap-gutter-xs sm:gap-gutter-md py-gutter-md border-b border-light-outline-variant items-baseline"
              >
                <span className="sm:col-span-2 font-label text-label-lg text-light-on-surface">
                  {entry.label}
                </span>
                <span className="sm:col-span-5 font-body text-body-md text-light-on-surface-variant">
                  {entry.detail}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
