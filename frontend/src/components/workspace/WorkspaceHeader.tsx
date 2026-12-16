import {
  AlertTriangle,
  ArrowLeft,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react'
import type { DataMode, DatasetProvenanceMode } from '../../types/contracts'

interface WorkspaceHeaderProps {
  onBackToLanding: () => void
  dataMode: DataMode
  onModeChange: (mode: DataMode) => void
  loading: boolean
  provenanceMode: DatasetProvenanceMode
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
  provenanceMode,
  warningsCount,
  warningsOpen,
  onToggleWarnings,
  inspectorOpen,
  onToggleInspector,
}: WorkspaceHeaderProps) {
  const provenanceLabel =
    dataMode === 'fixture'
      ? 'Offline Fixtures · Static'
      : dataMode === 'synthetic'
        ? 'Synthetic API · Interactive'
        : provenanceMode === 'synthetic_demo'
          ? 'Synthetic Demo'
          : 'Mapped geography · Simulated hazards'

  const provenanceBadgeClass =
    dataMode === 'fixture'
      ? 'border-[#B7791F]/40 bg-[#FEF7EC] text-[#8A5A12]'
      : dataMode === 'synthetic'
        ? 'border-[#3B6E8C]/40 bg-[#EDF4F7] text-[#285068]'
        : provenanceMode === 'synthetic_demo'
          ? 'border-[#B7791F]/40 bg-[#FEF7EC] text-[#8A5A12]'
          : 'border-[#176B56]/35 bg-[#E3F5EF] text-[#103D35]'

  return (
    <header className="min-h-14 sm:h-14 shrink-0 w-full border-b border-light-outline-variant bg-light-surface-bright px-3 py-2 sm:py-0 sm:px-5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-3">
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

        <span
          className={`hidden sm:inline-flex items-center px-2 py-0.5 rounded-sm border font-label text-label-sm shrink-0 ${provenanceBadgeClass}`}
        >
          {provenanceLabel}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0 max-w-full sm:shrink-0">
        <div
          role="group"
          aria-label="Data source mode"
          className="inline-flex flex-wrap items-center border border-light-outline-variant rounded-sm bg-light-surface p-0.5 max-w-full"
        >
          <button
            type="button"
            disabled={loading}
            aria-pressed={dataMode === 'fixture'}
            onClick={() => onModeChange('fixture')}
            className={`px-2 sm:px-2.5 py-1 rounded-sm font-label text-label-sm transition-colors duration-state-change ease-state-change disabled:opacity-60 ${
              dataMode === 'fixture'
                ? 'bg-light-primary text-light-on-primary'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Offline Fixtures
          </button>
          <button
            type="button"
            disabled={loading}
            aria-pressed={dataMode === 'synthetic'}
            onClick={() => onModeChange('synthetic')}
            className={`px-2 sm:px-2.5 py-1 rounded-sm font-label text-label-sm transition-colors duration-state-change ease-state-change disabled:opacity-60 ${
              dataMode === 'synthetic'
                ? 'bg-light-primary text-light-on-primary'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Synthetic API
          </button>
          <button
            type="button"
            disabled={loading}
            aria-pressed={dataMode === 'live'}
            onClick={() => onModeChange('live')}
            className={`px-2 sm:px-2.5 py-1 rounded-sm font-label text-label-sm transition-colors duration-state-change ease-state-change disabled:opacity-60 ${
              dataMode === 'live'
                ? 'bg-light-primary text-light-on-primary'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Bellandur Live
          </button>
        </div>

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
          <span className="hidden sm:inline">Disclosures</span>
          {warningsCount > 0 && (
            <span className="tabular-nums">({warningsCount})</span>
          )}
        </button>

        <button
          type="button"
          aria-label={inspectorOpen ? 'Collapse asset inspector' : 'Expand asset inspector'}
          aria-expanded={inspectorOpen}
          onClick={onToggleInspector}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border font-label text-label-sm transition-colors duration-state-change ease-state-change ${
            inspectorOpen
              ? 'border-light-primary bg-light-secondary-container text-light-primary'
              : 'border-light-outline-variant text-light-on-surface-variant hover:text-light-primary hover:border-light-primary'
          }`}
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
