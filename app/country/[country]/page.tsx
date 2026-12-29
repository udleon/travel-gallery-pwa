import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { MapScene } from '@/components/map/MapScene'
import { CountryPanel } from '@/components/panels/CountryPanel'
import { getCityMarkers } from '@/lib/data'
import { getCountryBySlug } from '@/lib/db/queries'

export async function generateMetadata({
  params,
}: PageProps<'/country/[country]'>): Promise<Metadata> {
  const { country: slug } = await params
  const country = await getCountryBySlug(slug)
  return country ? { title: `${country.name} ${country.nameLocal}` } : {}
}

export default async function CountryPage({
  params,
}: PageProps<'/country/[country]'>) {
  const { country: slug } = await params
  const country = await getCountryBySlug(slug)
  if (!country) notFound()

  const cities = await getCityMarkers(country.id)
  const bounds = cities.map(({ lng, lat }): [number, number] => [lng, lat])

  return (
    <>
      <MapScene
        parent={{ href: '/', label: '世界地图' }}
        camera={bounds.length > 1
          ? { bounds, maxZoom: 6.8, inset: 'panel' }
          : { center: bounds[0] ?? [country.lng, country.lat], zoom: 5, inset: 'panel' }}
        markers={cities}
      />
      <CountryPanel country={country} />
    </>
  )
}
