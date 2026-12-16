import { ArrowRight } from 'lucide-react'
import { motion } from 'motion/react'
import { HeroMap } from './HeroMap'

interface HeroProps {
  onOpenWorkspace: () => void
}

export function Hero({ onOpenWorkspace }: HeroProps) {
  return (
    <section className="w-full pt-10 md:pt-14 xl:pt-section-lg pb-12 md:pb-16 xl:pb-section-lg">
      {/* Hero Editorial Header */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.2, 0, 0, 1] }}
        className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 xl:px-page-margin pb-8 md:pb-12 xl:pb-section-md"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-end">
          <div className="lg:col-span-8 flex flex-col gap-gutter-md">
            <span className="font-label text-label-sm uppercase tracking-wider text-light-primary">
              Urban Climate Resilience Digital Twin
            </span>
            <h1 className="font-display text-display-lg-mobile md:text-display-lg font-semibold text-light-on-surface">
              Where should a city invest
              <br className="hidden sm:inline" /> before the next flood?
            </h1>
          </div>

          <div className="lg:col-span-4 flex flex-col items-start gap-gutter-lg pb-gutter-xs">
            <p className="font-body text-body-lg text-light-on-surface-variant text-pretty">
              Simulate infrastructure failures and discover which investments keep essential services accessible during extreme weather.
            </p>

            <button
              type="button"
              onClick={onOpenWorkspace}
              className="group inline-flex items-center justify-center gap-gutter-md bg-light-primary text-light-on-primary px-gutter-xl py-4 rounded-sm border border-light-primary hover:bg-light-on-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary transition-colors duration-state-change ease-state-change"
            >
              <span className="font-label text-label-lg font-semibold">
                Explore the digital twin
              </span>
              <ArrowRight
                className="w-[18px] h-[18px] transition-transform duration-state-change ease-state-change group-hover:translate-x-0.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      </motion.div>

      <HeroMap />
    </section>
  )
}
