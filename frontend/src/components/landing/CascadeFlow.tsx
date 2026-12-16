import { useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'

interface CascadeNode {
  step: number
  tag: string
  title: string
  summary: string
  stageExplanation: string
  icon: ReactNode
}

const CASCADE_NODES: readonly CascadeNode[] = [
  {
    step: 1,
    tag: '01 · Trigger',
    title: 'Storm',
    summary: 'Extreme rainfall overtops local drainage basins.',
    stageExplanation:
      'Stage 01 active — Extreme rainfall overtops local drainage basins and exposes low-lying infrastructure corridors.',
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M6 15H18C19.6569 15 21 13.6569 21 12C21 10.4812 19.8712 9.2266 18.4079 9.0279C17.934 6.1743 15.4563 4 12.5 4C9.18629 4 6.5 6.68629 6.5 10C4.567 10.249 3 11.9001 3 13.9C3 14.5075 3.49249 15 4.1 15H6Z"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <path
          d="M8 18L7 20M12 18L11 20M16 18L15 20"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    step: 2,
    tag: '02 · Grid',
    title: 'Power outage',
    summary: 'Low-lying substations trip offline under flood exposure.',
    stageExplanation:
      'Stage 02 active — Floodwater reaches distribution substations, causing localized grid trips across feeder zones.',
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M13 3L5 14H12L11 21L19 10H12L13 3Z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    step: 3,
    tag: '03 · Drainage',
    title: 'Pump failure',
    summary: 'De-energized pump stations halt stormwater dewatering.',
    stageExplanation:
      'Stage 03 active — Substation outages de-energize drainage pumps, allowing surface water to accumulate along arterial corridors.',
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="7" stroke="currentColor" strokeWidth="1.5" />
        <path d="M12 5V19M5 12H19" stroke="currentColor" strokeWidth="1.25" />
        <circle cx="12" cy="12" r="2.5" fill="currentColor" />
      </svg>
    ),
  },
  {
    step: 4,
    tag: '04 · Mobility',
    title: 'Road closure',
    summary: 'Submerged arterials sever primary transit corridors.',
    stageExplanation:
      'Stage 04 active — Submerged arterial roads and junctions sever primary east–west transit connections.',
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M5 19L9 5M15 5L19 19"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M12 7V10M12 14V17"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M4 12H20"
          stroke="#653C30"
          strokeWidth="1.5"
          strokeDasharray="2 2"
        />
      </svg>
    ),
  },
  {
    step: 5,
    tag: '05 · Outcome',
    title: 'Healthcare access disruption',
    summary: 'Neighborhoods lose timely reachability to hospitals.',
    stageExplanation:
      'Stage 05 active — Severed road links isolate neighborhoods from regional hospitals and community clinics.',
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect
          x="4"
          y="4"
          width="16"
          height="16"
          rx="2"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <path
          d="M12 8V16M8 12H16"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="square"
        />
      </svg>
    ),
  },
]

export function CascadeFlow() {
  const [activeStage, setActiveStage] = useState(3)

  const currentNode =
    CASCADE_NODES.find((node) => node.step === activeStage) ?? CASCADE_NODES[0]

  return (
    <section
      id="overview"
      className="w-full border-t border-light-outline-variant py-16 md:py-20 xl:py-section-lg bg-light-surface"
    >
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 xl:px-page-margin flex flex-col gap-10 md:gap-section-md">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-end">
          <div className="lg:col-span-6 flex flex-col gap-gutter-sm">
            <span className="font-label text-label-sm uppercase tracking-wider text-light-primary">
              Cascading Failure
            </span>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface text-balance">
              How infrastructure failures cascade
            </h2>
          </div>
          <div className="lg:col-span-6 flex items-end lg:justify-end">
            <p className="font-body text-body-md text-light-on-surface-variant text-pretty max-w-prose">
              Select any node along the dependency graph to trace how storm exposure propagates across power, drainage, road mobility, and healthcare access.
            </p>
          </div>
        </div>

        {/* Continuous Connected Node Diagram (No Rectangular Cards) */}
        <div className="relative pt-gutter-md md:pt-gutter-lg pb-gutter-md">
          <div
            className="hidden md:block absolute top-14 left-[10%] right-[10%] h-px bg-light-outline-variant z-0"
            aria-hidden="true"
          />

          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-gutter-lg items-start">
            {CASCADE_NODES.map((node, index) => {
              const isActive = node.step <= activeStage
              const isConnectorActive = node.step < activeStage
              const isLast = index === CASCADE_NODES.length - 1

              return (
                <button
                  key={node.step}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setActiveStage(node.step)}
                  className="group flex flex-col items-start text-left gap-gutter-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-light-primary"
                >
                  <div className="w-full flex items-center gap-gutter-sm">
                    <div
                      className={`w-14 h-14 rounded-full border flex items-center justify-center shrink-0 transition-colors duration-state-change ease-state-change ${
                        isActive
                          ? 'border-light-primary bg-light-secondary-container text-light-primary'
                          : 'border-light-outline-variant bg-light-surface-bright text-light-on-surface-variant group-hover:border-light-primary'
                      }`}
                    >
                      {node.icon}
                    </div>

                    {!isLast && (
                      <div
                        className={`hidden md:block flex-1 h-px relative transition-colors duration-state-change ease-state-change ${
                          isConnectorActive
                            ? 'bg-light-primary text-light-primary'
                            : 'bg-light-outline-variant text-light-on-surface-variant'
                        }`}
                        aria-hidden="true"
                      >
                        <svg
                          width="10"
                          height="10"
                          viewBox="0 0 10 10"
                          fill="none"
                          className="absolute right-0 -top-[4.5px]"
                        >
                          <path
                            d="M2 1L7 5L2 9"
                            stroke="currentColor"
                            strokeWidth="1.25"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col gap-gutter-xs pr-gutter-sm">
                    <span
                      className={`font-label text-label-sm tabular-nums transition-colors duration-state-change ease-state-change ${
                        isActive
                          ? 'text-light-primary'
                          : 'text-light-on-surface-variant'
                      }`}
                    >
                      {node.tag}
                    </span>
                    <h3 className="font-headline text-title-md text-light-on-surface">
                      {node.title}
                    </h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
                      {node.summary}
                    </p>
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* Progressive Cascade Status Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md border-t border-light-outline-variant pt-gutter-md">
          <div className="min-h-[28px] flex items-center" aria-live="polite">
            <AnimatePresence mode="wait" initial={false}>
              <motion.p
                key={activeStage}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15, ease: [0.2, 0, 0, 1] }}
                className="font-body text-body-md text-light-on-surface"
              >
                {currentNode.stageExplanation}
              </motion.p>
            </AnimatePresence>
          </div>

          <div className="flex items-center gap-gutter-md shrink-0">
            <button
              type="button"
              onClick={() => setActiveStage(activeStage === 5 ? 1 : 5)}
              className="font-label text-label-sm text-light-primary hover:underline px-gutter-sm py-gutter-xs"
            >
              {activeStage === 5 ? 'Reset trace to stage 01' : 'Trace full cascade'}
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
