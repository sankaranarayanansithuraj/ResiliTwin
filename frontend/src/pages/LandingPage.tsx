import { MotionConfig } from 'motion/react'
import { CascadeFlow } from '../components/landing/CascadeFlow'
import { ClosingCTA } from '../components/landing/ClosingCTA'
import { Footer } from '../components/landing/Footer'
import { Hero } from '../components/landing/Hero'
import { Methodology } from '../components/landing/Methodology'
import { Navbar } from '../components/landing/Navbar'
import { Workflow } from '../components/landing/Workflow'

interface LandingPageProps {
  onOpenWorkspace: () => void
}

export function LandingPage({ onOpenWorkspace }: LandingPageProps) {
  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface">
        <Navbar onOpenWorkspace={onOpenWorkspace} />
        <main className="flex-1">
          <Hero onOpenWorkspace={onOpenWorkspace} />
          <CascadeFlow />
          <Workflow />
          <Methodology />
          <ClosingCTA onOpenWorkspace={onOpenWorkspace} />
        </main>
        <Footer />
      </div>
    </MotionConfig>
  )
}
