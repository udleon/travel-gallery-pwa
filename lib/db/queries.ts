import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm'
import { getAppReadOnlyDatabase } from '@/lib/db/read-only'
import {
  cities,
  countries,
  locations,
  media,
  mediaFiles,
  tripCities,
  trips,
} from '@/lib/db/schema'
import { mediaVariantUrl } from '@/lib/media/derivatives'
import { placeholderImage } from '@/lib/placeholder'
import type { City, Country, Location, Media, Trip } from '@/lib/types/travel'

function readDb() {
  return getAppReadOnlyDatabase()
}

/**
 * The only place that knows SQL.
 *
 * Every query uses the application read-only SQLite connection; this module
 * cannot create a database, change journal mode or write rows.
 *
 * Pages call these; they never see Drizzle, a table, or a join. Every function
 * returns the UI's own types — the same `Country`, `City`, `Trip`, `Location`
 * and `Media` the components already consumed — so swapping the storage engine
 * later would not reach the interface.
 *
 * The functions are `async` even though `node:sqlite` is synchronous. That keeps
 * the call signature stable if the database ever moves behind something that is
 * not a local file — an HTTP SQLite proxy on the NAS, say — and makes the I/O
 * boundary visible at the call site.
 */

/* --------------------------------------------------------------------------
   Row → UI shape
   -------------------------------------------------------------------------- */

type CountryRow = typeof countries.$inferSelect
type CityRow = typeof cities.$inferSelect
type TripRow = typeof trips.$inferSelect
type LocationRow = typeof locations.$inferSelect
type MediaRow = typeof media.$inferSelect

function toCountry(row: CountryRow): Country {
  return {
    id: row.id,
    isoCode: row.isoCode ?? '',
    name: row.nameEn,
    nameLocal: row.nameZh ?? '',
    slug: row.slug,
    lat: row.latitude,
    lng: row.longitude,
    summary: row.description ?? '',
  }
}

function toCity(row: CityRow): City {
  return {
    id: row.id,
    countryId: row.countryId,
    name: row.nameEn,
    nameLocal: row.nameZh ?? '',
    slug: row.slug,
    lat: row.latitude,
    lng: row.longitude,
  }
}

function toTrip(row: TripRow): Trip {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    startDate: row.startDate,
    endDate: row.endDate,
    summary: row.description ?? '',
  }
}

function toLocation(row: LocationRow): Location {
  return {
    id: row.id,
    cityId: row.cityId,
    name: row.nameEn,
    nameLocal: row.nameZh ?? undefined,
    slug: row.slug,
    lat: row.latitude,
    lng: row.longitude,
  }
}

/**
 * Media is the one row that needs inventing rather than mapping.
 *
 * Real archive rows receive stable `/media/<id>/<variant>` URLs. Demo/seed
 * rows have no file behind them, so they keep the generated placeholder. The
 * returned width/height are still the database values, never display defaults.
 */
function toMedia(row: MediaRow): Media {
  const displayWidth = row.width ?? 3000
  const displayHeight = row.height ?? 2000
  const hasFile = row.originalPath !== null
  const kind = row.kind === 'video' ? 'video' : 'photo'
  const large = hasFile ? mediaVariantUrl(row.id, 'large') : null
  const thumb = hasFile ? mediaVariantUrl(row.id, 'thumb') : null
  const poster = hasFile && kind === 'video' ? mediaVariantUrl(row.id, 'poster') : null

  return {
    id: row.id,
    kind,
    // Null passes straight through: the database allows these to be absent and
    // the UI is typed to expect it, so nothing is faked along the way.
    tripId: row.tripId,
    locationId: row.locationId,
    title: row.title ?? '',
    src:
      kind === 'video'
        ? hasFile
          ? mediaVariantUrl(row.id, 'original')
          : placeholderImage(row.id, displayWidth, displayHeight)
        : (large ?? placeholderImage(row.id, displayWidth, displayHeight)),
    thumbnail:
      kind === 'video'
        ? (poster ?? placeholderImage(row.id, Math.round(displayWidth * 0.5), Math.round(displayHeight * 0.5)))
        : (thumb ??
          placeholderImage(
            row.id,
            Math.round(displayWidth * 0.5),
            Math.round(displayHeight * 0.5),
          )),
    poster,
    fileName:
      row.originalName ??
      (row.originalPath ? row.originalPath.split('/').pop() ?? null : null),
    takenAt: row.takenAt,
    width: row.width,
    height: row.height,
    cameraMake: row.cameraMake,
    cameraModel: row.cameraModel,
    lens: row.lens,
    focalLength: row.focalLength,
    aperture: row.aperture,
    shutterSpeed: row.shutterSpeed,
    iso: row.iso,
    durationMs: row.durationMs,
  }
}

