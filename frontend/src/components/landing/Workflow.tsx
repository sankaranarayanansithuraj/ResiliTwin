import { motion } from 'motion/react'

interface WorkflowStep {
  number: string
  category: string
  title: string
  description: string
  image: string
  alt: string
}

const WORKFLOW_STEPS: readonly WorkflowStep[] = [
  {
    number: '01',
    category: 'Storm Exposure',
    title: 'Simulate',
    description:
      'Apply scenario-based flood and storm extents across OpenStreetMap street and building footprints to observe where water encroaches on low-lying blocks and bridge approaches.',
    image: '/images/workflow-simulate.svg',
    alt: 'Illustrative neighbourhood map showing floodwater encroaching from the lake edge into lower street blocks.',
  },
  {
    number: '02',
    category: 'Network Disruption',
    title: 'Analyse',
    description:
      "Trace cascading failures across the same neighbourhood's dependency graph and run Dijkstra shortest-path accessibility analysis as bridge crossings and arterial links sever.",
    image: '/images/workflow-analyse.svg',
    alt: 'Same illustrative neighbourhood showing severed road links, substation outage node, and disrupted bridge crossings.',
  },
  {
    number: '03',
    category: 'Adapted Resilience',
    title: 'Adapt',
    description:
      'Evaluate budget-constrained investment portfolios—reinforcing the lakefront embankment and hardening key arterial corridors to keep healthcare accessible during extreme weather.',
    image: '/images/workflow-adapt.svg',
    alt: 'Same illustrative neighbourhood after adaptation with reinforced forest-green embankment and restored arterial corridor.',
  },
]

export function Workflow() {
  return (
    <section className="w-full bg-light-surface-container-low border-t border-light-outline-variant py-16 md:py-20 xl:py-section-lg">
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 xl:px-page-margin flex flex-col gap-10 md:gap-section-md">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-end">
          <div className="lg:col-span-7 flex flex-col gap-gutter-sm">
            <span className="font-label text-label-sm uppercase tracking-wider text-light-primary">
              Decision Workflow
            </span>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface text-balance">
              Simulate, Analyse, Adapt
            </h2>
          </div>
          <p className="lg:col-span-5 font-body text-body-md text-light-on-surface-variant text-pretty">
            Follow a single illustrative neighbourhood from flood exposure through network disruption to targeted capital adaptation.
          </p>
        </div>

        <div className="flex flex-col border-t border-light-outline-variant">
          {WORKFLOW_STEPS.map((step) => (
            <motion.div
              key={step.number}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.24, ease: [0.2, 0, 0, 1] }}
              className="grid grid-cols-1 md:grid-cols-12 gap-gutter-lg py-gutter-xl border-b border-light-outline-variant items-center"
            >
              <div className="md:col-span-2 flex md:flex-col items-baseline md:items-start gap-gutter-md md:gap-gutter-xs">
                <span className="font-display text-headline-lg-mobile md:text-headline-lg text-light-primary tabular-nums">
                  {step.number}
                </span>
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  {step.category}
                </span>
              </div>

              <div className="md:col-span-5 flex flex-col gap-gutter-sm md:pr-gutter-xl">
                <h3 className="font-headline text-headline-md text-light-on-surface">
                  {step.title}
                </h3>
                <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                  {step.description}
                </p>
              </div>

              <div className="md:col-span-5">
                <div className="border border-light-outline-variant rounded-sm bg-light-surface-bright overflow-hidden">
                  <img
                    src={step.image}
                    alt={step.alt}
                    className="w-full aspect-[16/9] object-cover block"
                    loading="lazy"
                  />
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}
