import Link from 'next/link'
import { connection } from 'next/server'
import { getArchiveStats } from '@/lib/db/queries'

/**
 * The masthead. Fixed, pointer-transparent except for the wordmark, so the map
 * stays draggable everywhere except where there is something to click.
 */
export async function SiteHeader() {
  /*
   * The header is part of every route, including the generated 404. Reading
   * archive counts during prerendering would make `next build` open the
   * database. Stop at the request boundary instead: the build has no archive
   * data and must not need it.
   */
  await connection()
  const stats = await getArchiveStats()

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-start justify-between gap-6 p-6 md:p-10">
      <Link
        href="/"
        className="pointer-events-auto group inline-block"
        aria-label="My Journey — back to the world map"
      >
        <span className="block font-display text-base uppercase leading-none tracking-[0.26em] text-ink transition-colors duration-500 group-hover:text-accent md:text-lg">
          My Journey
        </span>
        <span className="label mt-2 block">A personal travel archive</span>
      </Link>

      {/* The counts are the first thing to go on a phone: at 390px the line
          wraps and collides with the wordmark. */}
      <p className="label label-ink pt-1 text-right">
        {stats.yearFrom} — {stats.yearTo}
        <span className="mt-2 hidden text-ink-faint sm:block">
          {stats.countries} countries · {stats.trips} trips
        </span>
      </p>
    </header>
  )
}
