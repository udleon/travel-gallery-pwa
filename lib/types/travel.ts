/**
 * Phase 0 domain types.
 *
 * These are deliberately shaped like the tables they will become — the mock
 * data in `lib/data` is the only thing that is temporary. Two relationships
 * matter and are easy to model wrongly later, so they are modelled correctly
 * now, with no database in sight:
 *
 *  1. Trip ↔ City is MANY-TO-MANY. A trip visits several cities, and the same
 *     city is revisited by later trips. The link lives in `TripCity`, never as
 *     a `cityId` on `Trip`.
 *  2. `Location` is a *stable place* that belongs to a city — not to a trip.
 *     "Which places did this trip visit" is derived from media, so Arashiyama
 *     has exactly one identity no matter how many times it is revisited.
 */

export type Country = {
  id: string
  /** ISO 3166-1 alpha-2 */
  isoCode: string
  name: string
  /** Endonym / Chinese name, shown as the secondary line in the UI */
  nameLocal: string
  slug: string
  lat: number
  lng: number
  summary: string
}

export type City = {
  id: string
  countryId: Country['id']
  name: string
  nameLocal: string
  slug: string
  lat: number
  lng: number
}

export type Trip = {
  id: string
  title: string
  slug: string
  /** ISO 8601 date, `YYYY-MM-DD` */
  startDate: string
  endDate: string
  summary: string
}

/** Join table for the Trip ↔ City many-to-many. `seq` is the travel order. */
export type TripCity = {
  tripId: Trip['id']
  cityId: City['id']
  seq: number
}

export type Location = {
  id: string
  cityId: City['id']
  name: string
  nameLocal?: string
  slug: string
  lat: number
  lng: number
}

/**
 * A named street, used only to give a city map its spatial structure.
 *
 * Deliberately not a routing graph and not real OSM data: two ranks, a handful
 * of lines per city, no traffic, no road numbers, no shield icons.
 */
export type RoadRank = 'primary' | 'secondary'

export type Road = {
  id: string
  name: string
  rank: RoadRank
  /** Ordered `[lng, lat]` points. */
  path: [number, number][]
}

/**
 * A river or canal, used only to give a city map a natural point of reference.
 *
 * One line, no banks, no width, no flow direction — at this scale a river is a
 * gesture, not a survey. Like `Road`, this is mock geometry for Kyoto and Osaka
 * only, and deliberately not OSM.
 */
export type Waterway = {
  id: string
  name: string
  /** Ordered `[lng, lat]` points. */
  path: [number, number][]
}

/**
 * A notable place in a city — an *annotation*, not a place you have been.
 *
 * These are the counterpart to `Location`: a landmark may exist in a city you
 * have only passed through. Where a landmark coincides with one of your own
 * locations, the location wins and the landmark is not drawn.
 */
export type Landmark = {
  id: string
  cityId: City['id']
  name: string
  nameLocal?: string
  lat: number
  lng: number
}

export type MediaKind = 'photo' | 'video'

export type Media = {
  id: string
  kind: MediaKind
  /**
   * Both nullable, mirroring the database exactly: a photograph can belong to a
   * trip without a precise place yet, or to a place with no trip recorded.
   * Callers fall back to the surrounding context when either is absent — they
   * must never treat a missing id as one that happens to be the empty string.
   */
  tripId: Trip['id'] | null
  locationId: Location['id'] | null
  /** The archive's own name for the frame, shown in the viewer. */
  title: string
  /** Full-size source: the large derivative, or a video's original stream. */
  src: string
  /** Grid-size source: photo thumbnail or video poster. */
  thumbnail: string
  /** Video poster URL, when one is expected. */
  poster?: string | null
  /** Original filename, shown in the viewer. */
  fileName?: string | null
  /** ISO 8601 date-time, or null when the file carries no usable date. */
  takenAt: string | null
  /** Null when the file's dimensions are genuinely unknown. */
  width: number | null
  height: number | null
  cameraMake?: string | null
  cameraModel?: string | null
  lens?: string | null
  focalLength?: number | null
  aperture?: number | null
  shutterSpeed?: string | null
  iso?: number | null
  durationMs?: number | null
}

/**
 * A map marker. Serialisable so a Server Component can hand it to the map
 * client island without shipping any data-fetching code to the browser.
 */
export type MapMarker = {
  id: string
  label: string
  lat: number
  lng: number
  /** Absent for annotations, which are labelled but not clickable. */
  href?: string
  /**
   * Drives both the visual weight and the layer order:
   * `location` is the most important thing on a city map, `landmark` the least.
   */
  kind: 'country' | 'city' | 'location' | 'landmark'
  /** Show the label even when the marker is not hovered or selected. */
  showLabel?: boolean
  active?: boolean
}

/** Inset applied when fitting bounds, so the subject clears the content layer. */
export type MapPadding =
  | number
  | { top: number; right: number; bottom: number; left: number }

/**
 * Which content layer the camera has to keep clear of.
 *
 * `panel` is the country/city panel — down the left edge on a desktop, a bottom
 * sheet on a phone. `column` is the trip gallery, which takes a share of the
 * width rather than a fixed size. Both are applied as camera padding, so a
 * place is never framed underneath the thing describing it.
 */
export type MapInset = 'panel' | 'column'

/** A camera instruction for the map. */
export type MapCamera = {
  center?: [number, number]
  zoom?: number
  /** When present, the camera fits these `[lng, lat]` points instead. */
  bounds?: [number, number][]
  /**
   * Resolved by `MapScene` from `overview` or `inset` before it reaches the
   * map, because both depend on the viewport. Do not set it directly.
   */
  padding?: MapPadding
  /**
   * The whole-world view. Its `zoom` is authored for a desktop viewport and is
   * scaled down on narrower ones, so the globe still fits on a phone instead of
   * being cropped at the edges.
   */
  overview?: boolean
  inset?: MapInset
  /** Ceiling for a `bounds` fit. Defaults to 11, which suits a trip. */
  maxZoom?: number
}

/** The marker/route layer for the current route. */
export type MapScene = {
  markers: MapMarker[]
  /** Ordered `[lng, lat]` points for the trip route polyline. */
  route?: [number, number][]
}
