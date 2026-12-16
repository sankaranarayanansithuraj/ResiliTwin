import { useState } from 'react'
import { Menu, X } from 'lucide-react'

interface NavbarProps {
  onOpenWorkspace: () => void
}

const NAV_LINKS = [
  { label: 'Overview', href: '#overview' },
  { label: 'Methodology', href: '#methodology' },
  { label: 'Data Sources', href: '#data-sources' },
] as const

export function Navbar({ onOpenWorkspace }: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const handleNavClick = (
    event: React.MouseEvent<HTMLAnchorElement>,
    href: string,
  ) => {
    event.preventDefault()
    setMobileMenuOpen(false)

    if (href === '#') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }

    const target = document.querySelector(href)
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  return (
    <header className="w-full border-b border-light-outline-variant bg-light-surface">
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 xl:px-page-margin py-4 lg:py-gutter-lg flex items-center justify-between gap-gutter-lg">
        <a
          href="#"
          onClick={(e) => handleNavClick(e, '#')}
          className="inline-flex items-center gap-gutter-sm text-light-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-light-primary"
        >
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="text-light-primary shrink-0"
          >
            <path
              d="M3 19C6.5 14 10 12 14 12C18 12 21.5 14 25 19"
              stroke="currentColor"
              strokeWidth="1.25"
              strokeOpacity="0.45"
            />
            <path
              d="M5 23C8 18.5 11 16.5 14 16.5C17 16.5 20 18.5 23 23"
              stroke="currentColor"
              strokeWidth="1.25"
              strokeOpacity="0.7"
            />
            <path
              d="M7 9.5L14 6L21 9.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M14 6V16.5"
              stroke="currentColor"
              strokeWidth="1.25"
              strokeDasharray="2 2"
            />
            <circle
              cx="7"
              cy="9.5"
              r="2"
              fill="#F8F9F6"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <circle cx="14" cy="6" r="2" fill="currentColor" />
            <circle
              cx="21"
              cy="9.5"
              r="2"
              fill="#F8F9F6"
              stroke="currentColor"
              strokeWidth="1.5"
            />
          </svg>
          <span className="font-headline text-title-lg font-semibold text-light-on-surface tracking-tight">
            ResiliTwin
          </span>
        </a>

        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-gutter-lg lg:gap-gutter-xl"
        >
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={(e) => handleNavClick(e, item.href)}
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-primary transition-colors duration-state-change ease-state-change"
            >
              {item.label}
            </a>
          ))}

          <button
            type="button"
            onClick={onOpenWorkspace}
            className="inline-flex items-center justify-center gap-gutter-sm bg-transparent text-light-primary px-gutter-lg py-2.5 rounded-sm border border-light-outline-variant hover:border-light-primary hover:bg-light-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary transition-colors duration-state-change ease-state-change"
          >
            <span className="font-label text-label-lg">Open Workspace</span>
          </button>
        </nav>

        <button
          type="button"
          aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileMenuOpen}
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          className="md:hidden inline-flex items-center justify-center p-2 rounded-sm border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-colors duration-state-change ease-state-change"
        >
          {mobileMenuOpen ? (
            <X className="w-5 h-5" aria-hidden="true" />
          ) : (
            <Menu className="w-5 h-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-light-outline-variant bg-light-surface px-5 sm:px-8 py-4 flex flex-col gap-3"
        >
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={(e) => handleNavClick(e, item.href)}
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-primary py-1.5 transition-colors duration-state-change ease-state-change"
            >
              {item.label}
            </a>
          ))}
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false)
              onOpenWorkspace()
            }}
            className="mt-1 inline-flex items-center justify-center bg-transparent text-light-primary px-gutter-lg py-2.5 rounded-sm border border-light-outline-variant hover:border-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change ease-state-change"
          >
            <span className="font-label text-label-lg">Open Workspace</span>
          </button>
        </nav>
      )}
    </header>
  )
}
