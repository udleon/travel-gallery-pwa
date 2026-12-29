import { desc, sql } from 'drizzle-orm'
import { getAppReadOnlyDatabase } from '@/lib/db/read-only'
import { trips } from '@/lib/db/schema'
import { mediaVariantUrl } from '@/lib/media/derivatives'

/** Mirrors getMediaByTrip's two membership paths without reading EXIF or file names. */
export function journeyIndex() {
  const belongs = sql`m.trip_id = "trips"."id" or exists (
    select 1 from media_files f where f.media_id=m.id and f.trip_id="trips"."id"
  )`
  const rows = getAppReadOnlyDatabase().select({
    slug: trips.slug, title: trips.title, date: trips.startDate,
    files: sql<number>`(select count(*) from media m where m.original_path is not null and (${belongs}))`,
    samples: sql<number>`(select count(*) from media m where m.original_path is null and (${belongs}))`,
    cover: sql<string | null>`(select m.id from media m where m.original_path is not null
      and m.kind='photo' and (${belongs}) order by m.taken_at, m.sort_order limit 1)`,
  }).from(trips).orderBy(desc(trips.startDate)).all()
  return rows.map(r => ({
    ...r, cover: r.cover ? mediaVariantUrl(r.cover, 'thumb') : null,
  }))
}
