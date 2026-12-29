import type { Landmark, Road, Waterway } from '@/lib/types/travel'

/**
 * Everything mock about one city's map.
 *
 * Organised per city rather than per feature, because a city map is one sketch
 * — streets, rivers, and monuments that have to make sense together — and not
 * three unrelated datasets that happen to share a city.
 *
 * A city with no entry simply has no sketch yet; that is a normal state, not a
 * gap to fill. Nothing is required to be here.
 */
export type CityMap = {
  roads?: Road[]
  landmarks?: Landmark[]
  water?: Waterway[]
}
