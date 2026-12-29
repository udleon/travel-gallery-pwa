import { Breadcrumb, PanelShell } from '@/components/panels/PanelShell'
import { PanelRow, PanelSection, Stat } from '@/components/panels/primitives'
import {
  getCitiesByCountry,
  getMediaByCountry,
  getTripsByCountry,
  yearsForCity,
} from '@/lib/db/queries'
import { formatDateRange } from '@/lib/format'
import type { Country } from '@/lib/types/travel'

export async function CountryPanel({ country }: { country: Country }) {
  const [cities, trips, items] = await Promise.all([
    getCitiesByCountry(country.id),
    getTripsByCountry(country.id),
    getMediaByCountry(country.id),
  ])
  const photographs = items.length

  // One lookup per city rather than per row: the panel shows at most a handful.
  const cityYears = await Promise.all(cities.map((city) => yearsForCity(city.id)))

  return (
    <PanelShell>
      <Breadcrumb trail={[{ label: '世界', href: '/' }, { label: country.name }]} />

      <h1 className="mt-6 font-display text-4xl leading-none text-ink">
        {country.nameLocal || country.name}
      </h1>
      <p className="mt-2 text-sm text-ink-muted">{country.name}</p>

      <p className="mt-6 max-w-sm text-sm leading-relaxed text-ink-muted">
        {country.summary}
      </p>

      <dl className="mt-8 flex flex-wrap gap-x-10 gap-y-5 border-y border-line py-5">
        <Stat label="地区" value={cities.length} />
        <Stat label="行程" value={trips.length} />
        <Stat label="影像" value={photographs} />
      </dl>

      <PanelSection title="地区">
        {cities.map((city, index) => (
          <PanelRow
            key={city.id}
            href={`/country/${country.slug}/${city.slug}`}
            primary={city.nameLocal || city.name}
            secondary={cityYears[index]}
          />
        ))}
      </PanelSection>

      <PanelSection title="行程">
        {trips.map((trip) => (
          <PanelRow
            key={trip.id}
            href={`/trip/${trip.slug}`}
            primary={trip.title}
            secondary={formatDateRange(trip.startDate, trip.endDate)}
          />
        ))}
      </PanelSection>
    </PanelShell>
  )
}
