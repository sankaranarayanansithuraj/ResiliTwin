const FOOTER_LINKS = [
  { label: 'Overview', href: '#overview' },
  { label: 'Methodology', href: '#methodology' },
  { label: 'Data Sources', href: '#data-sources' },
] as const

export function Footer() {
  const handleLinkClick = (
    event: React.MouseEvent<HTMLAnchorElement>,
    href: string,
  ) => {
    event.preventDefault()
    const target = document.querySelector(href)
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  return (
    <footer className="w-full border-t border-light-outline-variant bg-light-surface">
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 xl:px-page-margin py-gutter-xl flex flex-col md:flex-row md:items-center justify-between gap-gutter-lg">
        <div className="flex flex-col sm:flex-row sm:items-center gap-gutter-xs sm:gap-gutter-md">
          <span className="font-headline text-title-md text-light-on-surface">
            ResiliTwin
          </span>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            Climate Resilience &amp; Urban Infrastructure Digital Twin
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-lg sm:gap-gutter-xl">
          {FOOTER_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={(e) => handleLinkClick(e, item.href)}
              className="font-label text-label-sm text-light-on-surface-variant hover:text-light-primary transition-colors duration-state-change ease-state-change"
            >
              {item.label}
            </a>
          ))}
          <span className="font-label text-label-sm text-light-on-surface-variant">
            © 2026 ResiliTwin
          </span>
        </div>
      </div>
    </footer>
  )
}
