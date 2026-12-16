import { AlertTriangle, BarChart3, X } from 'lucide-react'
import { MotionConfig } from 'motion/react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AssetInspector } from '../components/workspace/AssetInspector'
import {
  CascadeExplorer,
  type CascadePlaybackMode,
} from '../components/workspace/CascadeExplorer'
import { MetricsBar } from '../components/workspace/MetricsBar'
import { PortfolioComparison } from '../components/workspace/PortfolioComparison'
import { ScenarioControls } from '../components/workspace/ScenarioControls'
import { SensitivityPanel } from '../components/workspace/SensitivityPanel'
import { TwinMap } from '../components/workspace/TwinMap'
import { WorkspaceHeader } from '../components/workspace/WorkspaceHeader'
import { useCascadePlayback } from '../hooks/useCascadePlayback'
import {
  fetchJson,
  parseApiError,
  optimizeBellandurPortfolio,
  optimizeGenericPortfolio,
  simulateSynthetic,
} from '../services/api'
import { normalizeZoneCount } from '../services/apiNormalization'
import { loadBellandurBasemap, type LoadedBasemap } from '../services/basemap'
import { useWorkspaceStore } from '../store/workspaceStore'
import type {
  GenericOptimizationResponse,
  OptimizationResponse,
  SimulationResponse,
  SyntheticScenarioId,
} from '../types/contracts'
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
    syntheticScenarios,
    syntheticInterventions,
    selectedInterventionIds,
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
    toggleIntervention,
    setSelectedInterventionIds,
    clearSelectedInterventions,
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
  const syntheticScenarioId: SyntheticScenarioId =
    scenario.flood_severity > 0 && scenario.storm_severity > 0
      ? 'compound'
      : scenario.flood_severity > 0
        ? 'flood'
        : scenario.storm_severity > 0
          ? 'storm'
          : 'baseline'
  const investment = { ...scenario, budget_inr: budgetInr }
  const scenarioKey = JSON.stringify([dataMode, networkData?.dataset_version, scenario])
  const simKey = JSON.stringify([
    dataMode,
    networkData?.dataset_version,
    scenario,
    dataMode === 'synthetic' ? [...selectedInterventionIds].sort() : [],
  ])
  const fullKey = JSON.stringify([dataMode, networkData?.dataset_version, investment])

  const [run, setRun] = useState<{
    scenarioKey: string
    simKey: string
    fullKey: string
    result?: SimulationResponse
    beforeResult?: SimulationResponse
    afterResult?: SimulationResponse
    plan?: OptimizationResponse
    syntheticPlan?: GenericOptimizationResponse
  }>()

  const chart = useRef<HTMLDialogElement>(null)
  const portfolioDialogRef = useRef<HTMLDialogElement>(null)
  const comparePortfoliosBtnRef = useRef<HTMLButtonElement>(null)
  const sensitivityDialogRef = useRef<HTMLDialogElement>(null)
  const sensitivityBtnRef = useRef<HTMLButtonElement>(null)
  const [sensitivityOpen, setSensitivityOpen] = useState(false)
  type Point = {
    budget_inr: number
    accessibility_percent: number
    total_cost_inr: number
  }
  // Request ownership is independent of completed simulations and portfolios.
  const requestKey = JSON.stringify([fullKey, simKey])
  const owner = useRef<AbortController | null>(null)
  const [pending, setPending] = useState(false)
  const [failure, setFailure] = useState<{ key: string; message: string }>()
  const [comparison, setComparison] = useState<{ key: string; points: Point[] }>()
  const points = comparison?.key === fullKey ? comparison.points : []
  const message = failure?.key === requestKey ? failure.message : undefined

  useLayoutEffect(() => {
    // An edit or unmount invalidates even a response already being decoded.
    return () => owner.current?.abort()
  }, [requestKey])

  async function withRequest(work: (signal: AbortSignal) => Promise<void>) {
    owner.current?.abort()
    const controller = new AbortController()
    owner.current = controller
    function release() {
      if (owner.current === controller) {
        owner.current = null
        setPending(false)
      }
    }
    controller.signal.addEventListener('abort', release, { once: true })
    setPending(true)
    setFailure(undefined)
    try {
      await work(controller.signal)
    } catch (err) {
      if (!controller.signal.aborted) {
        setRun(undefined)
        setComparison(undefined)
        setFailure({ key: requestKey, message: err instanceof Error ? err.message : String(err) })
      }
    } finally {
      controller.signal.removeEventListener('abort', release)
      release()
    }
  }

  // A standalone simulation is budget-independent. Optimizer outputs (including
  // replayed simulations and their routes) belong only to their original budget.
  const scenarioRun = run?.scenarioKey === scenarioKey ? run : undefined
  const budgetChangedSincePlan = Boolean(
    (scenarioRun?.plan || scenarioRun?.syntheticPlan) && scenarioRun.fullKey !== fullKey,
  )
  const matchedScenario = budgetChangedSincePlan ? undefined : scenarioRun
  const matchedSimulation = matchedScenario?.simKey === simKey ? matchedScenario : undefined
  const displayPlan = scenarioRun?.fullKey === fullKey ? scenarioRun.plan : undefined
  const displaySyntheticPlan = scenarioRun?.fullKey === fullKey ? scenarioRun.syntheticPlan : undefined
  const visible = matchedSimulation?.result ?? baselineData
  const beforeSimulation =
    dataMode === 'synthetic'
      ? displaySyntheticPlan &&
        matchedScenario?.beforeResult &&
        visible === matchedScenario.afterResult
        ? matchedScenario.beforeResult
        : undefined
      : displayPlan && visible === displayPlan.exact.simulation
        ? displayPlan.no_action.simulation
        : undefined
  const isDefaultBaseline =
    scenario.flood_severity === 0 &&
    scenario.storm_severity === 0 &&
    scenario.access_threshold_min === 15 &&
    (dataMode !== 'synthetic' || selectedInterventionIds.length === 0)
  const hasUnappliedScenario =
    (dataMode === 'live' && !matchedScenario?.result && !isDefaultBaseline) ||
    (dataMode === 'synthetic' &&
      !matchedSimulation?.result &&
      !(
        matchedScenario?.beforeResult &&
        visible === matchedScenario.beforeResult &&
        matchedScenario.afterResult
      ) &&
      !isDefaultBaseline)
  const busy = loading || pending || !networkData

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

  const viewVariant =
    (displayPlan && visible === displayPlan.exact.simulation) ||
    (displaySyntheticPlan &&
      matchedScenario?.afterResult &&
      visible === matchedScenario.afterResult)
      ? 'after'
      : (displayPlan && visible === displayPlan.no_action.simulation) ||
          (displaySyntheticPlan &&
            matchedScenario?.beforeResult &&
            visible === matchedScenario.beforeResult)
        ? 'before'
        : matchedSimulation?.result
          ? 'sim'
          : 'baseline'
  const cascadeResetKey = JSON.stringify([
    dataMode,
    scenarioKey,
    fullKey,
    viewVariant,
    effectiveCascadeMode,
    focusedAssetId,
  ])
  const cascadePlayback = useCascadePlayback(cascadeSteps, cascadeResetKey)
  const activeOptimizationResult =
    dataMode === 'synthetic' ? displaySyntheticPlan : displayPlan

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
    action: 'budgets' | 'simulate' | 'optimize' | 'report.pdf' | 'report',
  ) {
    return withRequest(async (signal) => {
      if (dataMode === 'synthetic') {
        if (action === 'simulate') {
          const reqIds = [...selectedInterventionIds]
          const response = await simulateSynthetic({
            scenario_id: syntheticScenarioId,
            flood_severity: scenario.flood_severity,
            storm_severity: scenario.storm_severity,
            access_threshold_min: scenario.access_threshold_min,
            model_version: 'fixture-v1',
            selected_ids: reqIds,
          }, signal)
          if (signal.aborted) return
          if (response.dataset_version !== networkData?.dataset_version) {
            throw new Error('Dataset changed. Reload the page.')
          }
          setRun((prev) => {
            const previousPlan = prev?.fullKey === fullKey ? prev : undefined
            return {
              scenarioKey,
              simKey,
              fullKey,
              syntheticPlan: previousPlan?.syntheticPlan,
              beforeResult: reqIds.length === 0 ? response : previousPlan?.beforeResult,
              result: response,
            }
          })
          return
        }

        if (action === 'optimize') {
          const candidateIds = syntheticInterventions.map((opt) => opt.id)
          if (candidateIds.length === 0) {
            throw new Error('Synthetic intervention catalog is empty.')
          }
          const needBefore =
            run?.scenarioKey !== scenarioKey || !run?.beforeResult
          const [plan, fetchedBefore] = await Promise.all([
            optimizeGenericPortfolio({
              scenario_id: syntheticScenarioId,
              flood_severity: scenario.flood_severity,
              storm_severity: scenario.storm_severity,
              access_threshold_min: scenario.access_threshold_min,
              model_version: 'fixture-v1',
              budget_inr: Math.round(budgetInr),
              candidate_ids: candidateIds,
              objective: 'max_access',
            }, signal),
            needBefore
              ? simulateSynthetic({
                  scenario_id: syntheticScenarioId,
                  flood_severity: scenario.flood_severity,
                  storm_severity: scenario.storm_severity,
                  access_threshold_min: scenario.access_threshold_min,
                  model_version: 'fixture-v1',
                  selected_ids: [],
                }, signal)
              : Promise.resolve(run?.beforeResult),
          ])
          if (signal.aborted) return
          if (plan.input_snapshot.budget_inr !== investment.budget_inr) {
            throw new Error('Optimization budget mismatch. Run optimization again.')
          }
          if (plan.dataset_version !== networkData?.dataset_version) {
            throw new Error('Dataset changed. Reload the page.')
          }
          setRun({
            scenarioKey,
            simKey,
            fullKey,
            syntheticPlan: plan,
            beforeResult: fetchedBefore,
            result: matchedSimulation?.result ?? fetchedBefore,
          })
          return
        }

        return
      }

      const path = `/api/bellandur/${action}`
      if (action === 'budgets') {
        const comparison = await fetchJson<{ points: Point[]; dataset_version: string }>(path, {
          ...scenario,
          budgets_inr: [0, 1000000, 2500000, 3500000, budgetInr],
        }, signal)
        if (
          signal.aborted ||
          !chart.current ||
          chart.current.dataset.scenario !== fullKey
        ) {
          return
        }
        if (comparison.dataset_version !== networkData?.dataset_version) {
          throw new Error('Dataset changed. Reload the page.')
        }
        setComparison({ key: fullKey, points: comparison.points })
        chart.current.showModal()
        return
      }
      if (action === 'report.pdf' || action === 'report') {
        const response = await fetch(path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(investment),
          signal,
        })
        if (!response.ok) throw await parseApiError(response, path)
        const blob = action === 'report'
          ? new Blob([JSON.stringify(await response.json(), null, 2)], { type: 'application/json' })
          : await response.blob()
        if (signal.aborted) return
        const link = document.createElement('a')
        link.href = URL.createObjectURL(blob)
        link.download = action === 'report' ? 'Bellandur-report.json' : 'Bellandur-report.pdf'
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 10000)
        return
      }
      const response =
        action === 'simulate'
          ? await fetchJson<SimulationResponse>(path, {
              ...scenario,
              selected_ids: [],
            }, signal)
          : await optimizeBellandurPortfolio(investment, signal)
      if (signal.aborted) return
      if (response.dataset_version !== networkData?.dataset_version) {
        throw new Error('Dataset changed. Reload the page.')
      }
      if ('exact' in response) {
        if (response.input_snapshot.budget_inr !== investment.budget_inr) {
          throw new Error('Optimization budget mismatch. Run optimization again.')
        }
        setRun({
          scenarioKey,
          simKey,
          fullKey,
          plan: response,
          result: response.exact.simulation,
        })
      } else {
        setRun({ scenarioKey, simKey, fullKey, result: response })
      }
    })
  }

  async function applySyntheticRecommendation() {
    if (dataMode !== 'synthetic' || !displaySyntheticPlan) return
    const plan = displaySyntheticPlan
    const snap = plan.input_snapshot
    const recommendedIds = [...plan.selected_interventions]
    const appliedSimKey = JSON.stringify([
      dataMode,
      networkData?.dataset_version,
      {
        flood_severity: snap.flood_severity,
        storm_severity: snap.storm_severity,
        access_threshold_min: snap.access_threshold_min,
      },
      [...recommendedIds].sort(),
    ])

    return withRequest(async (signal) => {
      const needBefore =
        run?.scenarioKey !== scenarioKey || !run?.beforeResult
      const [replayedAfter, ensuredBefore] = await Promise.all([
        simulateSynthetic({
          scenario_id: snap.scenario_id,
          flood_severity: snap.flood_severity,
          storm_severity: snap.storm_severity,
          access_threshold_min: snap.access_threshold_min,
          model_version: 'fixture-v1',
          selected_ids: recommendedIds,
        }, signal),
        needBefore
          ? simulateSynthetic({
              scenario_id: snap.scenario_id,
              flood_severity: snap.flood_severity,
              storm_severity: snap.storm_severity,
              access_threshold_min: snap.access_threshold_min,
              model_version: 'fixture-v1',
              selected_ids: [],
            }, signal)
          : Promise.resolve(run?.beforeResult),
      ])
      if (signal.aborted) return
      if (replayedAfter.dataset_version !== networkData?.dataset_version) {
        throw new Error('Dataset changed. Reload the page.')
      }
      setSelectedInterventionIds(recommendedIds)
      setRun({
        scenarioKey,
        simKey: appliedSimKey,
        fullKey,
        syntheticPlan: plan,
        beforeResult: ensuredBefore,
        afterResult: replayedAfter,
        result: replayedAfter,
      })
    })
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
            owner.current?.abort()
            setFailure(undefined)
            if (chart.current?.open) chart.current.close()
            if (portfolioDialogRef.current?.open) {
              portfolioDialogRef.current.close()
            }
            if (sensitivityDialogRef.current?.open) {
              sensitivityDialogRef.current.close()
            }
            setSensitivityOpen(false)
            setCascadeMode('full')
            setCascadeExpanded(false)
            setComparison(undefined)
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
            dataMode={dataMode}
            hazardFocus={hazardFocus}
            onHazardFocusChange={setHazardFocus}
            floodSeverity={floodSeverity}
            onFloodSeverityChange={setFloodSeverity}
            stormSeverity={stormSeverity}
            onStormSeverityChange={setStormSeverity}
            accessThresholdMin={accessThresholdMin}
            onAccessThresholdChange={setAccessThresholdMin}
            budgetInr={budgetInr}
            onBudgetInrChange={(value) => {
              if (value !== budgetInr && matchedSimulation?.afterResult) {
                clearSelectedInterventions()
              }
              setBudgetInr(value)
            }}
            interventions={networkData?.interventions ?? []}
            syntheticScenarios={syntheticScenarios}
            selectedInterventionIds={selectedInterventionIds}
            onToggleIntervention={toggleIntervention}
            onClearInterventions={clearSelectedInterventions}
          >
            <div
              className="p-3.5 border-t border-light-outline-variant bg-light-surface-bright flex flex-col gap-2 shrink-0"
              aria-live="polite"
            >
              {dataMode === 'fixture' ? (
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Static offline fixture baseline (no API calls). Switch to{' '}
                  <strong>Synthetic API</strong> or <strong>Bellandur Live</strong>{' '}
                  in the header to run simulations and optimization.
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
                      {scenario.access_threshold_min} min
                      {dataMode === 'synthetic' &&
                      selectedInterventionIds.length > 0
                        ? ` · ${selectedInterventionIds.length} selected`
                        : ''}
                      ). Map &amp; metrics still show{' '}
                      <strong>
                        {visible?.input_snapshot
                          ? `F ${visible.input_snapshot.flood_severity.toFixed(2)} / S ${visible.input_snapshot.storm_severity.toFixed(2)}`
                          : 'Baseline (0.00 / 0.00)'}
                      </strong>{' '}
                      until you run below.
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

                  {!message && !hasUnappliedScenario && !budgetChangedSincePlan && (
                    <p className="font-label text-label-sm text-light-on-surface-variant">
                      {pending
                        ? 'Calculating network & routing…'
                        : dataMode === 'synthetic' &&
                            displaySyntheticPlan &&
                            matchedScenario?.afterResult
                          ? visible === matchedScenario.afterResult
                            ? 'Showing: After recommendation (Replayed)'
                            : 'Showing: Before recommendation (No action)'
                          : matchedScenario?.result
                            ? displayPlan
                              ? matchedScenario.result ===
                                displayPlan.exact.simulation
                                ? 'Showing: After investment (Optimized)'
                                : 'Showing: Before investment (No action)'
                              : `Showing: Flood ${scenario.flood_severity.toFixed(2)} · Storm ${scenario.storm_severity.toFixed(2)}`
                            : dataMode === 'synthetic'
                              ? 'Showing: Synthetic baseline (0.00 / 0.00 · 15 min)'
                              : 'Showing: Live baseline (0.00 / 0.00 · 15 min)'}
                    </p>
                  )}

                  {message && (
                    <p
                      role="alert"
                      className="font-body text-[12px] text-[#9B2C2C] bg-[#FDF2F2] border border-[#C13F3F]/30 px-2 py-1.5 rounded-sm"
                    >
                      {message}
                    </p>
                  )}

                  {displaySyntheticPlan && dataMode === 'synthetic' && (
                    <div className="p-2.5 rounded-sm border border-light-outline-variant bg-light-surface flex flex-col gap-1.5 text-[12px]">
                      <div className="font-label font-semibold text-light-primary tabular-nums">
                        {displaySyntheticPlan.baseline_accessibility.toFixed(2)}% →{' '}
                        {Number.isInteger(
                          displaySyntheticPlan.optimized_accessibility,
                        )
                          ? `${displaySyntheticPlan.optimized_accessibility}%`
                          : `${displaySyntheticPlan.optimized_accessibility.toFixed(2)}%`}{' '}
                        (+{displaySyntheticPlan.improvement_pp.toFixed(2)} pp)
                      </div>
                      <div className="font-body text-light-on-surface">
                        Recommended:{' '}
                        <strong>
                          {displaySyntheticPlan.selected_interventions.join(
                            ', ',
                          ) || 'No upgrades'}
                        </strong>
                      </div>
                      <div className="font-body text-light-on-surface-variant tabular-nums">
                        Cost ₹
                        {displaySyntheticPlan.total_cost_inr.toLocaleString(
                          'en-IN',
                        )}{' '}
                        · Remaining ₹
                        {displaySyntheticPlan.remaining_budget_inr.toLocaleString(
                          'en-IN',
                        )}{' '}
                        · {displaySyntheticPlan.evaluated_portfolios} portfolios
                      </div>
                      {displaySyntheticPlan.report &&
                        displaySyntheticPlan.report.newly_timely_zone_ids.length >
                          0 && (
                          <div className="font-body text-[#08372F]">
                            Newly timely zones:{' '}
                            {displaySyntheticPlan.report.newly_timely_zone_ids.join(
                              ', ',
                            )}
                          </div>
                        )}
                      <div className="font-body text-[11px] text-light-on-surface-variant tabular-nums">
                        Greedy:{' '}
                        {displaySyntheticPlan.greedy_comparison.accessibility_percent.toFixed(
                          2,
                        )}
                        % (
                        {displaySyntheticPlan.greedy_comparison.selected_interventions.join(
                          ', ',
                        ) || 'No upgrades'}
                        )
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void applySyntheticRecommendation()}
                          className="px-2.5 py-1 rounded-sm bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-on-primary-container disabled:opacity-50"
                        >
                          Apply Recommendation
                        </button>
                        {matchedScenario?.beforeResult &&
                          matchedScenario?.afterResult && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  setRun((prev) =>
                                    prev
                                      ? { ...prev, result: matchedScenario.beforeResult }
                                      : prev,
                                  )
                                }
                                className={`underline font-label text-label-sm ${
                                  visible === matchedScenario.beforeResult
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
                                  setRun((prev) =>
                                    prev
                                      ? { ...prev, result: matchedScenario.afterResult }
                                      : prev,
                                  )
                                }
                                className={`underline font-label text-label-sm ${
                                  visible === matchedScenario.afterResult
                                    ? 'font-semibold text-light-primary'
                                    : 'text-light-on-surface-variant hover:text-light-primary'
                                }`}
                              >
                                After
                              </button>
                            </>
                          )}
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
                  )}

                  {displayPlan && dataMode === 'live' && (
                    <div className="p-2.5 rounded-sm border border-light-outline-variant bg-light-surface flex flex-col gap-1 text-[12px]">
                      <div className="font-label font-semibold text-light-primary tabular-nums">
                        {(normalizeZoneCount(
                          displayPlan.exact.simulation.summary.timely_zones,
                        ) ?? 0) -
                          (normalizeZoneCount(
                            displayPlan.no_action.simulation.summary
                              .timely_zones,
                          ) ?? 0)}{' '}
                        additional timely zones · +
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
                      <div className="flex flex-wrap gap-3 pt-1 font-label text-label-sm">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            setRun({
                              scenarioKey,
                              simKey,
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
                              simKey,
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
                        <button type='button' disabled={busy} onClick={() => execute('report')}
                          className='underline text-light-on-surface-variant hover:text-light-primary'>
                          Download JSON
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
                  )}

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

                  {dataMode === 'live' && (
                    <div className="flex flex-col gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => execute('budgets')}
                        className="w-full py-1.5 rounded-sm font-label text-label-sm text-light-primary hover:underline disabled:opacity-50"
                      >
                        Compare budgets
                      </button>
                      <button
                        ref={sensitivityBtnRef}
                        type="button"
                        aria-haspopup="dialog"
                        aria-expanded={sensitivityOpen}
                        onClick={() => {
                          setSensitivityOpen(true)
                          sensitivityDialogRef.current?.showModal()
                        }}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-sm border border-light-primary/35 bg-light-secondary-container/60 text-light-primary font-label text-label-sm hover:bg-light-secondary-container transition-colors duration-state-change ease-state-change"
                      >
                        <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Sensitivity Analysis</span>
                      </button>
                    </div>
                  )}

                  {dataMode === 'live' && (
                    <dialog
                      ref={sensitivityDialogRef}
                      aria-labelledby="sensitivity-dialog-title"
                      aria-describedby="sensitivity-dialog-desc"
                      onClose={() => {
                        setSensitivityOpen(false)
                        sensitivityBtnRef.current?.focus()
                      }}
                      onClick={(e) => {
                        if (e.target === e.currentTarget) {
                          e.currentTarget.close()
                        }
                      }}
                      className="m-auto w-[min(920px,94vw)] max-h-[88dvh] rounded-md border border-light-outline-variant bg-light-surface-bright p-0 text-light-on-surface shadow-xl backdrop:bg-black/45 overflow-hidden"
                    >
                      <div className="flex flex-col max-h-[88dvh]">
                        <div className="shrink-0 px-4 sm:px-5 py-3 border-b border-light-outline-variant bg-light-surface-bright flex items-start justify-between gap-4">
                          <div>
                            <h2
                              id="sensitivity-dialog-title"
                              className="font-headline text-title-lg text-light-on-surface"
                            >
                              Bellandur Sensitivity Analysis
                            </h2>
                            <p
                              id="sensitivity-dialog-desc"
                              className="font-body text-body-sm text-light-on-surface-variant"
                            >
                              Precomputed experiments under documented assumptions · Independent of active scenario sliders
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-label="Close sensitivity analysis"
                            onClick={() => sensitivityDialogRef.current?.close()}
                            className="p-1.5 rounded-sm border border-light-outline-variant text-light-on-surface-variant hover:text-light-primary hover:border-light-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-water"
                          >
                            <X className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>

                        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-3 bg-light-surface">
                          <div
                            role="note"
                            className="px-3 py-2 rounded-sm border border-[#3B6E8C]/35 bg-[#EDF4F7] text-[#285068] font-body text-[12px] leading-4"
                          >
                            <strong>Precomputed offline sweep:</strong> These nine experiments evaluate documented fixed assumptions (₹25,00,000 budget, Flood 1.0, Storm 1.0) and do not change when you adjust the workspace sliders.
                          </div>
                          <SensitivityPanel
                            key={networkData?.dataset_version ?? 'none'}
                            networkVersion={networkData?.dataset_version ?? null}
                          />
                        </div>

                        <div className="shrink-0 px-4 sm:px-5 py-2.5 border-t border-light-outline-variant bg-light-surface-bright flex items-center justify-between gap-3">
                          <span className="font-label text-[11px] text-light-on-surface-variant">
                            Active network:{' '}
                            <code>{networkData?.dataset_version ?? 'unavailable'}</code>
                          </span>
                          <button
                            type="button"
                            onClick={() => sensitivityDialogRef.current?.close()}
                            className="rounded-sm bg-forest text-white font-label text-label-sm px-4 py-1.5 hover:bg-evergreen focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-water"
                          >
                            Close
                          </button>
                        </div>
                      </div>
                    </dialog>
                  )}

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
                          result={activeOptimizationResult}
                          interventions={networkData?.interventions ?? []}
                          loading={busy && !activeOptimizationResult}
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
              dataMode={dataMode}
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
                owner.current?.abort()
                setRun(undefined)
                setFailure(undefined)
                setComparison(undefined)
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
              dataMode={dataMode}
              selectedAsset={selectedAsset}
              indexes={indexes}
              baselineData={visible}
              normalBaselineData={baselineData}
              postInvestmentData={displayPlan?.exact.simulation ?? matchedScenario?.afterResult ?? null}
              beforeData={beforeSimulation}
              cascadeAnalysis={cascadeAnalysis}
              cascadePlayback={cascadePlayback}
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
          dataMode={dataMode}
          baselineData={visible}
          provenanceMode={provenanceMode}
          loading={loading}
          hasUnappliedChanges={hasUnappliedScenario || budgetChangedSincePlan}
          isOptimizationResult={Boolean(
            (displayPlan && visible === displayPlan.exact.simulation) ||
              (displaySyntheticPlan &&
                matchedScenario?.afterResult &&
                visible === matchedScenario.afterResult),
          )}
        />
      </div>
    </MotionConfig>
  )
}
