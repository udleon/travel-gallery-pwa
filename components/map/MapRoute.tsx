'use client'

import { useEffect } from 'react'
import type { GeoJSONSource } from 'maplibre-gl'
import { useMap } from '@/components/map/map-context'

const SOURCE_ID = 'trip-route'

type RouteData =
  | { type: 'FeatureCollection'; features: [] }
  | {
      type: 'Feature'
      properties: Record<string, never>
      geometry: { type: 'LineString'; coordinates: [number, number][] }
    }

/**
 * The line joining a trip's cities, in travel order.
 *
 * Derived from `trip_city.seq` — there is no route table and no GPS track in
 * Phase 0, just the order the cities were visited. As with the streets, the
 * layer is declared in the style and this only supplies the coordinates.
 */
export function MapRoute() {
  const { map, loaded, route } = useMap()

  useEffect(() => {
    if (!map || !loaded) return

    const source = map.getSource(SOURCE_ID)
    if (!source) return

    const data: RouteData =
      route && route.length > 1
        ? {
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: route },
          }
        : { type: 'FeatureCollection', features: [] }

    const line = source as GeoJSONSource
    if (!route || route.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      void line.setData(data)
      return
    }
    let tick = 0, last = -100
    const start = performance.now()
    function draw(now: number) {
      if(!route)return
      const elapsed = Math.max(0,now-start)
      if(elapsed>=1750){ void line.setData(data); return }
      if(elapsed-last>=46){
        last=elapsed
        const x = elapsed / 1750 * (route.length-1)
        const i=Math.floor(x), f=x-i, a=route[i], b=route[i+1]
        const coords=route.slice(0,i+1)
        coords.push([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f])
        void line.setData({type:'Feature',properties:{},geometry:{type:'LineString',coordinates:coords}})
      }
      tick=requestAnimationFrame(draw)
    }
    draw(start)
    return ()=>cancelAnimationFrame(tick)
  }, [map, loaded, route])

  return null
}
