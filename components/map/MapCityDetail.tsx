'use client'

import { useEffect } from 'react'
import { useMap } from '@/components/map/map-context'
import {
  CITY_DETAIL_LAYERS,
  CITY_DETAIL_SOURCE,
  CITY_DETAIL_SOURCE_ID,
} from '@/lib/map/city-detail'

const FALLBACK_LAYERS = ['city-water', 'city-roads-secondary', 'city-roads-primary']

export function MapCityDetail() {
  const { map, loaded, camera, cityDetail } = useMap()
  const showDetail = Boolean(camera && !camera.overview)

  useEffect(() => {
    if (!map || !loaded || !showDetail) return
    // Share the vector tiles across country, region and place transitions.
    map.addSource(CITY_DETAIL_SOURCE_ID, CITY_DETAIL_SOURCE)
    for (const layer of CITY_DETAIL_LAYERS) {
      map.addLayer(layer, FALLBACK_LAYERS[0])
    }
    return () => {
      if (!map.getStyle()) return
      for (const layer of CITY_DETAIL_LAYERS) map.removeLayer(layer.id)
      map.removeSource(CITY_DETAIL_SOURCE_ID)
    }
  }, [map, loaded, showDetail])

  useEffect(() => {
    if (!map || !loaded || !showDetail || !cityDetail) return

    const setFallbackVisible = (visible: boolean) => {
      for (const layer of FALLBACK_LAYERS) {
        map.setLayoutProperty(layer, 'visibility', visible ? 'visible' : 'none')
      }
    }

    // Keep hand-drawn detail if tiles are unavailable. A regional tile with
    // motorways alone must not switch off a city's street fallback.
    let visible = true
    const syncFallback = () => {
      const needsFallback = map.getZoom() < 8 ||
        map.querySourceFeatures(CITY_DETAIL_SOURCE_ID, { sourceLayer: 'transportation' }).length === 0
      if (needsFallback === visible) return
      visible = needsFallback
      setFallbackVisible(visible)
    }
    map.on('idle', syncFallback)
    if (map.isSourceLoaded(CITY_DETAIL_SOURCE_ID)) syncFallback()

    return () => {
      map.off('idle', syncFallback)
      if (map.getStyle() && !visible) setFallbackVisible(true)
    }
  }, [map, loaded, showDetail, cityDetail])

  return null
}
