/**
 * Date formatting for the archive.
 *
 * Every date in the domain is a timezone-less calendar date (`2025-04-16` or
 * `2025-04-16T07:42:00`). Parsing those with `new Date(string)` would treat
 * them as local time and shift the day depending on where the page renders, so
 * days are built in UTC and formatted in UTC — the displayed date is then
 * identical on the server, on the client, and in any timezone.
 */

const DAY_MONTH = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
})

const DAY_MONTH_YEAR = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

/** Shown wherever the archive has no usable capture date. */
export const UNKNOWN_DATE = '日期未知'

/** Shown when a frame has no explicit location; never guessed. */
export const UNKNOWN_PLACE = '未标注地点'

function parseCalendarDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!match) return null

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))

  // Reject values that look numeric but are not real dates (2026-02-31).
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null
  }

  return date
}

/** `APR 16, 2025`, or `日期未知` when the value is absent or invalid. */
export function formatDay(value: string | null | undefined): string {
  if (!value) return UNKNOWN_DATE

  const date = parseCalendarDate(value)
  return date ? DAY_MONTH_YEAR.format(date).toUpperCase() : UNKNOWN_DATE
}

/** `APR 12 — APR 20, 2025`, collapsing across years when needed. */
export function formatDateRange(startDate: string, endDate: string): string {
  const start = parseCalendarDate(startDate)
  const end = parseCalendarDate(endDate)

  if (!start || !end) return UNKNOWN_DATE

  const sameYear = start.getUTCFullYear() === end.getUTCFullYear()

  if (!sameYear) {
    return `${DAY_MONTH_YEAR.format(start).toUpperCase()} — ${DAY_MONTH_YEAR.format(end).toUpperCase()}`
  }

  return `${DAY_MONTH.format(start).toUpperCase()} — ${DAY_MONTH_YEAR.format(end).toUpperCase()}`
}

/** `2025`, or `日期未知` when the value is absent or invalid. */
export function formatYear(value: string): string {
  const date = parseCalendarDate(value)
  return date ? String(date.getUTCFullYear()) : UNKNOWN_DATE
}

/**
 * Place label for a media row.
 *
 * A missing id and an id that is not in the trip's location lookup both mean
 * "not recorded". Falling back to the trip's first city would be a fabricated
 * location, so both cases use the same neutral label.
 */
export function resolveMediaPlace(
  locationId: string | null,
  placeById: Map<string, string>,
): string {
  if (locationId === null) return UNKNOWN_PLACE
  return placeById.get(locationId) ?? UNKNOWN_PLACE
}

/** `04:03`, or `1:02:03` for long videos. Null when the duration is unknown. */
export function formatDurationMs(value: number | null): string | null {
  if (value === null || !Number.isFinite(value) || value < 0) return null

  const totalSeconds = Math.floor(value / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const pad = (n: number) => String(n).padStart(2, '0')

  return hours > 0
    ? `${hours}:${pad(minutes)}:${pad(seconds)}`
    : `${pad(minutes)}:${pad(seconds)}`
}

/** `f/2.8`, or null when the aperture is not recorded. */
export function formatAperture(value: number | null): string | null {
  return value === null ? null : `f/${Number(value.toFixed(1))}`
}

/** `35 mm`, or null when the focal length is not recorded. */
export function formatFocalLength(value: number | null): string | null {
  return value === null ? null : `${Math.round(value)} mm`
}

/** `ISO 400`, or null when the ISO is not recorded. */
export function formatIso(value: number | null): string | null {
  return value === null ? null : `ISO ${value}`
}

/** Prefer the model; fall back to the make. */
export function formatCamera(
  make: string | null,
  model: string | null,
): string | null {
  return model ?? make ?? null
}

/** `JPEG`, `MP4`, or null when there is no filename. */
export function formatFileType(fileName: string | null): string | null {
  if (!fileName) return null
  const dot = fileName.lastIndexOf('.')
  if (dot <= 0) return null

  const extension = fileName.slice(dot + 1).toUpperCase()
  const labels: Record<string, string> = {
    JPG: 'JPEG',
    JPEG: 'JPEG',
    TIF: 'TIFF',
    TIFF: 'TIFF',
    MP4: 'MP4',
    MOV: 'MOV',
    M4V: 'M4V',
  }

  return labels[extension] ?? extension
}