/* --------------------------------------------------------------------------
   Countries
   -------------------------------------------------------------------------- */

export async function getCountries(): Promise<Country[]> {
  return readDb()
    .select()
    .from(countries)
    .orderBy(asc(countries.sortOrder))
    .all()
    .map(toCountry)
}

export async function getCountryBySlug(slug: string): Promise<Country | undefined> {
  const row = readDb().select().from(countries).where(eq(countries.slug, slug)).get()

  return row ? toCountry(row) : undefined
}

/* --------------------------------------------------------------------------
   Cities
   -------------------------------------------------------------------------- */

export async function getCitiesByCountry(countryId: string): Promise<City[]> {
  return readDb()
    .select()
    .from(cities)
    .where(eq(cities.countryId, countryId))
    .orderBy(asc(cities.sortOrder))
    .all()
    .map(toCity)
}

/** Scoped by country, because a slug is only unique within one. */
export async function getCityBySlug(
  countrySlug: string,
  citySlug: string,
): Promise<City | undefined> {
  const row = readDb()
    .select({ city: cities })
    .from(cities)
    .innerJoin(countries, eq(cities.countryId, countries.id))
    .where(and(eq(countries.slug, countrySlug), eq(cities.slug, citySlug)))
    .get()

  return row ? toCity(row.city) : undefined
}

/** The cities of a trip, in the order they were travelled. */
export async function getCitiesByTrip(tripId: string): Promise<City[]> {
  return readDb()
    .select({ city: cities })
    .from(tripCities)
    .innerJoin(cities, eq(tripCities.cityId, cities.id))
    .where(eq(tripCities.tripId, tripId))
    .orderBy(asc(tripCities.seq))
    .all()
    .map((row) => toCity(row.city))
}

/* --------------------------------------------------------------------------
   Trips
   -------------------------------------------------------------------------- */

export async function getTripBySlug(slug: string): Promise<Trip | undefined> {
  const row = readDb().select().from(trips).where(eq(trips.slug, slug)).get()

  return row ? toTrip(row) : undefined
}

export async function getTripsByCity(cityId: string): Promise<Trip[]> {
  return readDb()
    .select({ trip: trips })
    .from(tripCities)
    .innerJoin(trips, eq(tripCities.tripId, trips.id))
    .where(eq(tripCities.cityId, cityId))
    .orderBy(desc(trips.startDate))
    .all()
    .map((row) => toTrip(row.trip))
}

/** Every trip that touched at least one city in the country. */
export async function getTripsByCountry(countryId: string): Promise<Trip[]> {
  return readDb()
    .selectDistinct({ trip: trips })
    .from(tripCities)
    .innerJoin(trips, eq(tripCities.tripId, trips.id))
    .innerJoin(cities, eq(tripCities.cityId, cities.id))
    .where(eq(cities.countryId, countryId))
    .orderBy(desc(trips.startDate))
    .all()
    .map((row) => toTrip(row.trip))
}

/** The country a trip started in — used for the breadcrumb. */
export async function getCountryOfTrip(tripId: string): Promise<Country | undefined> {
  const row = readDb()
    .select({ country: countries })
    .from(tripCities)
    .innerJoin(cities, eq(tripCities.cityId, cities.id))
    .innerJoin(countries, eq(cities.countryId, countries.id))
    .where(eq(tripCities.tripId, tripId))
    .orderBy(asc(tripCities.seq))
    .limit(1)
    .get()

  return row ? toCountry(row.country) : undefined
}

/* --------------------------------------------------------------------------
   Locations
   -------------------------------------------------------------------------- */

export async function getLocationsByCity(cityId: string): Promise<Location[]> {
  return readDb()
    .select()
    .from(locations)
    .where(eq(locations.cityId, cityId))
    .orderBy(asc(locations.sortOrder))
    .all()
    .map(toLocation)
}

export async function getLocationById(id: string): Promise<Location | undefined> {
  const row = readDb().select().from(locations).where(eq(locations.id, id)).get()

  return row ? toLocation(row) : undefined
}

/* --------------------------------------------------------------------------
   Media
   -------------------------------------------------------------------------- */

/**
 * A trip's photographs, in the order they were taken.
 *
 * Membership is content-level (`media.trip_id`) for seed/demo rows, or
 * path-level (`media_files.trip_id`) for real archive files. The path-level
 * branch is what makes identical bytes visible in two trips while still
 * returning only one content row per trip.
 *
 * `sort_order` breaks ties so the sequence is stable and matches what the
 * gallery showed before the database existed.
 */
