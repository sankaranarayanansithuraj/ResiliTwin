import { AlertTriangle, BarChart3, X } from 'lucide-react'
import { MotionConfig } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AssetInspector } from '../components/workspace/AssetInspector'
import {
  CascadeExplorer,
  type CascadePlaybackMode,
} from '../components/workspace/CascadeExplorer'
import { MetricsBar } from '../components/workspace/MetricsBar'
import { PortfolioComparison } from '../components/workspace/PortfolioComparison'
import { ScenarioControls } from '../components/workspace/ScenarioControls'
import { TwinMap } from '../components/workspace/TwinMap'
import { WorkspaceHeader } from '../components/workspace/WorkspaceHeader'
import { useCascadePlayback } from '../hooks/useCascadePlayback'
import { fetchJson, optimizeBellandurPortfolio } from '../services/api'
import { normalizeZoneCount } from '../services/apiNormalization'
import { loadBellandurBasemap, type LoadedBasemap } from '../services/basemap'
import { useWorkspaceStore } from '../store/workspaceStore'
import type { OptimizationResponse, SimulationResponse } from '../types/contracts'
import { buildCascadeAnalysis } from '../utils/cascadeAnalysis'
import { filterCascadeStepsForChain } from '../utils/cascadeLookup'

interface WorkspaceProps {
  onBackToLanding: () => void
}

