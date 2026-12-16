import { ChevronDown, ChevronUp, Map } from 'lucide-react'
import { useState } from 'react'

export function MapLegend() {
  const [open, setOpen] = useState(false)

  return (
    <div
      aria-label="Map legend"
      className="bg-light-surface-bright border border-light-outline-variant rounded-sm"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full px-2.5 py-1 flex items-center justify-between gap-2 font-label text-[11px] text-light-on-surface hover:text-light-primary transition-colors duration-state-change ease-state-change"
      >
        <span className="inline-flex items-center gap-1.5">
          <Map className="w-3.5 h-3.5 text-light-primary" aria-hidden="true" />
          <span>Legend</span>
        </span>
        {open ? (
          <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
        ) : (
          <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div className="px-2.5 pb-2 pt-1.5 border-t border-light-outline-variant flex flex-col gap-1.5 w-[264px] sm:w-[292px]">
          <div className="flex flex-col gap-1">
            <span className="font-label text-[10px] uppercase tracking-wider text-light-outline">
              Network &amp; Simulation
            </span>
            <div className="grid grid-cols-2 gap-x-2.5 gap-y-0.5 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-label text-light-on-surface-variant">
                <span className="w-3 h-1 bg-[#C9B896] inline-block" aria-hidden="true" />
                Major Arterial
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-light-on-surface-variant">
                <span className="w-3 h-0.5 bg-[#B8BFBB] inline-block" aria-hidden="true" />
                Local Street
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-light-on-surface-variant">
                <span className="w-2 h-2 rounded-full bg-[#C13F3F] inline-block" aria-hidden="true" />
                Direct Failure
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-light-on-surface-variant">
                <span className="w-2 h-2 rounded-full bg-[#D97706] inline-block" aria-hidden="true" />
                Cascading
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-light-on-surface-variant">
                <span className="w-3 h-1 bg-[#7139CE] inline-block" aria-hidden="true" />
                Restored
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-light-on-surface-variant">
                <span className="w-3 h-0.5 border-t-2 border-dashed border-[#B7791F] inline-block" aria-hidden="true" />
                Exposed (≥0.5)
              </span>
            </div>
          </div>

          <div className="pt-1 border-t border-light-outline-variant flex flex-col gap-1">
            <span className="font-label text-[10px] uppercase tracking-wider text-light-outline">
              Healthcare &amp; Infrastructure
            </span>
            <div className="grid grid-cols-2 gap-x-2.5 gap-y-0.5 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-label text-light-on-surface-variant">
                <span className="w-3.5 h-3.5 rounded-[3px] bg-[#176B56] text-white inline-flex items-center justify-center font-bold text-[10px] leading-none" aria-hidden="true">+</span>
                Emergency (OSM)
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-light-on-surface-variant">
                <span className="w-3.5 h-3.5 rounded-full bg-[#176B56] ring-1 ring-inset ring-white/80 text-white inline-flex items-center justify-center font-bold text-[10px] leading-none" aria-hidden="true">+</span>
                Emergency (Dir)
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-light-on-surface-variant">
                <span className="w-3.5 h-3.5 rounded-full border border-[#60716B] bg-[#F4F5F2] text-[#60716B] inline-flex items-center justify-center font-bold text-[10px] leading-none" aria-hidden="true">+</span>
                Reference-only
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-light-on-surface-variant">
                <span className="w-3 h-3 rounded-full border-2 border-[#176B56] bg-[#D5E6E0] inline-block" aria-hidden="true" />
                Drainage Pump
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-light-on-surface-variant">
                <span className="w-2.5 h-2.5 rotate-45 border-[1.5px] border-[#176B56] bg-[#FCFDFA] inline-block" aria-hidden="true" />
                Power Supply
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-light-on-surface-variant">
                <span className="w-2.5 h-2.5 rounded-full border-2 border-[#176B56] bg-[#FCFDFA] inline-block" aria-hidden="true" />
                Origin Zone
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-light-on-surface-variant">
                <span className="w-3 h-0.5 border-t-2 border-dashed border-[#564770] inline-block" aria-hidden="true" />
                Grid-Pump Link
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-light-on-surface-variant">
                <span className="w-3 h-2.5 rounded-full border border-dashed border-[#287FD3] bg-[#287FD3]/20 inline-block" aria-hidden="true" />
                400 m Stress
              </span>
            </div>
          </div>

          <div className="pt-1 border-t border-light-outline-variant flex flex-col gap-1">
            <span className="font-label text-[10px] uppercase tracking-wider text-light-outline">
              Healthcare Routes
            </span>
            <div className="grid grid-cols-2 gap-x-2.5 gap-y-0.5 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-label text-light-on-surface-variant">
                <span className="w-3 h-0.5 border-t-2 border-dashed border-[#3B6E8C] inline-block" aria-hidden="true" />
                Normal Baseline
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-light-on-surface-variant">
                <span className="w-3 h-1 bg-[#00877D] inline-block" aria-hidden="true" />
                Timely Access
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-light-on-surface-variant">
                <span className="w-3 h-1 bg-[#D97706] inline-block" aria-hidden="true" />
                Delayed Access
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-light-on-surface-variant">
                <span className="w-3 h-1 bg-[#7139CE] inline-block" aria-hidden="true" />
                Restored Route
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-light-on-surface-variant">
                <span className="w-3 h-0.5 border-t-2 border-dashed border-[#5B7B8C] inline-block" aria-hidden="true" />
                Baseline Ref (Blocked)
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-light-on-surface-variant">
                <span className="w-3 h-3 rounded-full bg-[#C13F3F] text-white inline-flex items-center justify-center font-bold text-[8px] leading-none" aria-hidden="true">×</span>
                Disconnected Origin
              </span>
            </div>
          </div>

          <div className="pt-1 border-t border-light-outline-variant flex flex-col gap-1">
            <span className="font-label text-[10px] uppercase tracking-wider text-light-outline">
              Basemap Context
            </span>
            <div className="grid grid-cols-2 gap-x-2.5 gap-y-0.5 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-label text-light-on-surface-variant">
                <span className="w-3 h-2 border border-[#85B6C9] bg-[#B4D7E5] inline-block" aria-hidden="true" />
                Water &amp; Lakes
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-light-on-surface-variant">
                <span className="w-3 h-2 border border-[#B8D2B4] bg-[#D1E4CE] inline-block" aria-hidden="true" />
                Parks &amp; Green
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-light-on-surface-variant">
                <span className="w-3 h-2 border border-[#D2CFC8] bg-[#E8E6E1] inline-block" aria-hidden="true" />
                Buildings
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-light-on-surface-variant">
                <span className="w-3 h-0.5 border-t border-dashed border-[#60716B] inline-block" aria-hidden="true" />
                Study Boundary
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
