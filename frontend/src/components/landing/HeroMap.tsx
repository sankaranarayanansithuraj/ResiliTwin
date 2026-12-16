import { motion } from 'motion/react'

export function HeroMap() {
  return (
    <motion.figure
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, delay: 0.08, ease: [0.2, 0, 0, 1] }}
      className="w-full flex flex-col"
    >
      <div className="relative w-full border-y border-light-outline-variant bg-light-surface-bright overflow-hidden">
        <img
          src="/images/hero-map.svg"
          alt="Cartographic visualization inspired by Bengaluru's Bellandur Lake basin showing topographic contours, road hierarchy, water textures, building footprints, simulated flood zones, and illustrative infrastructure markers."
          className="w-full max-h-[540px] xl:max-h-[760px] aspect-[16/9] object-cover block"
        />

        {/* Cartographic SVG Overlay: Contours, Water Texture, Road Hierarchy, Flood Zones & Annotations */}
        <svg
          viewBox="0 0 1440 810"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          <defs>
            <pattern
              id="flood-hatch"
              width="8"
              height="8"
              patternTransform="rotate(45 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="8"
                stroke="#103D35"
                strokeWidth="1"
                strokeOpacity="0.32"
              />
            </pattern>
            <pattern
              id="water-ripples"
              width="32"
              height="12"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M0 6 Q8 3 16 6 T32 6"
                stroke="#103D35"
                strokeWidth="0.75"
                strokeOpacity="0.16"
                fill="none"
              />
            </pattern>
          </defs>

          {/* Subtle Topographic Contour Overlay */}
          <path
            d="M40 180 C240 150, 380 230, 560 190 C740 150, 920 110, 1180 165"
            stroke="#3A4A46"
            strokeWidth="0.75"
            strokeOpacity="0.24"
          />
          <path
            d="M60 225 C250 195, 400 265, 580 225 C760 185, 950 150, 1210 205"
            stroke="#3A4A46"
            strokeWidth="0.75"
            strokeOpacity="0.18"
          />
          <path
            d="M180 680 C410 640, 620 695, 840 650 C1040 610, 1210 645, 1380 610"
            stroke="#3A4A46"
            strokeWidth="0.75"
            strokeOpacity="0.22"
          />

          {/* Simulated Flood Zones (Bellandur inflow & Varthur outflow) */}
          <path
            d="M525 460 C555 430, 625 415, 680 435 C725 450, 755 500, 720 535 C675 565, 575 560, 535 515 Z"
            fill="url(#flood-hatch)"
            stroke="#103D35"
            strokeWidth="1.25"
            strokeDasharray="4 3"
            strokeOpacity="0.75"
          />
          <path
            d="M845 310 C895 275, 965 260, 1020 290 C1050 315, 1045 365, 995 390 C940 415, 865 395, 845 350 Z"
            fill="url(#water-ripples)"
            stroke="#103D35"
            strokeWidth="1.25"
            strokeDasharray="4 3"
            strokeOpacity="0.75"
          />

          {/* Road Hierarchy: Primary Arterial & Secondary Collector Links */}
          <path
            d="M160 555 L460 485 L645 455 L895 435 L1220 380"
            stroke="#FCFDFA"
            strokeWidth="4.5"
            strokeOpacity="0.75"
          />
          <path
            d="M160 555 L460 485 L645 455 L895 435 L1220 380"
            stroke="#103D35"
            strokeWidth="2.25"
            strokeOpacity="0.9"
          />
          <path
            d="M645 455 L615 320 L585 175"
            stroke="#653C30"
            strokeWidth="2"
            strokeDasharray="6 4"
            strokeOpacity="0.9"
          />
          <path
            d="M895 435 L955 570 L1035 695"
            stroke="#3A4A46"
            strokeWidth="1.5"
            strokeOpacity="0.75"
          />
          <path
            d="M460 485 L425 370 L395 270"
            stroke="#3A4A46"
            strokeWidth="1.25"
            strokeOpacity="0.6"
          />

          {/* Muted Building Footprint Highlights */}
          <rect
            x="408"
            y="442"
            width="16"
            height="10"
            fill="#454745"
            fillOpacity="0.28"
            stroke="#454745"
            strokeWidth="0.75"
          />
          <rect
            x="430"
            y="448"
            width="12"
            height="14"
            fill="#454745"
            fillOpacity="0.28"
            stroke="#454745"
            strokeWidth="0.75"
          />
          <rect
            x="1082"
            y="362"
            width="18"
            height="12"
            fill="#454745"
            fillOpacity="0.28"
            stroke="#454745"
            strokeWidth="0.75"
          />

          {/* Infrastructure Marker 1: Substation (Inundation Exposure) */}
          <g transform="translate(645, 455)">
            <rect
              x="-11"
              y="-11"
              width="22"
              height="22"
              rx="2"
              fill="#FCFDFA"
              stroke="#653C30"
              strokeWidth="1.5"
            />
            <path d="M1 -6 L-4 1 H0 L-1 6 L4 -1 H0 L1 -6 Z" fill="#653C30" />
          </g>

          {/* Infrastructure Marker 2: Stormwater Pump Station */}
          <g transform="translate(880, 355)">
            <circle
              cx="0"
              cy="0"
              r="11"
              fill="#FCFDFA"
              stroke="#103D35"
              strokeWidth="1.5"
            />
            <circle cx="0" cy="0" r="4" fill="#103D35" />
          </g>

          {/* Healthcare Marker 1: Regional Hospital */}
          <g transform="translate(460, 485)">
            <rect
              x="-12"
              y="-12"
              width="24"
              height="24"
              rx="2"
              fill="#103D35"
              stroke="#FCFDFA"
              strokeWidth="1.5"
            />
            <path
              d="M0 -5.5 V5.5 M-5.5 0 H5.5"
              stroke="#FFFFFF"
              strokeWidth="1.75"
              strokeLinecap="square"
            />
          </g>

          {/* Healthcare Marker 2: Community Clinic */}
          <g transform="translate(1130, 395)">
            <rect
              x="-12"
              y="-12"
              width="24"
              height="24"
              rx="2"
              fill="#103D35"
              stroke="#FCFDFA"
              strokeWidth="1.5"
            />
            <path
              d="M0 -5.5 V5.5 M-5.5 0 H5.5"
              stroke="#FFFFFF"
              strokeWidth="1.75"
              strokeLinecap="square"
            />
          </g>

          {/* Illustrative Cartographic Annotations & Leader Lines */}
          <g>
            <line
              x1="645"
              y1="444"
              x2="645"
              y2="404"
              stroke="#653C30"
              strokeWidth="1"
            />
            <rect
              x="572"
              y="382"
              width="146"
              height="22"
              rx="2"
              fill="#FCFDFA"
              stroke="#C5C7C4"
              strokeWidth="1"
            />
            <text
              x="645"
              y="397"
              textAnchor="middle"
              fill="#191C1B"
              fontFamily="Inter, sans-serif"
              fontSize="11"
              fontWeight="500"
            >
              Substation (Illustrative)
            </text>
          </g>

          <g>
            <line
              x1="460"
              y1="497"
              x2="460"
              y2="538"
              stroke="#103D35"
              strokeWidth="1"
            />
            <rect
              x="382"
              y="538"
              width="156"
              height="22"
              rx="2"
              fill="#FCFDFA"
              stroke="#C5C7C4"
              strokeWidth="1"
            />
            <text
              x="460"
              y="553"
              textAnchor="middle"
              fill="#191C1B"
              fontFamily="Inter, sans-serif"
              fontSize="11"
              fontWeight="500"
            >
              Regional Clinic (Illustrative)
            </text>
          </g>

          <g>
            <rect
              x="735"
              y="256"
              width="178"
              height="22"
              rx="2"
              fill="#FCFDFA"
              stroke="#C5C7C4"
              strokeWidth="1"
            />
            <text
              x="824"
              y="271"
              textAnchor="middle"
              fill="#103D35"
              fontFamily="Inter, sans-serif"
              fontSize="11"
              fontWeight="500"
            >
              Bellandur Basin (Illustrative)
            </text>
          </g>
        </svg>

        {/* Top-Left North Indicator & Basin Context */}
        <div className="hidden sm:flex absolute top-4 left-4 lg:top-6 lg:left-6 bg-light-surface-bright border border-light-outline-variant rounded-sm px-gutter-md py-gutter-sm items-center gap-gutter-md">
          <div
            className="flex items-center gap-gutter-xs pr-gutter-md border-r border-light-outline-variant"
            aria-label="North indicator"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
              className="text-light-primary"
            >
              <path
                d="M8 2L11 12L8 9.5L5 12L8 2Z"
                stroke="currentColor"
                strokeWidth="1.25"
                strokeLinejoin="round"
                fill="currentColor"
                fillOpacity="0.15"
              />
            </svg>
            <span className="font-label text-label-sm font-semibold text-light-on-surface">
              N
            </span>
          </div>
          <span className="font-label text-label-sm text-light-on-surface">
            Bellandur Catchment — Illustrative Scenario Overlay
          </span>
        </div>

        {/* Bottom-Left Architectural Scale Bar */}
        <div className="hidden lg:flex absolute bottom-6 left-6 bg-light-surface-bright border border-light-outline-variant rounded-sm px-gutter-md py-gutter-sm items-center gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <div className="flex items-center w-24 h-1.5 border border-light-on-surface">
              <span className="w-1/2 h-full bg-light-on-surface inline-block" />
              <span className="w-1/2 h-full bg-light-surface-bright inline-block" />
            </div>
            <div className="flex justify-between w-24 font-label text-label-sm text-light-on-surface-variant tabular-nums">
              <span>0</span>
              <span>0.5</span>
              <span>1.0 km</span>
            </div>
          </div>
          <span className="font-label text-label-sm text-light-on-surface-variant border-l border-light-outline-variant pl-gutter-md">
            Illustrative Scale
          </span>
        </div>

        {/* Bottom-Right Compact Map Legend */}
        <div className="hidden lg:flex absolute bottom-6 right-6 bg-light-surface-bright border border-light-outline-variant rounded-sm px-gutter-md py-gutter-sm items-center gap-gutter-md">
          <span className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-light-on-surface-variant">
            <span
              className="w-3 h-3 border border-light-primary bg-light-primary-container inline-block"
              aria-hidden="true"
            />
            Flood Extent
          </span>
          <span className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-light-on-surface-variant">
            <span
              className="w-3 h-0.5 bg-light-primary inline-block"
              aria-hidden="true"
            />
            Arterial Road
          </span>
          <span className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-light-on-surface-variant">
            <span
              className="w-3 h-0.5 border-t-2 border-dashed border-light-tertiary inline-block"
              aria-hidden="true"
            />
            Severed Link
          </span>
          <span className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-light-on-surface-variant">
            <span
              className="w-3.5 h-3.5 bg-light-primary text-light-on-primary inline-flex items-center justify-center font-bold text-label-sm leading-none"
              aria-hidden="true"
            >
              +
            </span>
            Healthcare
          </span>
          <span className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-light-on-surface-variant">
            <span
              className="w-2.5 h-2.5 border border-light-tertiary bg-light-surface-bright inline-block"
              aria-hidden="true"
            />
            Substation
          </span>
        </div>
      </div>

      <figcaption className="max-w-[1440px] w-full mx-auto px-5 sm:px-8 lg:px-12 xl:px-page-margin pt-gutter-sm flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm sm:gap-gutter-lg">
        <span className="font-body text-body-sm text-light-on-surface-variant">
          Illustrative Cartographic View — Inspired by Bengaluru&apos;s Bellandur Lake basin. Labels and infrastructure markers are illustrative until verified field layers are loaded.
        </span>
        <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums shrink-0">
          12.9279° N, 77.6762° E
        </span>
      </figcaption>
    </motion.figure>
  )
}
