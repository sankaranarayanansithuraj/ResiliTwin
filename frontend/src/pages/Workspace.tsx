import { AlertTriangle, BarChart3, X } from 'lucide-react'
import { MotionConfig } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AssetInspector } from '../components/workspace/AssetInspector'
import { MetricsBar } from '../components/workspace/MetricsBar'
import { ScenarioControls } from '../components/workspace/ScenarioControls'
import { SensitivityPanel } from '../components/workspace/SensitivityPanel'
import { TwinMap } from '../components/workspace/TwinMap'
import { WorkspaceHeader } from '../components/workspace/WorkspaceHeader'
import {
  fetchJson,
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
    message?: string
    pending?: boolean
  }>()

  const chart = useRef<HTMLDialogElement>(null)
  const sensitivityDialogRef = useRef<HTMLDialogElement>(null)
  const sensitivityBtnRef = useRef<HTMLButtonElement>(null)
  const [sensitivityOpen, setSensitivityOpen] = useState(false)
  type Point = {
    budget_inr: number
    accessibility_percent: number
    total_cost_inr: number
  }
  const [points, setPoints] = useState<Point[]>([])
  const generation = useRef(0)

  // Keep simulation valid when only budget changes, and optimize valid when fullKey matches
  const matchedScenario = run?.scenarioKey === scenarioKey ? run : undefined
  const matchedSimulation = run?.simKey === simKey ? run : undefined
  const displayPlan = run?.fullKey === fullKey ? run?.plan : undefined
  const displaySyntheticPlan =
    run?.fullKey === fullKey ? run?.syntheticPlan : undefined
  const visible =
    dataMode === 'synthetic'
      ? (matchedSimulation?.result ?? matchedScenario?.result ?? baselineData)
      : (matchedScenario?.result ?? baselineData)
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
  const budgetChangedSincePlan = Boolean(
    (matchedScenario?.plan || matchedScenario?.syntheticPlan) &&
      run?.fullKey !== fullKey,
  )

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
  const busy = loading || run?.pending || !networkData

  // Collapse Disclosures by default so the GIS map keeps maximum viewport area
  const [warningsOpen, setWarningsOpen] = useState(false)
  const [basemap, setBasemap] = useState<LoadedBasemap | null>(null)
  const [basemapLoaded, setBasemapLoaded] = useState(false)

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
    setRun((prev) => ({
      ...(prev?.scenarioKey === scenarioKey ? prev : {}),
      scenarioKey,
      simKey,
      fullKey,
      pending: true,
      message: undefined,
    }))
    try {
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
          })
          if (id !== generation.current) return
          if (response.dataset_version !== networkData?.dataset_version) {
            throw new Error('Dataset changed. Reload the page.')
          }
          setRun((prev) => {
            const sameScenario = prev?.scenarioKey === scenarioKey ? prev : undefined
            return {
              scenarioKey,
              simKey,
              fullKey,
              syntheticPlan:
                sameScenario?.fullKey === fullKey
                  ? sameScenario.syntheticPlan
                  : undefined,
              beforeResult:
                reqIds.length === 0 ? response : sameScenario?.beforeResult,
              afterResult: sameScenario?.afterResult,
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
            }),
            needBefore
              ? simulateSynthetic({
                  scenario_id: syntheticScenarioId,
                  flood_severity: scenario.flood_severity,
                  storm_severity: scenario.storm_severity,
                  access_threshold_min: scenario.access_threshold_min,
                  model_version: 'fixture-v1',
                  selected_ids: [],
                })
              : Promise.resolve(run?.beforeResult),
          ])
          if (id !== generation.current) return
          if (plan.dataset_version !== networkData?.dataset_version) {
            throw new Error('Dataset changed. Reload the page.')
          }
          setRun((prev) => {
            const sameScenario = prev?.scenarioKey === scenarioKey ? prev : undefined
            return {
              scenarioKey,
              simKey: sameScenario?.simKey ?? simKey,
              fullKey,
              syntheticPlan: plan,
              beforeResult: fetchedBefore ?? sameScenario?.beforeResult,
              result: sameScenario?.result ?? fetchedBefore,
            }
          })
          return
        }

        return
      }

      const path = `/api/bellandur/${action}`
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
          simKey,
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
          simKey,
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
          simKey,
          fullKey,
          plan: response,
          result: response.exact.simulation,
        })
      } else {
        setRun({ scenarioKey, simKey, fullKey, result: response })
      }
    } catch (err) {
      if (id === generation.current) {
        setRun({
          scenarioKey,
          simKey,
          fullKey,
          message: err instanceof Error ? err.message : String(err),
        })
      }
    }
  }

  async function applySyntheticRecommendation() {
    if (dataMode !== 'synthetic' || !displaySyntheticPlan) return
    const plan = displaySyntheticPlan
    const snap = plan.input_snapshot
    const recommendedIds = [...plan.selected_interventions]
    const id = ++generation.current

    setSelectedInterventionIds(recommendedIds)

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

    setRun((prev) => ({
      ...(prev?.scenarioKey === scenarioKey ? prev : {}),
      scenarioKey,
      simKey: appliedSimKey,
      fullKey,
      syntheticPlan: plan,
      pending: true,
      message: undefined,
    }))

    try {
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
        }),
        needBefore
          ? simulateSynthetic({
              scenario_id: snap.scenario_id,
              flood_severity: snap.flood_severity,
              storm_severity: snap.storm_severity,
              access_threshold_min: snap.access_threshold_min,
              model_version: 'fixture-v1',
              selected_ids: [],
            })
          : Promise.resolve(run?.beforeResult),
      ])
      if (id !== generation.current) return
      if (replayedAfter.dataset_version !== networkData?.dataset_version) {
        throw new Error('Dataset changed. Reload the page.')
      }
      setRun({
        scenarioKey,
        simKey: appliedSimKey,
        fullKey,
        syntheticPlan: plan,
        beforeResult: ensuredBefore,
        afterResult: replayedAfter,
        result: replayedAfter,
      })
    } catch (err) {
      if (id === generation.current) {
        setRun((prev) => ({
          ...(prev?.scenarioKey === scenarioKey ? prev : {}),
          scenarioKey,
          simKey: appliedSimKey,
          fullKey,
          syntheticPlan: plan,
          pending: false,
          message: err instanceof Error ? err.message : String(err),
        }))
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
            if (chart.current?.open) chart.current.close()
            if (sensitivityDialogRef.current?.open) {
              sensitivityDialogRef.current.close()
            }
            setSensitivityOpen(false)
            setPoints([])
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
            onBudgetInrChange={setBudgetInr}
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

                  {!hasUnappliedScenario && !budgetChangedSincePlan && (
                    <p className="font-label text-label-sm text-light-on-surface-variant">
                      {run?.pending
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

                  {run?.message && (
                    <p
                      role="alert"
                      className="font-body text-[12px] text-[#9B2C2C] bg-[#FDF2F2] border border-[#C13F3F]/30 px-2 py-1.5 rounded-sm"
                    >
                      {run.message}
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
                      </div>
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
                </>
              )}
            </div>
          </ScenarioControls>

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

          {inspectorOpen && (
            <AssetInspector
              dataMode={dataMode}
              selectedAsset={selectedAsset}
              indexes={indexes}
              baselineData={visible}
              normalBaselineData={baselineData}
              postInvestmentData={displayPlan?.exact.simulation ?? matchedScenario?.afterResult ?? null}
              beforeData={beforeSimulation}
              onSelectAsset={selectAsset}
              onFitRoute={requestRouteFit}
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
