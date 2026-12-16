import { useState } from 'react'
import { LandingPage } from './pages/LandingPage'
import { Workspace } from './pages/Workspace'

type ActiveView = 'landing' | 'workspace'

function App() {
  const [activeView, setActiveView] = useState<ActiveView>('landing')

  const handleOpenWorkspace = () => {
    setActiveView('workspace')
    window.scrollTo({ top: 0, behavior: 'auto' })
  }

  const handleBackToLanding = () => {
    setActiveView('landing')
    window.scrollTo({ top: 0, behavior: 'auto' })
  }

  if (activeView === 'workspace') {
    return <Workspace onBackToLanding={handleBackToLanding} />
  }

  return <LandingPage onOpenWorkspace={handleOpenWorkspace} />
}

export default App
