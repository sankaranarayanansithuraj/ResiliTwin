import { ArrowRight } from 'lucide-react'

interface ClosingCTAProps {
  onOpenWorkspace: () => void
}

export function ClosingCTA({ onOpenWorkspace }: ClosingCTAProps) {
  return (
    <section className="relative w-full bg-light-primary text-light-on-primary py-16 md:py-20 xl:py-section-lg border-t border-light-primary overflow-hidden">
      {/* Subtle Topographic Contour Artwork */}
      <svg
        viewBox="0 0 1440 320"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="absolute inset-0 w-full h-full pointer-events-none"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <path
          d="M-40 260 C180 180, 360 290, 580 210 C800 130, 980 220, 1220 140 C1340 100, 1420 120, 1490 95"
          stroke="#D5E6E0"
          strokeWidth="1"
          strokeOpacity="0.16"
        />
        <path
          d="M-40 220 C200 140, 390 250, 610 170 C830 90, 1010 180, 1250 100 C1360 65, 1430 85, 1490 60"
          stroke="#D5E6E0"
          strokeWidth="1"
          strokeOpacity="0.12"
        />
        <path
          d="M-40 180 C220 100, 420 210, 640 130 C860 50, 1040 140, 1280 60 C1380 25, 1440 45, 1490 20"
          stroke="#D5E6E0"
          strokeWidth="1"
          strokeOpacity="0.09"
        />
        <path
          d="M120 330 C340 240, 540 310, 760 240 C980 170, 1160 250, 1460 175"
          stroke="#D5E6E0"
          strokeWidth="1"
          strokeOpacity="0.14"
        />
      </svg>

      <div className="relative z-10 max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 xl:px-page-margin grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-center">
        <div className="lg:col-span-8 flex flex-col gap-gutter-md">
          <span className="font-label text-label-sm uppercase tracking-wider text-light-primary-container">
            ResiliTwin Workspace
          </span>
          <h2 className="font-display text-headline-lg-mobile md:text-headline-lg text-light-on-primary text-balance">
            Plan for disruption before it happens.
          </h2>
        </div>

        <div className="lg:col-span-4 flex lg:justify-end">
          <button
            type="button"
            onClick={onOpenWorkspace}
            className="group inline-flex items-center justify-center gap-gutter-sm bg-light-surface text-light-primary px-gutter-xl py-4 rounded-sm border border-light-surface hover:bg-light-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-on-primary transition-colors duration-state-change ease-state-change"
          >
            <span className="font-label text-label-lg font-semibold">
              Open planning workspace
            </span>
            <ArrowRight
              className="w-4 h-4 transition-transform duration-state-change ease-state-change group-hover:translate-x-0.5"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>
    </section>
  )
}
