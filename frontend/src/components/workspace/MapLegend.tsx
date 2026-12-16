export function MapLegend() {
  return (
    <div
      aria-label="Map legend"
      className="bg-light-surface-bright border border-light-outline-variant rounded-sm px-3 py-2 flex flex-col gap-2 max-w-[340px]"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-on-surface-variant">
          <span
            className="w-2.5 h-2.5 rounded-full bg-[#176B56] inline-block"
            aria-hidden="true"
          />
          Operational
        </span>
        <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-on-surface-variant">
          <span
            className="w-2.5 h-2.5 rounded-full bg-[#C13F3F] inline-block"
            aria-hidden="true"
          />
          Direct failure
        </span>
        <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-on-surface-variant">
          <span
            className="w-2.5 h-2.5 rounded-full bg-[#D97706] inline-block"
            aria-hidden="true"
          />
          Cascading
        </span>
        <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-on-surface-variant">
          <span
            className="w-2.5 h-2.5 rounded-full bg-[#757875] inline-block"
            aria-hidden="true"
          />
          Unavailable
        </span>
      </div>

      <div className="pt-1.5 border-t border-light-outline-variant flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-on-surface-variant">
          <span
            className="w-3.5 h-0.5 bg-[#176B56] inline-block"
            aria-hidden="true"
          />
          Road
        </span>
        <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-on-surface-variant">
          <span
            className="w-2.5 h-2.5 rounded-full border-2 border-[#103D35] bg-[#E3F5EF] inline-block"
            aria-hidden="true"
          />
          Zone
        </span>
        <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-on-surface-variant">
          <span
            className="w-3 h-3 rounded-full border-2 border-[#FCFDFA] bg-[#103D35] ring-1 ring-[#103D35] inline-block"
            aria-hidden="true"
          />
          Facility
        </span>
        <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-on-surface-variant">
          <span
            className="w-2.5 h-2.5 rounded-sm border border-[#08372F] bg-[#D5E6E0] inline-block"
            aria-hidden="true"
          />
          Pump
        </span>
      </div>
    </div>
  )
}
