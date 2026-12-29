import Link from 'next/link'
import type { ReactNode } from 'react'

/** Shared furniture for the country and city panels. */

export function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt className="label">{label}</dt>
      <dd className="mt-1 font-mono text-lg tabular-nums text-ink">{value}</dd>
    </div>
  )
}

export function PanelSection({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <section className="mt-9">
      <h2 className="label label-ink">{title}</h2>
      <ul className="mt-3 border-t border-line">{children}</ul>
    </section>
  )
}

/** A row that navigates one level deeper. */
export function PanelRow({
  href,
  primary,
  secondary,
  active = false,
}: {
  href: string
  primary: string
  secondary?: string
  active?: boolean
}) {
  return (
    <li className="border-b border-line">
      <Link
        href={href}
        aria-current={active ? 'location' : undefined}
        className="group flex items-baseline justify-between gap-4 py-3"
      >
        <span className="font-display text-lg leading-tight text-ink transition-colors duration-500 group-hover:text-accent group-aria-[current=location]:text-accent">
          {primary}
        </span>
        {secondary ? <span className="label shrink-0">{secondary}</span> : null}
      </Link>
    </li>
  )
}
