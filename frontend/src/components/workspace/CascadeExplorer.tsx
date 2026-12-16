import {
  Activity,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  GitBranch,
  Pause,
  Play,
  RotateCcw,
  Square,
} from 'lucide-react'
import { useMemo } from 'react'
import type { CascadePlayback, PlaybackSpeed } from '../../hooks/useCascadePlayback'
import {
  normalizeZoneCount,
  resolveAssetStatus,
} from '../../services/apiNormalization'
import type { RoadMetadataCatalog } from '../../services/basemap'
import type { JoinedIndexes } from '../../store/workspaceStore'
import type {
  AssetStatus,
  CascadeEvent,
  SelectedAssetRef,
  SimulationResponse,
} from '../../types/contracts'
import { explainFailure, type CascadeStep } from '../../utils/cascadeAnalysis'
import {
  resolveCascadeAssetLabel,
  resolveCascadeAssetRef,
} from '../../utils/cascadeLookup'

const SPEEDS: readonly PlaybackSpeed[] = [0.5, 1, 2, 4]

export type CascadePlaybackMode = 'full' | 'focused'

interface CascadeExplorerProps {
  expanded: boolean
  onToggleExpanded: () => void
  simulation: SimulationResponse | null
  playback: CascadePlayback
  steps: readonly CascadeStep[]
  mode: CascadePlaybackMode
  canFocusChain: boolean
  focusedAssetId: string | null
  onModeChange: (mode: CascadePlaybackMode) => void
  indexes: JoinedIndexes
  roadMetadata?: RoadMetadataCatalog | null
  selectedAsset: SelectedAssetRef | null
  onSelectAsset: (asset: SelectedAssetRef | null) => void
}

function resolveEventStatus(
  ev: CascadeEvent,
  simulation: SimulationResponse | null,
): AssetStatus {
  const fromMap = resolveAssetStatus(simulation, ev.asset_id)
  if (fromMap !== 'baseline_unavailable') return fromMap
  const nonHazardCause = ev.cause_ids.some(
    (c) => c !== 'storm' && c !== 'flood',
  )
  return nonHazardCause ? 'cascading_failure' : 'direct_failure'
}

