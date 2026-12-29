import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { MapLocationPreview } from '@/components/map/MapLocationPreview'
import { MapScene } from '@/components/map/MapScene'
import { AlbumPanel } from '@/components/panels/AlbumPanel'
import { CityPanel } from '@/components/panels/CityPanel'
import {
  getCityBounds,
  getLandmarkMarkers,
  getTravelLocationMarkers,
  locationMapHref,
} from '@/lib/data'
import { getRoadsByCity, getWaterByCity } from '@/lib/data/map'
import { getCityBySlug, getCountryBySlug, getLocationsByCity, getMediaByLocation } from '@/lib/db/queries'
import type { MapCamera } from '@/lib/types/travel'

/** Fallback for a city with no map sketch of its own yet. */
const CITY_ZOOM = 12.4

/** Close enough to read the street grid, wide enough to hold the whole city. */
const CITY_MAX_ZOOM = 13
const POI_ZOOM = 14

export async function generateMetadata({
  params,
}: PageProps<'/country/[country]/[city]'>): Promise<Metadata> {
  const { country: countrySlug, city: citySlug } = await params
  const city = await getCityBySlug(countrySlug, citySlug)
  return city ? { title: `${city.name} ${city.nameLocal}` } : {}
}

export default async function CityPage({
  params,
  searchParams,
}: PageProps<'/country/[country]/[city]'>) {
  const [{ country: countrySlug, city: citySlug }, { place, view }] = await Promise.all([
    params,
    searchParams,
  ])

  const [country, city] = await Promise.all([
    getCountryBySlug(countrySlug),
    getCityBySlug(countrySlug, citySlug),
  ])
  if (!country || !city) notFound()

  const [bounds, locations, landmarkMarkers] = await Promise.all([
    getCityBounds(city.id),
    getLocationsByCity(city.id),
    getLandmarkMarkers(city.id),
  ])

  const cityHref = `/country/${country.slug}/${city.slug}`
  const selected = locations.find((location) => location.slug === place)
  const placeHref = selected ? locationMapHref(cityHref, selected.slug) : cityHref
  const items = selected ? await getMediaByLocation(selected.id) : []
  const archiveItems = items.filter((item) => !item.isPlaceholder)
  const isDemo = archiveItems.length === 0 && items.length > 0
  const album = isDemo ? items : archiveItems
  const cover = album.find((item) => item.kind === 'photo') ?? album[0]
  const showAlbum = selected && view === 'photos'
  const placeName = selected?.nameLocal || selected?.name || ''
  const locationMarkers = getTravelLocationMarkers(locations, cityHref, selected?.id)
  const camera: MapCamera = selected
    ? { center: [selected.lng, selected.lat], zoom: POI_ZOOM, inset: showAlbum ? 'column' : 'panel' }
    : bounds.length > 1
      ? { bounds, inset: 'panel', maxZoom: CITY_MAX_ZOOM }
      : { center: bounds[0] ?? [city.lng, city.lat], zoom: CITY_ZOOM, inset: 'panel' }

  return (
    <>
      <MapScene
        parent={showAlbum ? undefined : selected
          ? { href: cityHref, label: city.nameLocal || city.name, dismissPlace: true }
          : { href: `/country/${country.slug}`, label: country.nameLocal || country.name }}
        camera={camera}
        cityDetail={city.id}
        // Listed most important first: labels are placed in this order, so the
        // places you have been claim their space before landmarks give way.
        markers={[...locationMarkers, ...landmarkMarkers]}
        roads={getRoadsByCity(city.id)}
        water={getWaterByCity(city.id)}
      />
      {showAlbum ? (
        <AlbumPanel
          key={selected.id}
          title={placeName}
          subtitle={isDemo ? '示例影像' : city.nameLocal || city.name}
          backHref={placeHref}
          label="地点相册"
          items={album}
          placeById={new Map([[selected.id, placeName]])}
          initialPhotoId={cover?.id}
        />
      ) : (
        <>
          <CityPanel
            city={city}
            country={country}
            cityHref={cityHref}
            locations={locations}
            selected={selected}
          />
          {selected && (
            <MapLocationPreview
              lng={selected.lng}
              lat={selected.lat}
              name={placeName}
              album={cover ? {
                href: placeHref + '&view=photos',
                thumbnail: cover.thumbnail,
                caption: isDemo ? '示例影像 · 查看 →' : '查看相册 →',
              } : undefined}
            />
          )}
        </>
      )}
    </>
  )
}
