'use client'

import { useEffect, useRef } from 'react'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { overviewPadding, overviewZoom } from '@/lib/map/camera'
import { MAP_STYLE, WORLD_CAMERA } from '@/lib/map/style'
import { MAPLIBRE_WORKER_URL, useMap } from '@/components/map/map-context'

const REGIONAL_FLIGHT_DURATION = 900
const CITY_FLIGHT_DURATION = 700
const PANEL_SHIFT_DURATION = 360
const CITY_DETAIL_ZOOM = 10

const NO_PADDING = { top: 0, right: 0, bottom: 0, left: 0 }

/**
 * The persistent map. Mounted once by the shell layout and never unmounted, so
 * flying between places is continuous rather than a series of fresh maps.
 *
 * MapLibre is imported inside the effect rather than at module scope: it is a
 * browser-only WebGL library, and this keeps it out of the server render
 * entirely. The worker URL is registered first, before any map is constructed.
 */
export function MapCanvas() {
  const containerRef = useRef<HTMLDivElement>(null)
  const { map, registerMap, setLoaded, camera, loaded } = useMap()
  const appliedCamera = useRef('')

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let cancelled = false
    let instance: MapLibreMap | null = null
    // Reframe the world before MapLibre computes its new globe projection.
    const beforeResize = () => {
      if (!instance || location.pathname !== '/') return
      const {innerWidth: w, innerHeight: h} = window
      if (!w || !h) return
      instance.stop()
      instance.jumpTo({zoom:overviewZoom(w,h),padding:overviewPadding(w,h) ?? NO_PADDING})
      appliedCamera.current = ''
    }
    window.addEventListener('resize', beforeResize, true)

    void (async () => {
      const maplibre = await import('maplibre-gl')
      if (cancelled) return

      maplibre.setWorkerUrl(MAPLIBRE_WORKER_URL)

      // Start where the world view will land, so the first frame does not jump.
      const { innerWidth: width, innerHeight: height } = window

      instance = new maplibre.Map({
        container,
        style: MAP_STYLE,
        center: WORLD_CAMERA.center,
        zoom: overviewZoom(width, height),
        // Low enough that the world view can shrink to fit a phone.
        minZoom: -1,
        maxZoom: 17,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
      })

      const padding = overviewPadding(width, height)
      if (padding) instance.setPadding(padding)

      instance.addControl(new maplibre.AttributionControl({ compact: true }), 'bottom-right')
      instance.touchZoomRotate.disableRotation()

      instance.once('load', () => {
        if (cancelled) return
        registerMap(instance)
        setLoaded(true)
      })
    })()

    return () => {
      cancelled = true
      window.removeEventListener('resize', beforeResize, true)
      setLoaded(false)
      registerMap(null)
      instance?.remove()
    }
  }, [registerMap, setLoaded])

  /**
   * Camera instructions arrive from the routed page below. `flyTo` is used for
   * single places so the move has depth; `fitBounds` is used when a trip spans
   * several cities and no single zoom suits all of them.
   */
  useEffect(() => {
    if (!map || !loaded || !camera) return

    const signature = JSON.stringify(camera)
    // Save only after a manual camera gesture. A transition must never overwrite the parent.
    const key = 'journey:map:' + location.pathname + location.search
    const remember = () => {
      const c = map.getCenter()
      try {sessionStorage.setItem(key,JSON.stringify([c.lng,c.lat,map.getZoom()]))}catch{}
    }
    const stop = () => { map.off('moveend', onEnd) }
    const onEnd = (event: unknown) => {
      if((event as {originalEvent?: unknown}).originalEvent) remember()
    }
    map.on('moveend',onEnd)
    let stored: number[] = []
    try { stored=JSON.parse(sessionStorage.getItem(key)||'[]') }catch{}
    if(Array.isArray(stored) && stored.length===3 && stored.every(Number.isFinite) &&
      Math.abs(stored[1])<=85 && stored[2]>=-1 && stored[2]<=17){
      appliedCamera.current=signature
      map.easeTo({center:[stored[0],stored[1]],zoom:stored[2],
        padding:camera.padding ?? NO_PADDING, duration:matchMedia('(prefers-reduced-motion:reduce)').matches?0:460})
      return stop
    }
    if (signature === appliedCamera.current) return stop
    appliedCamera.current = signature

    const currentZoom = map.getZoom()

    if (camera.bounds && camera.bounds.length > 1) {
      const lngs = camera.bounds.map(([lng]) => lng)
      const lats = camera.bounds.map(([, lat]) => lat)

      const requestedPadding = camera.padding ?? 160
      const targetPadding = typeof requestedPadding === 'number'
        ? { top: requestedPadding, right: requestedPadding, bottom: requestedPadding, left: requestedPadding }
        : requestedPadding
      const currentPadding = map.getPadding()

      map.fitBounds(
        [
          [Math.min(...lngs), Math.min(...lats)],
          [Math.max(...lngs), Math.max(...lats)],
        ],
        {
          // MapLibre adds fit padding to the inset already on the map.
          padding: {
            top: targetPadding.top - (currentPadding.top ?? 0),
            right: targetPadding.right - (currentPadding.right ?? 0),
            bottom: targetPadding.bottom - (currentPadding.bottom ?? 0),
            left: targetPadding.left - (currentPadding.left ?? 0),
          },
          duration: currentZoom >= CITY_DETAIL_ZOOM && camera.inset === 'panel'
            ? CITY_FLIGHT_DURATION
            : REGIONAL_FLIGHT_DURATION,
          maxZoom: camera.maxZoom ?? 11,
        },
      )
      return stop
    }

    if (camera.center) {
      const targetZoom = camera.zoom ?? currentZoom
      const center = map.getCenter()
      const sameLocation = Math.abs(center.lng - camera.center[0]) < 0.0002
        && Math.abs(center.lat - camera.center[1]) < 0.0002
        && Math.abs(targetZoom - currentZoom) < 0.05
      const options = {
        center: camera.center,
        zoom: targetZoom,
        padding: camera.padding ?? NO_PADDING,
      }

      // Opening an album at the current POI only makes room for the panel.
      if (sameLocation) {
        map.easeTo({ ...options, duration: PANEL_SHIFT_DURATION })
      } else {
        const withinCity = currentZoom >= CITY_DETAIL_ZOOM && targetZoom >= CITY_DETAIL_ZOOM
        map.flyTo({
          ...options,
          duration: withinCity ? CITY_FLIGHT_DURATION : REGIONAL_FLIGHT_DURATION,
          curve: 1.35,
        })
      }
    }
    return stop
  }, [map, loaded, camera])

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 h-full w-full"
      data-testid="map-canvas"
    />
  )
}
