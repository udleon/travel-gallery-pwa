import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { MapScene } from '@/components/map/MapScene'
import { TripPanel } from '@/components/panels/TripPanel'
import { getTripMarkers, getTripRoute } from '@/lib/data'
import { getRoadsByCity, getWaterByCity } from '@/lib/data/map'
import { getCitiesByTrip, getTripBySlug } from '@/lib/db/queries'
import { WORLD_CAMERA } from '@/lib/map/style'
import type { MapCamera } from '@/lib/types/travel'

export async function generateMetadata({
  params,
}: PageProps<'/trip/[trip]'>): Promise<Metadata> {
  const { trip: slug } = await params
  const trip = await getTripBySlug(slug)
  return trip ? { title: trip.title } : {}
}

export default async function TripPage({ params }: PageProps<'/trip/[trip]'>) {
  const { trip: slug } = await params
  const trip = await getTripBySlug(slug)
  if (!trip) notFound()

  const [route, cities, markers] = await Promise.all([
    getTripRoute(trip.id),
    getCitiesByTrip(trip.id),
    getTripMarkers(trip.id),
  ])
  const first = cities[0]

  // Multi-city trips fit the whole route; a single-city trip just flies there.
  const camera: MapCamera =
    route.length > 1
      ? { bounds: route, inset: 'column' }
      : first
        ? { center: [first.lng, first.lat], zoom: 9, inset: 'column' }
        : { center: WORLD_CAMERA.center, overview: true }

  return (
    <>
      <MapScene
        camera={camera}
        markers={markers}
        route={route}
        cityDetail={first?.id}
        roads={cities.flatMap((city) => getRoadsByCity(city.id))}
        water={cities.flatMap((city) => getWaterByCity(city.id))}
      />
      <TripPanel trip={trip} />
    </>
  )
}
