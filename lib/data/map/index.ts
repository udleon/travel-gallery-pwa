import type { CityMap } from '@/lib/data/map/types'
import type { Landmark, Location, Road, Waterway } from '@/lib/types/travel'

export type { CityMap }

const CITY_MAPS: Record<string, CityMap> = {}

export function getCityMap(cityId: string): CityMap {
  return CITY_MAPS[cityId] ?? {}
}

export function getRoadsByCity(cityId: string): Road[] {
  return getCityMap(cityId).roads ?? []
}

export function getWaterByCity(cityId: string): Waterway[] {
  return getCityMap(cityId).water ?? []
}

/** Roughly 300 m — closer than this and the two labels would sit on top of each other. */
const COINCIDENT_DEGREES = 0.003

function isCoincident(landmark: Landmark, location: Location): boolean {
  return (
    Math.abs(landmark.lat - location.lat) < COINCIDENT_DEGREES &&
    Math.abs(landmark.lng - location.lng) < COINCIDENT_DEGREES
  )
}

/**
 * Landmarks for a city, minus any that stand where you have already been.
 *
 * Dropping the duplicates is what keeps the hierarchy honest: a place you
 * photographed is never demoted to an anonymous dot just because it also
 * happens to be famous.
 */
export function getLandmarksByCity(
  cityId: string,
  visited: Location[] = [],
): Landmark[] {
  return (getCityMap(cityId).landmarks ?? []).filter(
    (landmark) => !visited.some((location) => isCoincident(landmark, location)),
  )
}