export async function getMediaByTrip(tripId: string): Promise<Media[]> {
  return readDb()
    .select()
    .from(media)
    .where(
      sql`${media.tripId} = ${tripId}
        or exists (
          select 1
          from ${mediaFiles}
          where ${mediaFiles.mediaId} = ${media.id}
            and ${mediaFiles.tripId} = ${tripId}
        )`,
    )
    .orderBy(asc(media.takenAt), asc(media.sortOrder))
    .all()
    .map(toMedia)
}

export type ServableMedia = {
  id: string
  kind: 'photo' | 'video'
  /** Archive-relative POSIX path of one indexed original. */
  originalPath: string
  originalName: string | null
}

/**
 * Resolve a media id to a registered original file.
 *
 * This is the only lookup the media route is allowed to use. The URL never
 * contains a path, so an unregistered id cannot name an arbitrary NAS file.
 * The first indexed path wins when identical content has several copies.
 */
export async function getServableMedia(
  mediaId: string,
): Promise<ServableMedia | undefined> {
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(mediaId)) return undefined

  const row = readDb()
    .select({
      id: media.id,
      kind: media.kind,
      originalPath: mediaFiles.originalPath,
      originalName: media.originalName,
    })
    .from(mediaFiles)
    .innerJoin(media, eq(media.id, mediaFiles.mediaId))
    .where(
      and(
        eq(mediaFiles.mediaId, mediaId),
        inArray(mediaFiles.status, ['indexed', 'metadata_failed']),
      ),
    )
    .orderBy(asc(mediaFiles.originalPath))
    .get()

  if (!row) return undefined

  return {
    id: row.id,
    kind: row.kind === 'video' ? 'video' : 'photo',
    originalPath: row.originalPath,
    originalName: row.originalName,
  }
}

export async function getMediaByLocation(
  locationId: string,
): Promise<(Media & { isPlaceholder: boolean })[]> {
  return readDb()
    .select()
    .from(media)
    .where(eq(media.locationId, locationId))
    .orderBy(asc(media.takenAt), asc(media.sortOrder))
    .all()
    .map((row) => ({ ...toMedia(row), isPlaceholder: row.originalPath === null }))
}

export async function getMediaByCity(cityId: string): Promise<Media[]> {
  return readDb()
    .select({ media })
    .from(media)
    .innerJoin(locations, eq(media.locationId, locations.id))
    .where(eq(locations.cityId, cityId))
    .orderBy(asc(media.takenAt), asc(media.sortOrder))
    .all()
    .map((row) => toMedia(row.media))
}

export async function getMediaByCountry(countryId: string): Promise<Media[]> {
  return readDb()
    .select({ media })
    .from(media)
    .innerJoin(locations, eq(media.locationId, locations.id))
    .innerJoin(cities, eq(locations.cityId, cities.id))
    .where(eq(cities.countryId, countryId))
    .orderBy(asc(media.takenAt), asc(media.sortOrder))
    .all()
    .map((row) => toMedia(row.media))
}

/* --------------------------------------------------------------------------
   Summaries
   -------------------------------------------------------------------------- */

export type ArchiveStats = {
  countries: number
  cities: number
  trips: number
  photos: number
  yearFrom: number
  yearTo: number
}

export async function getArchiveStats(): Promise<ArchiveStats> {
  const tally = { n: sql<number>`count(*)` }

  const countryCount = readDb().select(tally).from(countries).get()
  const cityCount = readDb().select(tally).from(cities).get()
  const tripCount = readDb().select(tally).from(trips).get()
  const mediaCount = readDb().select(tally).from(media).get()
  const span = readDb()
    .select({
      first: sql<string | null>`min(${trips.startDate})`,
      last: sql<string | null>`max(${trips.endDate})`,
    })
    .from(trips)
    .get()

  const thisYear = new Date().getFullYear()

  return {
    countries: countryCount?.n ?? 0,
    cities: cityCount?.n ?? 0,
    trips: tripCount?.n ?? 0,
    photos: mediaCount?.n ?? 0,
    yearFrom: Number(span?.first?.slice(0, 4) ?? thisYear),
    yearTo: Number(span?.last?.slice(0, 4) ?? thisYear),
  }
}

/** `2024 · 2025`, for the city rows in the country panel. */
export async function yearsForCity(cityId: string): Promise<string> {
  const rows = readDb()
    .selectDistinct({ year: sql<string>`substr(${trips.startDate}, 1, 4)` })
    .from(tripCities)
    .innerJoin(trips, eq(tripCities.tripId, trips.id))
    .where(eq(tripCities.cityId, cityId))
    .orderBy(asc(sql`substr(${trips.startDate}, 1, 4)`))
    .all()

  return rows.map((row) => row.year).join(' · ')
}

export async function getCountryById(id: string): Promise<Country | undefined> {
  const row = readDb().select().from(countries).where(eq(countries.id, id)).get()

  return row ? toCountry(row) : undefined
}
