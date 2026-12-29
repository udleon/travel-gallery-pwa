import Link from 'next/link'
import type { ReactNode } from 'react'

/**
 * The content layer for the country and city views.
 *
 * On desktop it floats at the lower left over the map; on mobile it becomes a
 * bottom sheet. Deliberately not a card: no rounding, no drop shadow, a hairline
 * border and a little blur, so the map still reads through it.
 */
export function PanelShell({ children }: { children: ReactNode }) {
  return (
    <section className="pointer-events-none fixed inset-x-0 bottom-0 z-20 md:inset-x-auto md:bottom-10 md:left-10 md:w-[26rem]">
      <div className="anim-drill pointer-events-auto max-h-[62vh] overflow-y-auto border-t border-line bg-surface px-6 py-7 backdrop-blur-xl md:max-h-[74vh] md:border md:px-8 md:py-9">
        {children}
      </div>
    </section>
  )
}

/** `World / Japan / Kyoto` — every crumb but the last is a link. */
export function Breadcrumb({
  trail,
}: {
  trail: { label: string; href?: string }[]
}) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {trail.map((crumb, index) => (
          <li key={`${crumb.label}-${index}`} className="flex items-center gap-2">
            {index > 0 && <span className="label text-ink-faint">/</span>}
            {crumb.href ? (
              <Link
                className="label transition-colors duration-500 hover:text-ink"
                href={crumb.href}
              >
                {crumb.label}
              </Link>
            ) : (
              <span className="label label-ink" aria-current="page">
                {crumb.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}
