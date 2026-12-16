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
          />

          <TwinMap
            mapData={mapData}
            networkData={networkData}
            baselineData={baselineData}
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
              baselineData={baselineData}
              onSelectAsset={selectAsset}
              onClose={() => setInspectorOpen(false)}
            />
          )}
        </div>

        <MetricsBar
          baselineData={baselineData}
          versionStatus={versionStatus}
          isSyntheticDemo={isSyntheticDemo}
        />
      </div>
    </MotionConfig>
  )
}
