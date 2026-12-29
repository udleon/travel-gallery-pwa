'use client'

import { useEffect } from 'react'
import type { GeoJSONSource } from 'maplibre-gl'
import { useMap } from '@/components/map/map-context'

const SOURCE_ID = 'city-roads'

type RoadsData =
  | { type: 'FeatureCollection'; features: [] }
  | {
      type: 'FeatureCollection'
      features: {
        type: 'Feature'
        properties: { rank: string; name: string }
        geometry: { type: 'LineString'; coordinates: [number, number][] }
      }[]
    }

/**
 * The city's streets.
 *
 * This only pushes data at the source declared in `lib/map/style.ts`; the line
 * layers themselves live in the style so their z-order relative to the trip
 * route is fixed rather than decided by whichever component mounts first.
 */
export function MapRoads() {
  const { map, loaded, roads } = useMap()

  useEffect(() => {
    if (!map || !loaded) return

    const source = map.getSource(SOURCE_ID)
    if (!source) return

    const data: RoadsData =
      roads.length === 0
        ? { type: 'FeatureCollection', features: [] }
        : {
            type: 'FeatureCollection',
            features: roads.map((road) => ({
              type: 'Feature',
              properties: { rank: road.rank, name: road.name },
              geometry: { type: 'LineString', coordinates: road.path },
            })),
          }

    void (source as GeoJSONSource).setData(data)
  }, [map, loaded, roads])

  return null
}
