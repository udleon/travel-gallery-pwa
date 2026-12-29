import Link from 'next/link'
import { AlbumPanel } from '@/components/panels/AlbumPanel'
import {
  getCitiesByTrip,
  getCountryOfTrip,
  getLocationsByCity,
  getMediaByTrip,
} from '@/lib/db/queries'
import { formatDateRange } from '@/lib/format'
import type { Trip } from '@/lib/types/travel'

/**
 * The gallery view.
 *
 * A column over the map rather than a full-screen page: the map stays visible
 * to the right with the trip's route drawn on it, so the photographs and the
 * places they were taken are on screen at the same time. On mobile it becomes a
 * bottom sheet with a strip of map still showing above it.
 */
export async function TripPanel({ trip }: { trip: Trip }) {
  const [cities, country, items] = await Promise.all([
    getCitiesByTrip(trip.id),
    getCountryOfTrip(trip.id),
    getMediaByTrip(trip.id),
  ])

  /*
   * Place names are resolved from one lookup per city rather than one per
   * photograph — a trip is a handful of cities and dozens of frames.
   */
  const placeLists = await Promise.all(cities.map((city) => getLocationsByCity(city.id)))
  const placeById = new Map(placeLists.flat().map((place) => [place.id, place.name]))

  const countryHref = country ? `/country/${country.slug}` : '/'
  const backHref = country && cities.length === 1
    ? `${countryHref}/${cities[0].slug}`
    : countryHref

  return (
    <AlbumPanel
      key={trip.id}
      title={trip.title}
      backHref={backHref}
      items={items}
      placeById={placeById}
      details={
        <details className="shrink-0">
          <summary className="flex min-h-11 cursor-pointer list-none items-center whitespace-nowrap rounded-full px-2 text-xs text-ink-muted transition-colors hover:bg-white/10 hover:text-ink [&::-webkit-details-marker]:hidden">
            旅程信息
          </summary>
          <div className="absolute inset-x-0 top-full mt-2 ml-auto max-h-[min(36dvh,16rem)] max-w-sm overflow-y-auto rounded-lg border border-line bg-canvas px-4 py-3 text-sm shadow-2xl">
            <p className="text-ink-muted">{formatDateRange(trip.startDate, trip.endDate)}</p>
            {trip.summary && <p className="mt-2 leading-relaxed text-ink">{trip.summary}</p>}
            {cities.length > 0 && (
              <ol className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-3">
                {cities.map((city, index) => (
                  <li key={city.id} className="flex items-center gap-3">
                    {index > 0 && <span aria-hidden="true" className="text-ink-muted">→</span>}
                    <Link
                      href={country ? `${countryHref}/${city.slug}` : '/'}
                      className="text-ink transition-colors hover:text-accent"
                    >
                      {city.name}
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </details>
      }
    />
  )
}
