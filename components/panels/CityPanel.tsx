import { Breadcrumb, PanelShell } from '@/components/panels/PanelShell'
import { PanelRow, PanelSection, Stat } from '@/components/panels/primitives'
import { locationMapHref } from '@/lib/data'
import { getMediaByCity, getTripsByCity } from '@/lib/db/queries'
import { formatDateRange } from '@/lib/format'
import type { City, Country, Location } from '@/lib/types/travel'

export async function CityPanel({
  city,
  country,
  cityHref,
  locations,
  selected,
}: {
  city: City
  country: Country
  cityHref: string
  locations: Location[]
  selected?: Location
}) {
  const [trips, items] = await Promise.all([
    getTripsByCity(city.id),
    getMediaByCity(city.id),
  ])
  const photographs = items.length

  return (
    <PanelShell>
      <Breadcrumb
        trail={[
          { label: '世界', href: '/' },
          { label: country.name, href: `/country/${country.slug}` },
          { label: city.name, href: selected ? cityHref : undefined },
          ...(selected ? [{ label: selected.name }] : []),
        ]}
      />

      <h1 className="mt-6 font-display text-4xl leading-none text-ink">
        {city.nameLocal || city.name}
      </h1>
      <p className="mt-2 text-sm text-ink-muted">
        {city.name} · {country.name}
      </p>

      <dl className="mt-8 flex flex-wrap gap-x-10 gap-y-5 border-y border-line py-5">
        <Stat label="行程" value={trips.length} />
        <Stat label="地点" value={locations.length} />
        <Stat label="影像" value={photographs} />
      </dl>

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

      <PanelSection title="地点">
        {locations.map((location) => (
          <PanelRow
            key={location.id}
            href={locationMapHref(cityHref, location.slug)}
            active={location.id === selected?.id}
            primary={location.nameLocal || location.name}
            secondary={location.nameLocal ? location.name : undefined}
          />
        ))}
      </PanelSection>
    </PanelShell>
  )
}