export function Workspace({ onBackToLanding }: WorkspaceProps) {
  const {
    dataMode,
    loading,
    error,
    mapData,
    networkData,
    baselineData,
    versionStatus,
    indexes,
    provenanceMode,
    hazardFocus,
    floodSeverity,
    stormSeverity,
    accessThresholdMin,
    budgetInr,
    layerVisibility,
    selectedAsset,
    inspectorOpen,
    mapExtentRequest,
    routeFitNonce,
    showHistoricalRoute,
    loadDataset,
    setDataMode,
    setHazardFocus,
    setFloodSeverity,
    setStormSeverity,
    setAccessThresholdMin,
    setBudgetInr,
    toggleLayer,
    setShowHistoricalRoute,
    selectAsset,
    setInspectorOpen,
    requestMapReset,
    requestRouteFit,
  } = useWorkspaceStore()

  const scenario = {
    flood_severity: hazardFocus === 'storm' ? 0 : floodSeverity,
    storm_severity: hazardFocus === 'flood' ? 0 : stormSeverity,
    access_threshold_min: accessThresholdMin,
  }
  const investment = { ...scenario, budget_inr: budgetInr }
  const scenarioKey = JSON.stringify([dataMode, networkData?.dataset_version, scenario])
  const fullKey = JSON.stringify([dataMode, networkData?.dataset_version, investment])

  const [run, setRun] = useState<{
    scenarioKey: string
    fullKey: string
    result?: SimulationResponse
    plan?: OptimizationResponse
    message?: string
    pending?: boolean
  }>()

  const chart = useRef<HTMLDialogElement>(null)
  const portfolioDialogRef = useRef<HTMLDialogElement>(null)
  const comparePortfoliosBtnRef = useRef<HTMLButtonElement>(null)
  type Point = {
    budget_inr: number
    accessibility_percent: number
    total_cost_inr: number
  }
  const [points, setPoints] = useState<Point[]>([])
  const generation = useRef(0)

  // Keep simulation valid when only budget changes, and optimize valid when fullKey matches
  const matchedScenario = run?.scenarioKey === scenarioKey ? run : undefined
  const displayPlan = run?.fullKey === fullKey ? run?.plan : undefined
  const visible = matchedScenario?.result ?? baselineData
  const budgetChangedSincePlan = Boolean(
    matchedScenario?.plan && run?.fullKey !== fullKey,
  )

  const isDefaultBaseline =
    scenario.flood_severity === 0 &&
    scenario.storm_severity === 0 &&
    scenario.access_threshold_min === 15
  const hasUnappliedScenario =
    dataMode === 'live' && !matchedScenario?.result && !isDefaultBaseline
  const busy = loading || run?.pending || !networkData

  // Collapse Disclosures by default so the GIS map keeps maximum viewport area
  const [warningsOpen, setWarningsOpen] = useState(false)
  const [basemap, setBasemap] = useState<LoadedBasemap | null>(null)
  const [basemapLoaded, setBasemapLoaded] = useState(false)
  const [cascadeExpanded, setCascadeExpanded] = useState(false)
  const [cascadeMode, setCascadeMode] = useState<CascadePlaybackMode>('full')

  const cascadeAnalysis = useMemo(
    () => buildCascadeAnalysis(visible?.cascade_events ?? []),
    [visible],
  )

  const selectedCascadeNode = selectedAsset
    ? cascadeAnalysis.nodes.get(selectedAsset.id)
    : undefined
  const canFocusChain = Boolean(
    selectedCascadeNode &&
      (selectedCascadeNode.events.length > 0 ||
        selectedCascadeNode.dependentIds.size > 0),
  )
  const effectiveCascadeMode: CascadePlaybackMode =
    cascadeMode === 'focused' && canFocusChain ? 'focused' : 'full'
  const focusedAssetId =
    effectiveCascadeMode === 'focused' ? (selectedAsset?.id ?? null) : null

  const cascadeSteps = useMemo(() => {
    if (effectiveCascadeMode === 'focused' && focusedAssetId) {
      return filterCascadeStepsForChain(cascadeAnalysis, focusedAssetId)
    }
    return cascadeAnalysis.steps
  }, [cascadeAnalysis, effectiveCascadeMode, focusedAssetId])

  const beforeSimulation =
    displayPlan && visible === displayPlan.exact.simulation
      ? displayPlan.no_action.simulation
      : undefined
  const viewVariant =
    displayPlan && visible === displayPlan.exact.simulation
      ? 'after'
      : displayPlan && visible === displayPlan.no_action.simulation
        ? 'before'
        : matchedScenario?.result
          ? 'sim'
          : 'baseline'
  const cascadeResetKey = JSON.stringify([
    scenarioKey,
    fullKey,
    viewVariant,
    effectiveCascadeMode,
    focusedAssetId,
  ])
  const cascadePlayback = useCascadePlayback(cascadeSteps, cascadeResetKey)

  useEffect(() => {
    void loadDataset()
  }, [loadDataset])

  useEffect(() => {
    let active = true
    void loadBellandurBasemap().then((loaded) => {
      if (active) {
        setBasemap(loaded)
        setBasemapLoaded(true)
      }
    })
    return () => {
      active = false
    }
  }, [])

  async function execute(
    action: 'budgets' | 'simulate' | 'optimize' | 'report.pdf',
  ) {
    const id = ++generation.current
    const path = `/api/bellandur/${action}`
    setRun((prev) => ({
      ...(prev?.scenarioKey === scenarioKey ? prev : {}),
      scenarioKey,
      fullKey,
      pending: true,
      message: undefined,
    }))
    try {
      if (action === 'budgets') {
        const comparison = await fetchJson<{ points: Point[] }>(path, {
          ...scenario,
          budgets_inr: [0, 1000000, 2500000, 3500000, budgetInr],
        })
        if (
          id !== generation.current ||
          !chart.current ||
          chart.current.dataset.scenario !== fullKey
        ) {
          return
        }
        setPoints(comparison.points)
        setRun((prev) => ({
          ...(prev?.scenarioKey === scenarioKey ? prev : {}),
          scenarioKey,
          fullKey,
          pending: false,
        }))
        chart.current.showModal()
        return
      }
      if (action === 'report.pdf') {
        const response = await fetch(path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(investment),
        })
        if (!response.ok) throw new Error('Report download failed')
        const blob = await response.blob()
        if (id !== generation.current) return
        const link = document.createElement('a')
        link.href = URL.createObjectURL(blob)
        link.download = 'Bellandur-report.pdf'
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 10000)
        setRun((prev) => ({
          ...(prev?.scenarioKey === scenarioKey ? prev : {}),
          scenarioKey,
          fullKey,
          pending: false,
        }))
        return
      }
      const response =
        action === 'simulate'
          ? await fetchJson<SimulationResponse>(path, {
              ...scenario,
              selected_ids: [],
            })
          : await optimizeBellandurPortfolio(investment)
      if (id !== generation.current) return
      if (response.dataset_version !== networkData?.dataset_version) {
        throw new Error('Dataset changed. Reload the page.')
      }
      if ('exact' in response) {
        setRun({
          scenarioKey,
          fullKey,
          plan: response,
          result: response.exact.simulation,
        })
      } else {
        setRun({ scenarioKey, fullKey, result: response })
      }
    } catch (err) {
      if (id === generation.current) {
        setRun({
          scenarioKey,
          fullKey,
          message: err instanceof Error ? err.message : String(err),
        })
      }
    }
  }

  const combinedWarnings = useMemo(() => {
    const raw = [
      ...(mapData?.warnings ?? []),
      ...(networkData?.warnings ?? []),
      ...(baselineData?.warnings ?? []),
    ]
    return Array.from(new Set(raw.filter(Boolean)))
  }, [baselineData?.warnings, mapData?.warnings, networkData?.warnings])

  const uncertainty =
    visible?.uncertainty ??
    baselineData?.uncertainty ??
    networkData?.uncertainty ??
    mapData?.uncertainty
  const connectivity = networkData?.connectivity

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh lg:h-dvh flex flex-col bg-light-surface text-light-on-surface lg:overflow-hidden">
        <WorkspaceHeader
          onBackToLanding={onBackToLanding}
          dataMode={dataMode}
          onModeChange={(mode) => {
            generation.current++
            setRun(undefined)
            void setDataMode(mode)
          }}
          loading={loading}
          provenanceMode={provenanceMode}
          warningsCount={combinedWarnings.length}
          warningsOpen={warningsOpen}
          onToggleWarnings={() => setWarningsOpen((prev) => !prev)}
          inspectorOpen={inspectorOpen}
          onToggleInspector={() => setInspectorOpen(!inspectorOpen)}
        />

        {warningsOpen && (
          <div
            role="region"
            aria-label="Dataset disclosures, provenance, and version hashes"
            className="shrink-0 w-full border-b border-light-outline-variant bg-[#FEF7EC] px-4 sm:px-5 py-2.5 flex items-start justify-between gap-4"
          >
            <div className="flex items-start gap-2.5 text-[#5D3B09] min-w-0">
              <AlertTriangle
                className="w-4 h-4 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="flex flex-col gap-1 font-body text-body-sm">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-label text-label-sm">
                  <span className="uppercase tracking-wider">
                    {provenanceMode === 'synthetic_demo'
                      ? 'Synthetic demo'
                      : 'Mapped geography · Simulated hazards'}
                  </span>
                  {mapData?.facility_source && (
                    <span>· Facilities: {mapData.facility_source}</span>
                  )}
                </div>

                {combinedWarnings.map((warning) => (
                  <p key={warning}>{warning}</p>
                ))}

                {uncertainty && (
                  <p className="text-[#6B440A]">
                    <strong>Uncertainty ({uncertainty.mode}):</strong> Assumed [
                    {uncertainty.assumed.join(', ')}] · Synthetic [
                    {uncertainty.synthetic.join(', ')}] · Unknown [
                    {uncertainty.unknown.join(', ')}]
                  </p>
                )}

                {connectivity && (
                  <p className="text-[#6B440A] tabular-nums">
                    <strong>Graph connectivity:</strong>{' '}
                    {connectivity.node_count} nodes ·{' '}
                    {connectivity.weak_components} weak components ·{' '}
                    {connectivity.unreachable_origins.length} unreachable origins
                  </p>
                )}

                {versionStatus && (
                  <p className="text-[#6B440A] tabular-nums">
                    <strong>Dataset hashes:</strong> Map{' '}
                    <code>{versionStatus.mapVersion}</code> · Network{' '}
                    <code>{versionStatus.networkVersion}</code>
                    {versionStatus.baselineVersion && (
                      <>
                        {' '}
                        · Baseline <code>{versionStatus.baselineVersion}</code>
                      </>
                    )}
                    {basemap?.metadata?.extracted_utc && (
                      <>
                        {' '}
                        · OSM Basemap{' '}
                        <code>{basemap.metadata.extracted_utc.slice(0, 10)}</code>
                      </>
                    )}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              aria-label="Dismiss dataset disclosures"
              onClick={() => setWarningsOpen(false)}
              className="p-1 rounded-sm text-[#6B440A] hover:bg-[#B7791F]/10 shrink-0"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        <div className="flex-1 min-h-0 flex flex-col lg:flex-row lg:overflow-hidden">
          <ScenarioControls
            hazardFocus={hazardFocus}
            onHazardFocusChange={setHazardFocus}
            floodSeverity={floodSeverity}
            onFloodSeverityChange={setFloodSeverity}
            stormSeverity={stormSeverity}
            onStormSeverityChange={setStormSeverity}
            accessThresholdMin={accessThresholdMin}
            onAccessThresholdChange={setAccessThresholdMin}
            budgetInr={budgetInr}
            onBudgetInrChange={setBudgetInr}
            interventions={networkData?.interventions ?? []}
          >
            <div
              className="p-3.5 border-t border-light-outline-variant bg-light-surface-bright flex flex-col gap-2 shrink-0"
              aria-live="polite"
            >
              {dataMode === 'fixture' ? (
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Sample fixture baseline. Switch to <strong>Live API</strong> in the
                  header to run simulations and portfolio optimization.
                </p>
              ) : (
                <>
                  {hasUnappliedScenario && (
                    <div
                      role="status"
                      className="px-2.5 py-2 rounded-sm border border-[#B7791F]/45 bg-[#FEF7EC] text-[#6B440A] font-body text-[12px] leading-4"
                    >
                      <strong>Unapplied scenario edits</strong> (Flood{' '}
                      {scenario.flood_severity.toFixed(2)}, Storm{' '}
                      {scenario.storm_severity.toFixed(2)},{' '}
                      {scenario.access_threshold_min} min). Map &amp; metrics still
                      show <strong>Baseline (0.00 / 0.00)</strong> until you run
                      below.
                    </div>
                  )}

                  {budgetChangedSincePlan && (
                    <div
                      role="status"
                      className="px-2.5 py-1.5 rounded-sm border border-[#B7791F]/45 bg-[#FEF7EC] text-[#6B440A] font-body text-[12px] leading-4"
                    >
                      Budget updated to ₹{budgetInr.toLocaleString('en-IN')}. Click{' '}
                      <strong>Optimize Portfolio</strong> to recompute.
                    </div>
                  )}

                  {!hasUnappliedScenario && !budgetChangedSincePlan && (
                    <p className="font-label text-label-sm text-light-on-surface-variant">
                      {run?.pending
                        ? 'Calculating network & routing…'
                        : matchedScenario?.result
                          ? displayPlan
                            ? matchedScenario.result ===
                              displayPlan.exact.simulation
                              ? 'Showing: After investment (Optimized)'
                              : 'Showing: Before investment (No action)'
                            : `Showing: Flood ${scenario.flood_severity.toFixed(2)} · Storm ${scenario.storm_severity.toFixed(2)}`
                          : 'Showing: Live baseline (0.00 / 0.00 · 15 min)'}
                    </p>
                  )}

                  {run?.message && (
                    <p
                      role="alert"
                      className="font-body text-[12px] text-[#9B2C2C] bg-[#FDF2F2] border border-[#C13F3F]/30 px-2 py-1.5 rounded-sm"
                    >
                      {run.message}
                    </p>
                  )}

                  {displayPlan && (() => {
                    const afterTimely = normalizeZoneCount(
                      displayPlan.exact.simulation.summary.timely_zones,
                    )
                    const beforeTimely = normalizeZoneCount(
                      displayPlan.no_action.simulation.summary.timely_zones,
                    )
                    const deltaLabel =
                      afterTimely !== null && beforeTimely !== null
                        ? `${afterTimely - beforeTimely} additional timely zones`
                        : 'Timely zone delta unavailable'

                    return (
                      <div className="p-2.5 rounded-sm border border-light-outline-variant bg-light-surface flex flex-col gap-1.5 text-[12px]">
                        <div className="font-label font-semibold text-light-primary tabular-nums">
                          {deltaLabel} · +
                          {(
                            displayPlan.optimized_accessibility -
                            displayPlan.baseline_accessibility
                          ).toFixed(1)}{' '}
                          pp
                        </div>
                        <div className="font-body text-light-on-surface tabular-nums">
                          {displayPlan.baseline_accessibility.toFixed(1)}% →{' '}
                          {displayPlan.optimized_accessibility.toFixed(1)}% timely
                        </div>
                        <div className="font-body text-light-on-surface-variant">
                          {displayPlan.selected_interventions.join(', ') ||
                            'No upgrades'}{' '}
                          · ₹{displayPlan.total_cost_inr.toLocaleString('en-IN')}
                        </div>
                        <div className="flex flex-wrap gap-3 pt-0.5 font-label text-label-sm">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              setRun({
                                scenarioKey,
                                fullKey,
                                plan: displayPlan,
                                result: displayPlan.no_action.simulation,
                              })
                            }
                            className={`underline ${
                              matchedScenario?.result ===
                              displayPlan.no_action.simulation
                                ? 'font-semibold text-light-primary'
                                : 'text-light-on-surface-variant hover:text-light-primary'
                            }`}
                          >
                            Before
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              setRun({
                                scenarioKey,
                                fullKey,
                                plan: displayPlan,
                                result: displayPlan.exact.simulation,
                              })
                            }
                            className={`underline ${
                              matchedScenario?.result ===
                              displayPlan.exact.simulation
                                ? 'font-semibold text-light-primary'
                                : 'text-light-on-surface-variant hover:text-light-primary'
                            }`}
                          >
                            After
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => execute('report.pdf')}
                            className="underline text-light-on-surface-variant hover:text-light-primary"
                          >
                            Download PDF
                          </button>
                        </div>

                        <button
                          ref={comparePortfoliosBtnRef}
                          type="button"
                          disabled={busy}
                          onClick={() => portfolioDialogRef.current?.showModal()}
                          className="mt-1 w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-sm border border-light-primary bg-light-secondary-container text-light-primary font-label text-label-sm font-semibold hover:bg-light-primary hover:text-white transition-colors duration-state-change ease-state-change disabled:opacity-50"
                        >
                          <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Compare portfolios</span>
                        </button>
                      </div>
                    )
                  })()}

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => execute('simulate')}
                      className={`px-2.5 py-2 rounded-sm font-label text-label-sm text-white bg-forest hover:bg-evergreen transition-colors duration-state-change ease-state-change disabled:opacity-50 ${
                        hasUnappliedScenario
                          ? 'ring-2 ring-[#B7791F] ring-offset-1'
                          : ''
                      }`}
                    >
                      Run Simulation
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => execute('optimize')}
                      className="px-2.5 py-2 rounded-sm border border-light-outline-variant bg-light-surface text-light-on-surface font-label text-label-sm hover:border-light-primary hover:text-light-primary transition-colors duration-state-change ease-state-change disabled:opacity-50"
                    >
                      Optimize Portfolio
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => execute('budgets')}
                    className="w-full py-1.5 rounded-sm font-label text-label-sm text-light-primary hover:underline disabled:opacity-50"
                  >
                    Compare budgets
                  </button>

                  <dialog
                    data-scenario={fullKey}
                    key={fullKey}
                    ref={chart}
                    className="m-auto rounded-sm border border-light-outline-variant bg-light-surface-bright p-6 w-[min(440px,92vw)] backdrop:bg-black/40"
                  >
                    <h2 className="font-headline text-title-lg text-light-on-surface">
                      Timely access by budget
                    </h2>
                    <p className="mb-4 font-body text-body-sm text-light-on-surface-variant">
                      Flood {scenario.flood_severity.toFixed(2)} · Storm{' '}
                      {scenario.storm_severity.toFixed(2)} ·{' '}
                      {accessThresholdMin} min
                    </p>
                    {points.map((p) => (
                      <div key={p.budget_inr} className="mb-3.5">
                        <div className="flex justify-between font-label text-label-sm tabular-nums">
                          <span>
                            ₹{p.budget_inr.toLocaleString('en-IN')} limit
                          </span>
                          <strong>{p.accessibility_percent.toFixed(1)}%</strong>
                        </div>
                        <div className="my-1 rounded-sm bg-light-surface-container">
                          <div
                            className="rounded-sm bg-forest h-2"
                            style={{ width: `${p.accessibility_percent}%` }}
                          />
                        </div>
                        <small className="font-body text-[12px] text-light-on-surface-variant tabular-nums">
                          Modeled spend ₹
                          {p.total_cost_inr.toLocaleString('en-IN')}
                        </small>
                      </div>
                    ))}
                    <button
                      type="button"
                      className="mt-2 rounded-sm bg-forest text-white font-label text-label-sm px-4 py-2 hover:bg-evergreen"
                      onClick={() => chart.current?.close()}
                    >
                      Close
                    </button>
                  </dialog>

                  <dialog
                    ref={portfolioDialogRef}
                    key={`portfolio-${fullKey}`}
                    aria-label="Investment portfolio comparison"
                    onClose={() => {
                      comparePortfoliosBtnRef.current?.focus()
                    }}
                    onClick={(e) => {
                      if (e.target === portfolioDialogRef.current) {
                        portfolioDialogRef.current.close()
                      }
                    }}
                    className="m-auto w-[min(980px,96vw)] max-h-[90dvh] rounded-md border border-light-outline-variant bg-light-surface-bright p-0 shadow-lg backdrop:bg-black/45"
                  >
                    <div className="flex flex-col max-h-[90dvh]">
                      <div className="px-4 py-3 border-b border-light-outline-variant flex items-center justify-between gap-3 shrink-0">
                        <div>
                          <h2 className="font-headline text-title-lg text-light-on-surface">
                            Portfolio Optimization Comparison
                          </h2>
                          <p className="font-body text-[12px] text-light-on-surface-variant">
                            No action vs. greedy heuristic vs. exact budget-optimal portfolio
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label="Close portfolio comparison dialog"
                          onClick={() => portfolioDialogRef.current?.close()}
                          className="p-1.5 rounded-sm text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-low"
                        >
                          <X className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="flex-1 overflow-y-auto p-3 sm:p-4">
                        <PortfolioComparison
                          result={displayPlan}
                          interventions={networkData?.interventions ?? []}
                          loading={busy && !displayPlan}
                        />
                      </div>

                      <div className="px-4 py-2.5 border-t border-light-outline-variant flex items-center justify-end gap-2 shrink-0 bg-light-surface">
                        <button
                          type="button"
                          onClick={() => portfolioDialogRef.current?.close()}
                          className="rounded-sm bg-forest text-white font-label text-label-sm px-4 py-1.5 hover:bg-evergreen"
                        >
                          Close
                        </button>
                      </div>
                    </div>
                  </dialog>
                </>
              )}
            </div>
          </ScenarioControls>

          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <TwinMap
              before={beforeSimulation}
              mapData={mapData}
              networkData={networkData}
              baselineData={visible}
              normalBaselineData={baselineData}
              basemap={basemap}
              basemapLoaded={basemapLoaded}
              indexes={indexes}
              loading={loading}
              error={error}
              provenanceMode={provenanceMode}
              layerVisibility={layerVisibility}
              selectedAsset={selectedAsset}
              mapExtentRequest={mapExtentRequest}
              routeFitNonce={routeFitNonce}
              showHistoricalRoute={showHistoricalRoute}
              cascadeAnalysis={cascadeAnalysis}
              cascadeSteps={cascadeSteps}
              cascadeStepIndex={cascadePlayback.stepIndex}
              onToggleLayer={toggleLayer}
              onToggleHistoricalRoute={() =>
                setShowHistoricalRoute(!showHistoricalRoute)
              }
              onSelectAsset={selectAsset}
              onRequestExtent={(mode) => requestMapReset(mode)}
              onFitRoute={requestRouteFit}
              onRetry={() => {
                void loadDataset()
              }}
            />

            <CascadeExplorer
              expanded={cascadeExpanded}
              onToggleExpanded={() => setCascadeExpanded((prev) => !prev)}
              simulation={visible}
              playback={cascadePlayback}
              steps={cascadeSteps}
              mode={effectiveCascadeMode}
              canFocusChain={canFocusChain}
              focusedAssetId={focusedAssetId}
              onModeChange={setCascadeMode}
              indexes={indexes}
              roadMetadata={basemap?.roadMetadata}
              selectedAsset={selectedAsset}
              onSelectAsset={selectAsset}
            />
          </div>

          {inspectorOpen && (
            <AssetInspector
              selectedAsset={selectedAsset}
              indexes={indexes}
              baselineData={visible}
              normalBaselineData={baselineData}
              postInvestmentData={displayPlan?.exact.simulation ?? null}
              beforeData={beforeSimulation}
              cascadeAnalysis={cascadeAnalysis}
              onSelectAsset={selectAsset}
              onFitRoute={requestRouteFit}
              onPlayCascadeChain={() => {
                setCascadeMode('focused')
                setCascadeExpanded(true)
              }}
              onClose={() => setInspectorOpen(false)}
            />
          )}
        </div>

        <MetricsBar
          baselineData={visible}
          provenanceMode={provenanceMode}
          loading={loading}
          hasUnappliedChanges={hasUnappliedScenario || budgetChangedSincePlan}
          isOptimizationResult={Boolean(
            displayPlan && visible === displayPlan.exact.simulation,
          )}
        />
      </div>
    </MotionConfig>
  )
}
