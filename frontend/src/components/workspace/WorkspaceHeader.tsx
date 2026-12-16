import {
  AlertTriangle,
  ArrowLeft,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react'
import type { DataMode, DatasetVersionStatus } from '../../types/contracts'

interface WorkspaceHeaderProps {
  onBackToLanding: () => void
  dataMode: DataMode
  onModeChange: (mode: DataMode) => void
  loading: boolean
  isSyntheticDemo: boolean
  versionStatus: DatasetVersionStatus | null
  warningsCount: number
  warningsOpen: boolean
  onToggleWarnings: () => void
  inspectorOpen: boolean
  onToggleInspector: () => void
}

export function WorkspaceHeader({
  onBackToLanding,
  dataMode,
  onModeChange,
  loading,
  isSyntheticDemo,
  versionStatus,
  warningsCount,
  warningsOpen,
  onToggleWarnings,
  inspectorOpen,
  onToggleInspector,
}: WorkspaceHeaderProps) {
  return (
    <header className="h-14 shrink-0 w-full border-b border-light-outline-variant bg-light-surface-bright px-3 sm:px-5 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onBackToLanding}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border border-light-outline-variant text-light-on-surface-variant hover:text-light-primary hover:border-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change ease-state-change shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="font-label text-label-sm">Overview</span>
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <svg
            width="22"
            height="22"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="text-light-primary shrink-0 hidden sm:block"
          >
            <path
              d="M3 19C6.5 14 10 12 14 12C18 12 21.5 14 25 19"
              stroke="currentColor"
              strokeWidth="1.25"
              strokeOpacity="0.45"
            />
            <path
              d="M7 9.5L14 6L21 9.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="14" cy="6" r="2" fill="currentColor" />
          </svg>
          <span className="font-headline text-title-md text-light-on-surface truncate">
            ResiliTwin Workspace
          </span>
        </div>

        {isSyntheticDemo && (
          <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded-sm border border-[#B7791F]/40 bg-[#FEF7EC] text-[#8A5A12] font-label text-label-sm shrink-0">
            Synthetic Demo
          </span>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {versionStatus && (
          <span
            title={versionStatus.note ?? undefined}
            className="hidden xl:inline-flex items-center px-2 py-1 rounded-sm border border-light-outline-variant bg-light-surface font-label text-label-sm text-light-on-surface-variant tabular-nums"
          >
            {versionStatus.mapVersion === versionStatus.networkVersion
              ? versionStatus.mapVersion
              : `${versionStatus.mapVersion} / ${versionStatus.networkVersion}`}
          </span>
        )}

        <div
          role="group"
          aria-label="Data source mode"
          className="inline-flex items-center border border-light-outline-variant rounded-sm bg-light-surface p-0.5"
        >
          <button
            type="button"
            disabled={loading}
            aria-pressed={dataMode === 'fixture'}
            onClick={() => onModeChange('fixture')}
            className={`px-2.5 py-1 rounded-sm font-label text-label-sm transition-colors duration-state-change ease-state-change ${
              dataMode === 'fixture'
                ? 'bg-light-primary text-light-on-primary'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Fixtures
          </button>
          <button
            type="button"
            disabled={loading}
            aria-pressed={dataMode === 'live'}
            onClick={() => onModeChange('live')}
            className={`px-2.5 py-1 rounded-sm font-label text-label-sm transition-colors duration-state-change ease-state-change ${
              dataMode === 'live'
                ? 'bg-light-primary text-light-on-primary'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Live API
          </button>
        </div>

        {warningsCount > 0 && (
          <button
            type="button"
            aria-expanded={warningsOpen}
            onClick={onToggleWarnings}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border font-label text-label-sm transition-colors duration-state-change ease-state-change ${
              warningsOpen
                ? 'border-light-primary bg-light-secondary-container text-light-primary'
                : 'border-light-outline-variant text-light-on-surface-variant hover:border-light-primary'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Warnings</span>
            <span className="tabular-nums">({warningsCount})</span>
          </button>
        )}

        <button
          type="button"
          aria-label={inspectorOpen ? 'Collapse asset inspector' : 'Expand asset inspector'}
          aria-expanded={inspectorOpen}
          onClick={onToggleInspector}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border border-light-outline-variant text-light-on-surface-variant hover:text-light-primary hover:border-light-primary transition-colors duration-state-change ease-state-change"
        >
          {inspectorOpen ? (
            <PanelRightClose className="w-4 h-4" aria-hidden="true" />
          ) : (
            <PanelRightOpen className="w-4 h-4" aria-hidden="true" />
          )}
          <span className="hidden sm:inline font-label text-label-sm">
            Inspector
          </span>
        </button>
      </div>
    </header>
  )
}
