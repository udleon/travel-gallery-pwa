'use client'

import { useEffect } from 'react'
import type { GeoJSONSource } from 'maplibre-gl'
import { useMap } from '@/components/map/map-context'

const SOURCE_ID = 'city-water'

type WaterData =
  | { type: 'FeatureCollection'; features: [] }
  | {
      type: 'FeatureCollection'
      features: {
        type: 'Feature'
        properties: { name: string }
        geometry: { type: 'LineString'; coordinates: [number, number][] }
      }[]
    }

/**
 * The city's rivers.
 *
 * As with the streets, the layer itself is declared in `lib/map/style.ts` so
 * that water draws beneath the roads and the trip route; this only supplies the
 * coordinates for the current city.
 */
export function MapWater() {
  const { map, loaded, water } = useMap()

  useEffect(() => {
    if (!map || !loaded) return

    const source = map.getSource(SOURCE_ID)
    if (!source) return

    const data: WaterData =
      water.length === 0
        ? { type: 'FeatureCollection', features: [] }
        : {
            type: 'FeatureCollection',
            features: water.map((waterway) => ({
              type: 'Feature',
              properties: { name: waterway.name },
              geometry: { type: 'LineString', coordinates: waterway.path },
            })),
          }

    void (source as GeoJSONSource).setData(data)
  }, [map, loaded, water])

  return null
}