export function CascadeExplorer({
  expanded,
  onToggleExpanded,
  simulation,
  playback,
  steps,
  mode,
  canFocusChain,
  focusedAssetId,
  onModeChange,
  indexes,
  roadMetadata,
  selectedAsset,
  onSelectAsset,
}: CascadeExplorerProps) {
  const totalEvents = useMemo(
    () => steps.reduce((sum, s) => sum + s.events.length, 0),
    [steps],
  )

  const revealedEventsCount = useMemo(() => {
    if (playback.stepIndex < 0) return 0
    let count = 0
    for (let i = 0; i <= playback.stepIndex && i < steps.length; i++) {
      count += steps[i].events.length
    }
    return count
  }, [playback.stepIndex, steps])

  const allEvents = useMemo(
    () =>
      steps.flatMap((step, stepIdx) =>
        step.events.map((event) => ({ event, stepIdx })),
      ),
    [steps],
  )

  const summary = simulation?.summary
  const directTotal = normalizeZoneCount(summary?.direct_failures) ?? 0
  const cascadeTotal = normalizeZoneCount(summary?.cascading_failures) ?? 0
  const hasEvents = steps.length > 0

  const progressPct =
    playback.totalSteps > 0 && playback.stepIndex >= 0
      ? Math.round(((playback.stepIndex + 1) / playback.totalSteps) * 100)
      : 0

  const currentStepExplanation =
    playback.currentStep && playback.currentStep.events.length > 0
      ? explainFailure(playback.currentStep.events[0])
      : null

  return (
    <section
      aria-label="Cascading failure explorer"
      className="shrink-0 w-full border-t border-light-outline-variant bg-light-surface-bright"
    >
      {/* Compact Header Strip */}
      <div className="px-3 sm:px-4 py-1.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <button
            type="button"
            aria-expanded={expanded}
            onClick={onToggleExpanded}
            className="inline-flex items-center gap-1.5 font-headline text-[13px] font-semibold text-light-on-surface hover:text-light-primary transition-colors duration-state-change"
          >
            <Activity
              className="w-3.5 h-3.5 text-light-primary shrink-0"
              aria-hidden="true"
            />
            <span>Cascade Explorer</span>
            {expanded ? (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>

          {!hasEvents ? (
            <span className="font-body text-[12px] text-light-on-surface-variant">
              0 failure events (normal baseline)
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5 font-label text-[11px] tabular-nums">
              <span className="px-1.5 py-0.5 rounded-sm border border-light-outline-variant bg-light-surface text-light-on-surface">
                {playback.stepIndex >= 0
                  ? `Eval step ${playback.stepIndex + 1} / ${playback.totalSteps}`
                  : `${playback.totalSteps} eval steps`}
              </span>
              <span className="px-1.5 py-0.5 rounded-sm border border-[#C13F3F]/30 bg-[#FDF2F2] text-[#9B2C2C]">
                Direct: {directTotal}
              </span>
              <span className="px-1.5 py-0.5 rounded-sm border border-[#D97706]/35 bg-[#FEF7EC] text-[#92400E]">
                Cascade: {cascadeTotal}
              </span>
              {mode === 'focused' && focusedAssetId && (
                <span className="px-1.5 py-0.5 rounded-sm border border-[#103D35]/30 bg-[#E3F5EF] text-[#103D35]">
                  Chain:{' '}
                  {resolveCascadeAssetLabel(
                    focusedAssetId,
                    indexes,
                    roadMetadata,
                  )}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Inline Mini Playback Controls when collapsed or expanded */}
        {hasEvents && (
          <div className="flex flex-wrap items-center gap-1.5">
            {playback.status === 'playing' ? (
              <button
                type="button"
                aria-label="Pause cascade playback"
                onClick={playback.pause}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-sm bg-forest text-white font-label text-[11px] hover:bg-evergreen"
              >
                <Pause className="w-3 h-3" aria-hidden="true" />
                <span>Pause</span>
              </button>
            ) : (
              <button
                type="button"
                aria-label="Play cascade playback"
                disabled={playback.reducedMotion && !expanded}
                title={
                  playback.reducedMotion
                    ? 'Reduced motion enabled — use step controls'
                    : 'Play cascade evaluation sequence'
                }
                onClick={() => {
                  if (playback.status === 'completed') {
                    playback.replay()
                  } else {
                    playback.play()
                  }
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-sm bg-forest text-white font-label text-[11px] hover:bg-evergreen disabled:opacity-45"
              >
                <Play className="w-3 h-3" aria-hidden="true" />
                <span>
                  {playback.status === 'completed' ? 'Replay' : 'Play'}
                </span>
              </button>
            )}

            <button
              type="button"
              aria-label="Previous evaluation step"
              disabled={playback.stepIndex < 0}
              onClick={playback.previousStep}
              className="p-1 rounded-sm border border-light-outline-variant bg-light-surface text-light-on-surface hover:border-light-primary disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Next evaluation step"
              disabled={playback.stepIndex >= playback.totalSteps - 1}
              onClick={playback.nextStep}
              className="p-1 rounded-sm border border-light-outline-variant bg-light-surface text-light-on-surface hover:border-light-primary disabled:opacity-40"
            >
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            {playback.stepIndex >= 0 && (
              <button
                type="button"
                aria-label="Reset cascade playback"
                onClick={playback.reset}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-light-outline-variant bg-light-surface text-light-on-surface-variant hover:text-[#9B2C2C] font-label text-[11px]"
              >
                <Square className="w-2.5 h-2.5" aria-hidden="true" />
                <span>Reset</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Expanded Cascade Explorer Body */}
      {expanded && (
        <div className="border-t border-light-outline-variant bg-light-surface px-3 sm:px-4 py-2.5 grid grid-cols-1 lg:grid-cols-12 gap-3 max-h-[225px] overflow-hidden">
          {!hasEvents ? (
            <div className="lg:col-span-12 py-3 text-center font-body text-body-sm text-light-on-surface-variant">
              {mode === 'focused'
                ? 'Select a failed grid supply, drainage pump, or road segment on the map to play back its dependency chain, or switch to Full sequence.'
                : 'No cascading failure events occurred in this simulation run. Run Flood, Storm, or Compound hazards to inspect propagation.'}
            </div>
          ) : (
            <>
              {/* Left Column: Playback Controls, Progress, Speed, Sequence Mode */}
              <div className="lg:col-span-5 flex flex-col justify-between gap-2 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div
                    role="group"
                    aria-label="Cascade playback sequence mode"
                    className="inline-flex items-center border border-light-outline-variant rounded-sm bg-light-surface-bright p-0.5"
                  >
                    <button
                      type="button"
                      aria-pressed={mode === 'full'}
                      onClick={() => onModeChange('full')}
                      className={`px-2 py-0.5 rounded-sm font-label text-[11px] transition-colors ${
                        mode === 'full'
                          ? 'bg-light-primary text-light-on-primary'
                          : 'text-light-on-surface-variant hover:text-light-on-surface'
                      }`}
                    >
                      Full sequence
                    </button>
                    <button
                      type="button"
                      disabled={!canFocusChain}
                      aria-pressed={mode === 'focused'}
                      onClick={() => onModeChange('focused')}
                      title={
                        canFocusChain
                          ? 'Inspect upstream & downstream cascade for selected asset'
                          : 'Select a failed asset on the map to focus its chain'
                      }
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-sm font-label text-[11px] transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                        mode === 'focused'
                          ? 'bg-light-primary text-light-on-primary'
                          : 'text-light-on-surface-variant hover:text-light-on-surface'
                      }`}
                    >
                      <GitBranch className="w-3 h-3" aria-hidden="true" />
                      <span>Focused chain</span>
                    </button>
                  </div>

                  <div
                    role="group"
                    aria-label="Playback speed"
                    className="inline-flex items-center border border-light-outline-variant rounded-sm bg-light-surface-bright p-0.5"
                  >
                    {SPEEDS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        aria-pressed={playback.speed === s}
                        onClick={() => playback.setSpeed(s)}
                        className={`px-1.5 py-0.5 rounded-sm font-label text-[11px] tabular-nums ${
                          playback.speed === s
                            ? 'bg-light-secondary-container text-light-primary font-semibold'
                            : 'text-light-on-surface-variant hover:text-light-on-surface'
                        }`}
                      >
                        {s}x
                      </button>
                    ))}
                  </div>
                </div>

                {/* Progress Indicator & Evaluation Step Readout */}
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between font-label text-[11px] text-light-on-surface-variant tabular-nums">
                    <span>
                      Evaluation step{' '}
                      <strong className="text-light-on-surface">
                        {playback.currentStep ? playback.currentStep.step : '—'}
                      </strong>{' '}
                      ({revealedEventsCount} / {totalEvents} events revealed)
                    </span>
                    <span>{progressPct}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-sm bg-light-surface-container overflow-hidden">
                    <div
                      className="h-full bg-[#D97706] transition-[width] duration-150"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between font-body text-[11px] text-light-outline">
                    <span>
                      Step order reflects computational evaluation sequence, not physical elapsed time.
                    </span>
                    <button
                      type="button"
                      onClick={playback.replay}
                      className="inline-flex items-center gap-1 text-light-primary hover:underline shrink-0 ml-2"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      <span>Replay</span>
                    </button>
                  </div>
                </div>

                {/* Active Event Explanation */}
                <div className="px-2.5 py-1.5 rounded-sm border border-light-outline-variant bg-light-surface-bright font-body text-[12px] text-light-on-surface leading-4 min-h-[42px] flex items-center">
                  {playback.reducedMotion && playback.stepIndex < 0 ? (
                    <span className="text-light-on-surface-variant">
                      Reduced-motion mode active: step through evaluation events with Prev / Next.
                    </span>
                  ) : currentStepExplanation ? (
                    <span>{currentStepExplanation}</span>
                  ) : (
                    <span className="text-light-on-surface-variant">
                      Press <strong>Play</strong> or <strong>Next</strong> to trace direct failures and cascading infrastructure impacts. Final scenario metrics remain displayed below.
                    </span>
                  )}
                </div>
              </div>

              {/* Right Column: Clickable Event Sequence List */}
              <div className="lg:col-span-7 flex flex-col min-h-0 border border-light-outline-variant rounded-sm bg-light-surface-bright">
                <div className="px-2.5 py-1 border-b border-light-outline-variant flex items-center justify-between font-label text-[11px] text-light-on-surface-variant shrink-0">
                  <span>
                    Failure Events ({allEvents.length}
                    {mode === 'focused' ? ' in focused chain' : ' total'})
                  </span>
                  <span>Click an event to focus map &amp; inspect chain</span>
                </div>

                <ul className="flex-1 overflow-y-auto divide-y divide-light-outline-variant max-h-[160px]">
                  {allEvents.map(({ event, stepIdx }) => {
                    const isCurrent = stepIdx === playback.stepIndex
                    const isRevealed =
                      playback.stepIndex >= 0 && stepIdx <= playback.stepIndex
                    const isSelected = selectedAsset?.id === event.asset_id
                    const status = resolveEventStatus(event, simulation)
                    const label = resolveCascadeAssetLabel(
                      event.asset_id,
                      indexes,
                      roadMetadata,
                    )
                    const targetRef = resolveCascadeAssetRef(
                      event.asset_id,
                      indexes,
                    )

                    return (
                      <li key={`${event.step}-${event.asset_id}`}>
                        <button
                          type="button"
                          onClick={() => {
                            if (targetRef) onSelectAsset(targetRef)
                          }}
                          className={`w-full px-2.5 py-1.5 text-left flex items-start justify-between gap-2 transition-colors ${
                            isCurrent
                              ? 'bg-[#FEF7EC]'
                              : isSelected
                                ? 'bg-[#E3F5EF]'
                                : isRevealed
                                  ? 'bg-light-surface-bright hover:bg-light-surface'
                                  : 'bg-light-surface-bright/60 opacity-80 hover:opacity-100 hover:bg-light-surface'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-label text-[11px] font-semibold text-light-on-surface-variant tabular-nums">
                                #{event.step}
                              </span>
                              <span className="font-label text-[12px] font-semibold text-light-on-surface truncate">
                                {label}
                              </span>
                              <span
                                className={`px-1 py-0.5 rounded-sm border font-label text-[10px] leading-none ${
                                  status === 'cascading_failure'
                                    ? 'border-[#D97706]/40 bg-[#FEF7EC] text-[#92400E]'
                                    : 'border-[#C13F3F]/40 bg-[#FDF2F2] text-[#9B2C2C]'
                                }`}
                              >
                                {status === 'cascading_failure'
                                  ? 'Cascade'
                                  : 'Direct'}
                              </span>
                            </div>
                            <p className="font-body text-[11px] text-light-on-surface-variant truncate">
                              {event.reason} ({event.cause_ids.join(', ')})
                            </p>
                          </div>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  )
}
