import { sql } from 'drizzle-orm'
import {
  check,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'
import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core'

/**
 * The archive's data model.
 *
 * Two relationships are the whole reason this is relational rather than a set
 * of JSON files, and both are easy to get wrong:
 *
 *  1. A trip visits several cities, and a city is revisited by later trips, so
 *     Trip ↔ City is many-to-many through `trip_cities`, which also carries the
 *     travel order. A `city_id` column on `trips` would make the 2025 Kansai
 *     trip impossible to record.
 *  2. A location belongs to a city, permanently — not to a trip. Arashiyama is
 *     one place whether you went in 2024 or 2025, and which trips it appears in
 *     is derived from the media photographed there.
 *
 * `media` is one table for photographs and video alike. Galleries interleave
 * them by date, so splitting them would mean a UNION and a re-sort on every
 * query, for columns that are 90% the same.
 */

/** Applied to every table, so the shape is declared once. */
const timestamps = {
  createdAt: text('created_at')
    .notNull()
    .default(sql`(CURRENT_TIMESTAMP)`),
  updatedAt: text('updated_at')
    .notNull()
    .default(sql`(CURRENT_TIMESTAMP)`),
}

export const countries = sqliteTable('countries', {
  id: text('id').primaryKey(),
  /** URL segment, and the stable handle the UI navigates by. */
  slug: text('slug').notNull().unique(),
  isoCode: text('iso_code'),
  nameEn: text('name_en').notNull(),
  nameZh: text('name_zh'),
  /** Shown on the country panel. */
  description: text('description'),
  latitude: real('latitude').notNull(),
  longitude: real('longitude').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  ...timestamps,
})

export const cities = sqliteTable(
  'cities',
  {
    id: text('id').primaryKey(),
    countryId: text('country_id')
      .notNull()
      .references(() => countries.id),
    slug: text('slug').notNull(),
    nameEn: text('name_en').notNull(),
    nameZh: text('name_zh'),
    latitude: real('latitude').notNull(),
    longitude: real('longitude').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
  },
  (table) => [
    // Unique within its country, not globally — and because `country_id` is the
    // leading column this index also serves `where country_id = ?`, so a second
    // single-column index on `country_id` would be dead weight.
    uniqueIndex('cities_country_slug_idx').on(table.countryId, table.slug),
  ],
)

export const trips = sqliteTable('trips', {
  id: text('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  subtitle: text('subtitle'),
  /** ISO `YYYY-MM-DD`. */
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  description: text('description'),
  ...timestamps,
})

/**
 * Trip ↔ City, with the order travelled.
 *
 * `seq` is not decoration: it is what draws the route line on the map and what
 * puts Kyoto before Osaka in the itinerary.
 */
export const tripCities = sqliteTable(
  'trip_cities',
  {
    tripId: text('trip_id')
      .notNull()
      .references(() => trips.id, { onDelete: 'cascade' }),
    cityId: text('city_id')
      .notNull()
      .references(() => cities.id, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    arrivedOn: text('arrived_on'),
    departedOn: text('departed_on'),
  },
  (table) => [
    // The composite primary key covers `where trip_id = ?`; city_id is the
    // trailing column, so looking up a city's trips needs its own index.
    primaryKey({ columns: [table.tripId, table.cityId] }),
    index('trip_cities_city_id_idx').on(table.cityId),
  ],
)

export const locations = sqliteTable(
  'locations',
  {
    id: text('id').primaryKey(),
    cityId: text('city_id')
      .notNull()
      .references(() => cities.id),
    slug: text('slug').notNull(),
    nameEn: text('name_en').notNull(),
    nameZh: text('name_zh'),
    latitude: real('latitude').notNull(),
    longitude: real('longitude').notNull(),
    description: text('description'),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
  },
  (table) => [
    // Same reasoning as cities: unique per city, and the index doubles as the
    // `where city_id = ?` lookup.
    uniqueIndex('locations_city_slug_idx').on(table.cityId, table.slug),
  ],
)

export const media = sqliteTable(
  'media',
  {
    id: text('id').primaryKey(),
    kind: text('kind').notNull(),

    /*
     * Deduplication key for the future importer. Phase 1 seed rows carry a
     * synthetic value prefixed `seed:` — they are not file hashes and must not
     * be mistaken for them. The importer will replace them with a real digest.
     */
    contentHash: text('content_hash').notNull(),

    // NULL until the importer reads the real file off the NAS.
    originalPath: text('original_path'),
    originalName: text('original_name'),

    /** The archive's own name for the frame, shown in the viewer. */
    title: text('title'),

    // Both nullable on purpose: a photograph can belong to a trip without a
    // precise location yet, and to a location with no trip at all.
    tripId: text('trip_id').references(() => trips.id),
    locationId: text('location_id').references(() => locations.id),

    takenAt: text('taken_at'),
    takenAtOffset: text('taken_at_offset'),
    year: integer('year'),
    month: integer('month'),
    gpsLat: real('gps_lat'),
    gpsLng: real('gps_lng'),

    width: integer('width'),
    height: integer('height'),
    aspectRatio: real('aspect_ratio'),
    /** `landscape` | `portrait` | `square` */
    orientation: text('orientation'),
    /**
     * The EXIF Orientation tag, 1–8, or NULL when absent.
     *
     * Kept because it is the only record of how the frame should be turned, and
     * the thumbnail step will need it. Reading it at import time means that step
     * never has to go back to the originals — which, once they live on the NAS,
     * is the expensive thing to do.
     *
     * Range is enforced by `db:check` rather than a CHECK constraint: adding one
     * to an existing table forces SQLite to rebuild it, and that is not worth
     * the risk for a value the scanner produces from a fixed vocabulary.
     */
    exifOrientation: integer('exif_orientation'),

    cameraMake: text('camera_make'),
    cameraModel: text('camera_model'),
    lens: text('lens'),
    focalLength: real('focal_length'),
    aperture: real('aperture'),
    shutterSpeed: text('shutter_speed'),
    iso: integer('iso'),

    durationMs: integer('duration_ms'),
    /** SQLite has no boolean type; these are 0/1. */
    hasPoster: integer('has_poster').notNull().default(0),
    previewReady: integer('preview_ready').notNull().default(0),

    isFavorite: integer('is_favorite').notNull().default(0),
    rating: integer('rating'),
    caption: text('caption'),
    sortOrder: integer('sort_order').notNull().default(0),

    /** Raw EXIF as JSON, kept so filters never need to re-read the originals. */
    rawExif: text('raw_exif'),
    ...timestamps,
  },
  (table) => [
    check('media_kind_check', sql`${table.kind} in ('photo', 'video')`),
    index('media_trip_sort_idx').on(table.tripId, table.sortOrder),
    index('media_location_id_idx').on(table.locationId),
    index('media_taken_at_idx').on(table.takenAt),
    /*
     * A file's content hash is its identity for import. Unique, not merely
     * indexed: the index makes lookups fast, but only the constraint stops a
     * retried or concurrent import from registering the same bytes twice.
     *
     * Seed rows are unaffected — their hashes are `seed:<id>`, a namespace that
     * cannot collide with a 64-character hex digest.
     *
     * The name deliberately differs from the plain index it replaces:
     * drizzle-kit diffs indexes by name, so reusing `media_content_hash_idx`
     * would look unchanged and silently leave the database without the
     * constraint the schema claims.
     */
    uniqueIndex('media_content_hash_unique_idx').on(table.contentHash),
    /*
     * And a path holds one file. SQLite treats NULLs as distinct in a unique
     * index, so the seed rows — all of which have no path — coexist freely.
     *
     * Note the consequence for import: "same path, different hash" can no
     * longer be recorded as a second row. A file whose contents changed under
     * an existing path must be reconciled, not appended.
     */
    uniqueIndex('media_original_path_idx').on(table.originalPath),
    // No index on gps_lat/gps_lng yet: every row is NULL until the importer
    // reads real coordinates, and an index over a column of NULLs would only
    // cost writes. Add a bounding-box index when GPS actually lands.
  ],
)

/* --------------------------------------------------------------------------
   Path-level index state (Phase 2B-3)
   --------------------------------------------------------------------------
   `media` remains the content/user table: one row per unique SHA-256, one
   path in its legacy `original_path`. The tables below add run-scoped scan
   evidence and a path-level file index. They are additive: no existing column
   is altered, and the 88 seed rows are untouched.

   All paths in these tables are archive-relative POSIX paths, e.g.
   `Original/202306-xinjiang/IMG_001.ARW`. No case folding or Unicode
   normalisation is applied; the scanner's stored spelling is authoritative.
   -------------------------------------------------------------------------- */

/**
 * One scan attempt.
 *
 * `root` is archive-relative; `archiveRoot` is the absolute mount used for the
 * run and exists only for diagnostics. `coverageComplete` means complete over
 * the agreed index scope, not over skipped hidden directories, skipped
 * `node_modules`, or symlinked subtrees. `clean` adds "no errors" to that.
 */
export const scanRuns = sqliteTable(
  'scan_runs',
  {
    id: text('id').primaryKey(),
    archiveRoot: text('archive_root').notNull(),
    root: text('root').notNull(),
    mode: text('mode').notNull(),
    status: text('status').notNull(),
    /** Serialises every indexer run, including different roots. */
    lockScope: text('lock_scope').notNull().default('media-index'),
    /**
     * No traversal/plan/hash/metadata errors. Content changes and duplicate
     * paths are reported separately; clean is not "archive unchanged".
     */
    clean: integer('clean').notNull().default(0),
    /**
     * Complete over this run's declared `root`. Only `root='Original'` can
     * claim full-Original coverage.
     */
    coverageComplete: integer('coverage_complete').notNull().default(0),
    scannerVersion: text('scanner_version').notNull(),
    startedAt: text('started_at').notNull(),
    finishedAt: text('finished_at'),
    filesSeen: integer('files_seen').notNull().default(0),
    supportedSeen: integer('supported_seen').notNull().default(0),
    unsupportedSeen: integer('unsupported_seen').notNull().default(0),
    symlinksSkipped: integer('symlinks_skipped').notNull().default(0),
    directoriesSeen: integer('directories_seen').notNull().default(0),
    errors: integer('errors').notNull().default(0),
    missingCandidates: integer('missing_candidates').notNull().default(0),
    missingMarked: integer('missing_marked').notNull().default(0),
    diagnosticsJson: text('diagnostics_json'),
    resumedFromRunId: text('resumed_from_run_id').references(
      (): AnySQLiteColumn => scanRuns.id,
      { onDelete: 'restrict' },
    ),
    missingReconciledAt: text('missing_reconciled_at'),
    ...timestamps,
  },
  (table) => [
    check(
      'scan_runs_mode_check',
      sql`${table.mode} in ('full', 'inventory')`,
    ),
    check(
      'scan_runs_status_check',
      sql`${table.status} in ('running', 'completed', 'failed', 'interrupted')`,
    ),
    check(
      'scan_runs_clean_values_check',
      sql`${table.clean} in (0, 1) and ${table.coverageComplete} in (0, 1)`,
    ),
    check(
      'scan_runs_finished_check',
      sql`${table.status} = 'running' or ${table.finishedAt} is not null`,
    ),
    check(
      'scan_runs_coverage_running_check',
      sql`${table.coverageComplete} = 0 or ${table.status} <> 'running'`,
    ),
    check(
      'scan_runs_clean_check',
      sql`${table.clean} = 0 or (${table.status} = 'completed' and ${table.coverageComplete} = 1 and ${table.errors} = 0)`,
    ),
    index('scan_runs_root_idx').on(table.root),
    index('scan_runs_status_idx').on(table.status),
    index('scan_runs_started_at_idx').on(table.startedAt),
    // One running indexer for the whole lock scope. A partial unique index on
    // `root` alone would allow `Original` and `Original/subdir` to run at once.
    uniqueIndex('scan_runs_one_running_idx')
      .on(table.lockScope)
      .where(sql`${table.status} = 'running'`),
  ],
)

/**
 * Per-directory coverage evidence for one run.
 *
 * `ok` means `readdir` succeeded; `error` means it failed; `skipped` means the
 * directory was deliberately not entered (hidden entries, `node_modules`).
 * A missing-reconciliation candidate must have an `ok` row for every ancestor;
 * `error` or `skipped` ancestors exclude it.
 */
export const scanRunDirectories = sqliteTable(
  'scan_run_directories',
  {
    runId: text('run_id')
      .notNull()
      .references(() => scanRuns.id, { onDelete: 'restrict' }),
    relativePath: text('relative_path').notNull(),
    status: text('status').notNull(),
    entriesSeen: integer('entries_seen').notNull().default(0),
    skipReason: text('skip_reason'),
    error: text('error'),
  },
  (table) => [
    primaryKey({ columns: [table.runId, table.relativePath] }),
    check(
      'scan_run_directories_status_check',
      sql`${table.status} in ('ok', 'error', 'skipped')`,
    ),
    check(
      'scan_run_directories_error_check',
      sql`${table.status} <> 'error' or ${table.error} is not null`,
    ),
    check(
      'scan_run_directories_skip_check',
      sql`${table.status} <> 'skipped' or ${table.skipReason} is not null`,
    ),
    index('scan_run_directories_status_idx').on(table.runId, table.status),
  ],
)

/**
 * Per-run evidence for entries that are not ordinary indexed media: symlinks,
 * lstat/type failures, unsupported extensions, and explicitly ignored hidden
 * entries. None of these rows can become a `media_files` row.
 */
export const scanRunEntries = sqliteTable(
  'scan_run_entries',
  {
    runId: text('run_id')
      .notNull()
      .references(() => scanRuns.id, { onDelete: 'restrict' }),
    relativePath: text('relative_path').notNull(),
    kind: text('kind').notNull(),
    message: text('message'),
    extension: text('extension'),
    sizeBytes: integer('size_bytes'),
  },
  (table) => [
    primaryKey({ columns: [table.runId, table.relativePath, table.kind] }),
    check(
      'scan_run_entries_kind_check',
      sql`${table.kind} in ('symlink', 'lstat_error', 'unsupported', 'ignored')`,
    ),
    index('scan_run_entries_kind_idx').on(table.runId, table.kind),
    index('scan_run_entries_path_idx').on(table.relativePath),
  ],
)

/**
 * Path-level file index.
 *
 * `media_files` is authoritative for path state. `media.original_path` remains
 * a compatibility field: the indexer writes it only when inserting a new
 * `media` row (first path) and never updates it.
 *
 * Status invariants that SQLite can check are encoded below. Cross-table ones
 * are enforced by the future indexer and audited by `db-check`:
 *   - indexed / metadata_failed: observed_hash = media.content_hash
 *   - changed: observed_hash != media.content_hash
 *   - missing: only written by a completed, clean, full-coverage run
 */
export const mediaFiles = sqliteTable(
  'media_files',
  {
    id: text('id').primaryKey(),
    mediaId: text('media_id').references(() => media.id, {
      onDelete: 'restrict',
    }),
    /**
     * The trip this *path* belongs to.
     *
     * `media.trip_id` is the content's primary trip. This column is separate
     * because identical bytes can live in two trip folders: the content row is
     * shared, but each original path still needs its own trip for display and
     * traceability. Nullable for rows created before this column existed and
     * for unscoped maintenance scans.
     */
    tripId: text('trip_id').references(() => trips.id, {
      onDelete: 'restrict',
    }),
    originalPath: text('original_path').notNull(),
    kind: text('kind').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    mtimeMs: integer('mtime_ms').notNull(),
    status: text('status').notNull(),
    /** Most recent successfully computed full SHA-256, if any. */
    observedHash: text('observed_hash'),
    firstSeenAt: text('first_seen_at').notNull(),
    lastSeenAt: text('last_seen_at').notNull(),
    firstSeenRunId: text('first_seen_run_id')
      .notNull()
      .references(() => scanRuns.id, { onDelete: 'restrict' }),
    lastSeenRunId: text('last_seen_run_id')
      .notNull()
      .references(() => scanRuns.id, { onDelete: 'restrict' }),
    lastAttemptRunId: text('last_attempt_run_id').references(
      () => scanRuns.id,
      { onDelete: 'restrict' },
    ),
    hashVerifiedAt: text('hash_verified_at'),
    hashVerifiedRunId: text('hash_verified_run_id').references(
      () => scanRuns.id,
      { onDelete: 'restrict' },
    ),
    /**
     * Last successful metadata verification for the content referenced by
     * `media_id`. For `changed`, `observed_hash` describes new bytes while
     * `media_id` still points at the old accepted content, so this timestamp
     * is not a verification of the new bytes.
     */
    metadataVerifiedAt: text('metadata_verified_at'),
    metadataVerifiedRunId: text('metadata_verified_run_id').references(
      () => scanRuns.id,
      { onDelete: 'restrict' },
    ),
    missingAt: text('missing_at'),
    missingRunId: text('missing_run_id').references(() => scanRuns.id, {
      onDelete: 'restrict',
    }),
    lastError: text('last_error'),
    lastErrorAt: text('last_error_at'),
    lastErrorRunId: text('last_error_run_id').references(() => scanRuns.id, {
      onDelete: 'restrict',
    }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('media_files_original_path_idx').on(table.originalPath),
    index('media_files_media_id_idx').on(table.mediaId),
    /**
     * Trip-scoped gallery queries resolve `media_files` by trip and then by
     * content. The composite index serves that lookup; the leading column also
     * serves a plain `where trip_id = ?`.
     */
    index('media_files_trip_media_idx').on(table.tripId, table.mediaId),
    index('media_files_status_idx').on(table.status),
    index('media_files_last_seen_run_idx').on(table.lastSeenRunId),
    index('media_files_status_last_seen_idx').on(
      table.status,
      table.lastSeenRunId,
    ),
    index('media_files_missing_run_idx').on(table.missingRunId),
    check(
      'media_files_kind_check',
      sql`${table.kind} in ('photo', 'video')`,
    ),
    check(
      'media_files_status_check',
      sql`${table.status} in ('new', 'indexed', 'metadata_failed', 'changed', 'hash_failed', 'missing')`,
    ),
    check(
      'media_files_observed_hash_check',
      sql`${table.observedHash} is null or (length(${table.observedHash}) = 64 and ${table.observedHash} not glob '*[^0-9a-f]*')`,
    ),
    check(
      'media_files_new_check',
      sql`${table.status} <> 'new' or (${table.mediaId} is null and ${table.observedHash} is null and ${table.hashVerifiedAt} is null and ${table.metadataVerifiedAt} is null)`,
    ),
    check(
      'media_files_identity_check',
      sql`${table.status} not in ('indexed', 'metadata_failed', 'changed') or (${table.mediaId} is not null and ${table.observedHash} is not null and ${table.hashVerifiedAt} is not null)`,
    ),
    check(
      'media_files_indexed_metadata_check',
      sql`${table.status} <> 'indexed' or ${table.metadataVerifiedAt} is not null`,
    ),
    check(
      'media_files_error_check',
      sql`${table.status} not in ('hash_failed', 'metadata_failed') or ${table.lastError} is not null`,
    ),
    check(
      'media_files_attempt_check',
      sql`${table.status} not in ('hash_failed', 'metadata_failed') or ${table.lastAttemptRunId} is not null`,
    ),
    check(
      'media_files_missing_pair_check',
      sql`(${table.status} = 'missing' and ${table.missingAt} is not null and ${table.missingRunId} is not null) or (${table.status} <> 'missing' and ${table.missingAt} is null and ${table.missingRunId} is null)`,
    ),
    check(
      'media_files_missing_run_check',
      sql`${table.status} <> 'missing' or ${table.lastSeenRunId} <> ${table.missingRunId}`,
    ),
  ],
)
