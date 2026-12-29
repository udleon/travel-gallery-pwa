import { getLandmarksByCity, getRoadsByCity } from '@/lib/data/map'
import {
  getCitiesByCountry,
  getCitiesByTrip,
  getCountries,
  getCountryById,
  getLocationsByCity,
} from '@/lib/db/queries'
import type { Location, MapMarker } from '@/lib/types/travel'

/**
 * The map scene layer: turning archive records into things to draw.
 *
 * It sits deliberately *above* the query layer rather than beside it. The
 * database knows about countries, cities, trips and places; it knows nothing
 * about markers, routes or bounding boxes. Everything here combines a query
 * result with the map presentation data in `lib/data/map`, which stays static
 * on purpose — a street is part of the drawing of a city, not an archive record.
 *
 * Server-side only, like the queries it calls.
 */

/** Country dots are exclusive to the world map. */
export async function getCountryMarkers(): Promise<MapMarker[]> {
  const all = await getCountries()

  return all.map((country) => ({
    id: country.id,
    label: country.nameLocal || country.name,
    lat: country.lat,
    lng: country.lng,
    href: `/country/${country.slug}`,
    kind: 'country' as const,
    showLabel: true,
  }))
}

export async function getCityMarkers(
  countryId: string,
  activeCityId?: string,
): Promise<MapMarker[]> {
  const [country, cities] = await Promise.all([
    getCountryById(countryId),
    getCitiesByCountry(countryId),
  ])

  return cities.map((city) => ({
    id: city.id,
    label: city.nameLocal || city.name,
    lat: city.lat,
    lng: city.lng,
    href: `/country/${country?.slug ?? ''}/${city.slug}`,
    kind: 'city' as const,
    showLabel: true,
    active: city.id === activeCityId,
  }))
}

/** Keep only the route's cities on the trip map. */
export async function getTripMarkers(tripId: string): Promise<MapMarker[]> {
  const [cities, countries] = await Promise.all([getCitiesByTrip(tripId), getCountries()])
  const slugById = new Map(countries.map((country) => [country.id, country.slug]))

  return cities.map((city) => ({
    id: city.id,
    label: city.nameLocal || city.name,
    lat: city.lat,
    lng: city.lng,
    href: `/country/${slugById.get(city.countryId) ?? ''}/${city.slug}`,
    kind: 'city' as const,
    showLabel: true,
    active: true,
  }))
}

/**
 * The places in a city that you actually went to — the most important layer on
 * a city map, and the only one drawn in the accent colour.
 */
export function locationMapHref(cityHref: string, slug: string): string {
  return `${cityHref}?place=${encodeURIComponent(slug)}`
}

export function getTravelLocationMarkers(
  places: Location[],
  cityHref: string,
  selectedId?: string,
): MapMarker[] {
  const markers: MapMarker[] = places.map((location) => ({
    id: `travel-${location.id}`,
    label: location.nameLocal || location.name,
    lat: location.lat,
    lng: location.lng,
    href: locationMapHref(cityHref, location.slug),
    kind: 'location' as const,
    showLabel: true,
    active: location.id === selectedId,
  }))

  // The selected place gets the first claim on space for its map label.
  return markers.sort((left, right) => Number(Boolean(right.active)) - Number(Boolean(left.active)))
}

/**
 * Notable places you may not have photographed.
 *
 * `getLandmarksByCity` drops any landmark standing where one of your own
 * locations already is, so the map never labels the same spot twice and never
 * demotes somewhere you have been.
 */
export async function getLandmarkMarkers(cityId: string): Promise<MapMarker[]> {
  const visited = await getLocationsByCity(cityId)

  return getLandmarksByCity(cityId, visited).map((landmark) => ({
    id: landmark.id,
    label: landmark.name,
    lat: landmark.lat,
    lng: landmark.lng,
    kind: 'landmark' as const,
    showLabel: true,
  }))
}

/**
 * What the city map should frame: the streets, the landmarks, and the places
 * you went. Fitting these is what makes the city page a map *of that city*,
 * rather than a fixed zoom that crops one city and drowns another.
 *
 * Rivers are deliberately excluded — they run far past the city, and fitting to
 * them would pull the view out to sea.
 */
export async function getCityBounds(cityId: string): Promise<[number, number][]> {
  const places = await getLocationsByCity(cityId)

  return [
    ...places.map((location) => [location.lng, location.lat] as [number, number]),
    ...getLandmarksByCity(cityId).map(
      (landmark) => [landmark.lng, landmark.lat] as [number, number],
    ),
    ...getRoadsByCity(cityId).flatMap((road) => road.path),
  ]
}

/** Ordered route points for a trip, in travel order. */
export async function getTripRoute(tripId: string): Promise<[number, number][]> {
  const tripCityList = await getCitiesByTrip(tripId)

  return tripCityList.map((city) => [city.lng, city.lat] as [number, number])
}
