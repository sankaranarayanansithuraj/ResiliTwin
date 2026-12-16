import { useRef } from 'react'
import { fetchJson } from '../services/api'
import type { OptimizationResponse, SimulationResponse } from '../types/contracts'
import { AlertTriangle, X } from 'lucide-react'
import { MotionConfig } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { AssetInspector } from '../components/workspace/AssetInspector'
import { MetricsBar } from '../components/workspace/MetricsBar'
import { ScenarioControls } from '../components/workspace/ScenarioControls'
import { TwinMap } from '../components/workspace/TwinMap'
import { WorkspaceHeader } from '../components/workspace/WorkspaceHeader'
import { useWorkspaceStore } from '../store/workspaceStore'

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
    isSyntheticDemo,
    hazardFocus,
    floodSeverity,
    stormSeverity,
    accessThresholdMin,
    budgetInr,
    layerVisibility,
    selectedAsset,
    inspectorOpen,
    mapResetNonce,
    loadDataset,
    setDataMode,
    setHazardFocus,
    setFloodSeverity,
    setStormSeverity,
    setAccessThresholdMin,
    setBudgetInr,
    toggleLayer,
    selectAsset,
    setInspectorOpen,
    requestMapReset,
  } = useWorkspaceStore()

  const scenario = {
    flood_severity: hazardFocus === 'storm' ? 0 : floodSeverity,
    storm_severity: hazardFocus === 'flood' ? 0 : stormSeverity,
    access_threshold_min: accessThresholdMin,
  }
  const investment = { ...scenario, budget_inr: budgetInr }
  const key = JSON.stringify([dataMode, networkData?.dataset_version, investment])
  const [run, setRun] = useState<{
    key: string
    result?: SimulationResponse
    plan?: OptimizationResponse
    message?: string
    pending?: boolean
  }>()
  const chart = useRef<HTMLDialogElement>(null)
  type Point = { budget_inr:number, accessibility_percent:number, total_cost_inr:number }
  const [points,setPoints] = useState<Point[]>([])
  const generation = useRef(0)
  const current = run?.key === key ? run : undefined
  const visible = current?.result ?? baselineData
  const plan = current?.plan
  const busy = loading || current?.pending || !networkData

  async function execute(action: 'budgets' | 'simulate' | 'optimize' | 'report.pdf') {
    const id = ++generation.current
    const path = '/api/bellandur/' + action
    setRun({ ...current, key, pending: true, message: undefined })
    try {
      if (action === 'budgets') {
        const comparison = await fetchJson<{points: Point[] }>(path, {
          ...scenario, budgets_inr: [0, 1000000, 2500000, 3500000, budgetInr],
        })
        if (id !== generation.current || !chart.current || chart.current.dataset.scenario !== key) return
        setPoints(comparison.points)
        setRun({...current, key, pending:false})
        chart.current.showModal()
        return
      }
      if (action === 'report.pdf') {
        const response = await fetch(path, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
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
        setRun({ ...current, key, pending: false })
        return
      }
      const response = action === 'simulate'
        ? await fetchJson<SimulationResponse>(path, { ...scenario, selected_ids: [] })
        : await fetchJson<OptimizationResponse>(path, investment)
      if (id !== generation.current) return
      if (response.dataset_version !== networkData?.dataset_version) throw new Error('Dataset changed. Reload the page.')
      if ('exact' in response) setRun({ key, plan: response, result: response.exact.simulation })
      else setRun({ key, result: response })
    } catch (err) {
      if (id === generation.current) setRun({key, message: String(err)})
    }
  }

  const [warningsOpen, setWarningsOpen] = useState(true)

  useEffect(() => {
    void loadDataset()
  }, [loadDataset])

  const combinedWarnings = useMemo(() => {
    const raw = [
      ...(mapData?.warnings ?? []),
      ...(networkData?.warnings ?? []),
      ...(baselineData?.warnings ?? []),
    ]
    return Array.from(new Set(raw.filter(Boolean)))
  }, [baselineData?.warnings, mapData?.warnings, networkData?.warnings])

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
          isSyntheticDemo={isSyntheticDemo}
          versionStatus={versionStatus}
          warningsCount={combinedWarnings.length}
          warningsOpen={warningsOpen}
          onToggleWarnings={() => setWarningsOpen((prev) => !prev)}
          inspectorOpen={inspectorOpen}
          onToggleInspector={() => setInspectorOpen(!inspectorOpen)}
        />

        {warningsOpen && (combinedWarnings.length > 0 || isSyntheticDemo) && (
          <div
            role="region"
            aria-label="Dataset disclosures and warnings"
            className="shrink-0 w-full border-b border-light-outline-variant bg-[#FEF7EC] px-4 sm:px-5 py-2 flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-2 text-[#6B440A]">
              <AlertTriangle
                className="w-4 h-4 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="flex flex-col gap-0.5 font-body text-body-sm">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-label text-label-sm">
                  {isSyntheticDemo && (
                    <span className="uppercase tracking-wider">
                      Synthetic demo
                    </span>
                  )}
                  {versionStatus?.note && <span>· {versionStatus.note}</span>}
                </div>
                {combinedWarnings.map((warning) => (
                  <p key={warning}>{warning}</p>
                ))}
              </div>
            </div>
            <button
              type="button"
              aria-label="Dismiss dataset warnings"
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
            <div className="p-3 border-t border-light-outline-variant grid gap-2 text-sm" aria-live="polite">
              {dataMode === 'fixture' ? <p>Sample baseline. Select Live API to run scenarios.</p> : <>
                <p>{current?.pending ? 'Calculating…' : current?.result ? plan ? current.result === plan.exact.simulation ? 'After investment' : 'Before investment' : 'Scenario results' : 'Mixed data · Baseline at 15 min'}</p>
                {current?.message && <p role="alert">{current.message}</p>}
                {plan && <>
                  <strong>{plan.exact.simulation.summary.timely_zones.length - plan.no_action.simulation.summary.timely_zones.length} additional timely zones · +{(plan.optimized_accessibility-plan.baseline_accessibility).toFixed(1)} pp</strong>
                  <strong>{plan.baseline_accessibility.toFixed(1)}% → {plan.optimized_accessibility.toFixed(1)}% timely</strong>
                  <p>{plan.selected_interventions.join(', ') || 'No upgrades'} · ₹{plan.total_cost_inr.toLocaleString('en-IN')}</p>
                  <div className="flex gap-3 underline">
                    <button disabled={busy} onClick={() => setRun({key, plan, result:plan.no_action.simulation})}>Before</button>
                    <button disabled={busy} onClick={() => setRun({key, plan, result:plan.exact.simulation})}>After</button>
                    <button disabled={busy} onClick={() => execute('report.pdf')}>Download PDF</button>
                  </div>
                </>}
                <button disabled={busy} className="bg-forest text-white py-2 rounded" onClick={() => execute('simulate')}>Run Simulation</button>
                <button disabled={busy} className="border rounded py-2" onClick={() => execute('optimize')}>Optimize Portfolio</button>
                <button disabled={busy} onClick={() => execute('budgets')}>Compare budgets</button>
                <dialog data-scenario={key} key={key} ref={chart} className="m-auto rounded-xl p-6 w-[440px] backdrop:bg-black/40">
                  <h2 className="font-bold text-lg">Timely access by budget</h2>
                  <p className="mb-4">Flood {scenario.flood_severity} · Storm {scenario.storm_severity} · {accessThresholdMin} min</p>
                  {points.map(p => <div key={p.budget_inr} className="mb-4">
                    <div className="flex justify-between"><span>₹{p.budget_inr.toLocaleString('en-IN')} limit</span><strong>{p.accessibility_percent.toFixed(1)}%</strong></div>
                    <div className="my-1 rounded bg-gray-100"><div className="rounded bg-forest h-2" style={{width:p.accessibility_percent+'%'}} /></div>
                    <small>Modeled spend ₹{p.total_cost_inr.toLocaleString('en-IN')}</small>
                  </div>)}
                  <button className="rounded bg-forest text-white px-4 py-2" onClick={() => chart.current?.close()}>Close</button>
                </dialog>
              </>}
            </div>
          </ScenarioControls>

          <TwinMap
            before={plan && visible === plan.exact.simulation ? plan.no_action.simulation : undefined}
            mapData={mapData}
            networkData={networkData}
            baselineData={visible}
            indexes={indexes}
            loading={loading}
            error={error}
            isSyntheticDemo={isSyntheticDemo}
            layerVisibility={layerVisibility}
            selectedAsset={selectedAsset}
            mapResetNonce={mapResetNonce}
            onToggleLayer={toggleLayer}
            onSelectAsset={selectAsset}
            onResetBounds={requestMapReset}
            onRetry={() => {
              void loadDataset()
            }}
          />

          {inspectorOpen && (
            <AssetInspector
              selectedAsset={selectedAsset}
              indexes={indexes}
              baselineData={visible}
              onSelectAsset={selectAsset}
              onClose={() => setInspectorOpen(false)}
            />
          )}
        </div>

        <MetricsBar
          baselineData={visible}
          versionStatus={versionStatus}
          isSyntheticDemo={isSyntheticDemo}
        />
      </div>
    </MotionConfig>
  )
}
