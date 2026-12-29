'use client'

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Map as MapLibreMap } from 'maplibre-gl'
import type { MapCamera, MapMarker, Road, Waterway } from '@/lib/types/travel'

/**
 * Must match the destination used by `scripts/copy-maplibre-worker.mjs`.
 * MapLibre v6 is ESM-only and no longer inlines its worker, so the file is
 * served as a static asset and registered here before the first map is built.
 */
export const MAPLIBRE_WORKER_URL = '/maplibre/maplibre-gl-worker.mjs'

export type MapView = {
  camera: MapCamera
  markers: MapMarker[]
  route?: [number, number][]
  /** City and trip routes can also supply fallback street geometry. */
  cityDetail?: string
  /** Streets for the current city, drawn beneath everything else. */
  roads?: Road[]
  /** Rivers for the current city, drawn beneath the streets. */
  water?: Waterway[]
}

type MapContextValue = {
  map: MapLibreMap | null
  registerMap: (map: MapLibreMap | null) => void
  loaded: boolean
  setLoaded: (loaded: boolean) => void
  camera: MapCamera | null
  cityDetail: string | undefined
  markers: MapMarker[]
  route: [number, number][] | undefined
  roads: Road[]
  water: Waterway[]
  setView: (view: MapView) => void
}

const NO_MARKERS: MapMarker[] = []
const NO_ROADS: Road[] = []
const NO_WATER: Waterway[] = []

// A place or album navigation can resend the same fallback geometry. Keep its
// identity so the road and water components do not reindex it in MapLibre.
function retainGeometry<T>(previous: T[], next: T[]): T[] {
  return previous.length === next.length && JSON.stringify(previous) === JSON.stringify(next)
    ? previous
    : next
}

const MapContext = createContext<MapContextValue | null>(null)

/**
 * Holds the single, long-lived MapLibre instance.
 *
 * The map lives here — above the routed content — so it is never torn down
 * while navigating between the world, a country, a city, and a trip. Pages
 * describe what the map should show; they never touch the map object.
 */
export function MapProvider({ children }: { children: ReactNode }) {
  const [map, setMap] = useState<MapLibreMap | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [camera, setCamera] = useState<MapCamera | null>(null)
  const [cityDetail, setCityDetail] = useState<string>()
  const [markers, setMarkers] = useState<MapMarker[]>(NO_MARKERS)
  const [route, setRoute] = useState<[number, number][] | undefined>(undefined)
  const [roads, setRoads] = useState<Road[]>(NO_ROADS)
  const [water, setWater] = useState<Waterway[]>(NO_WATER)

  const registerMap = useCallback((next: MapLibreMap | null) => {
    setMap(next)
  }, [])

  const setView = useCallback((view: MapView) => {
    setCamera(view.camera)
    setCityDetail(view.cityDetail)
    setMarkers(view.markers)
    setRoute(view.route)
    setRoads((previous) => retainGeometry(previous, view.roads ?? NO_ROADS))
    setWater((previous) => retainGeometry(previous, view.water ?? NO_WATER))
  }, [])

  const value = useMemo(
    () => ({
      map,
      registerMap,
      loaded,
      setLoaded,
      camera,
      cityDetail,
      markers,
      route,
      roads,
      water,
      setView,
    }),
    [map, registerMap, loaded, camera, cityDetail, markers, route, roads, water, setView],
  )

  return <MapContext.Provider value={value}>{children}</MapContext.Provider>
}

export function useMap(): MapContextValue {
  const context = useContext(MapContext)
  if (!context) {
    throw new Error('useMap must be used inside <MapProvider>')
  }
  return context
}
