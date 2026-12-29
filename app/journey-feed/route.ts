import { sql } from 'drizzle-orm'
import { getAppReadOnlyDatabase } from '@/lib/db/read-only'

// One read-only query for the viewer. No archive paths, filenames, GPS or image bytes.
export const dynamic = 'force-dynamic'
export function GET() {
  const rows = getAppReadOnlyDatabase().all(sql`
    select t.slug trip, t.title journey, k.slug nation, coalesce(k.name_zh,k.name_en) country,
           c.slug region, c.name_zh city, c.name_en cityEn,
           l.slug site, l.name_zh place, l.name_en placeEn,
           row_number() over (partition by t.id order by m.taken_at,m.sort_order,m.id) as tripPosition,
           m.id, m.title, m.width, m.height, m.taken_at takenAt, m.camera_model cameraModel,
           m.focal_length focalLength, m.aperture, m.shutter_speed shutterSpeed, m.iso
    from media m
      join locations l on l.id=m.location_id
      join cities c on c.id=l.city_id
      join countries k on k.id=c.country_id
      join trips t on (t.id=m.trip_id or exists(
        select 1 from media_files f where f.media_id=m.id and f.trip_id=t.id and f.status='indexed'))
      left join trip_cities tc on tc.city_id=c.id and tc.trip_id=t.id
    where m.kind='photo' and m.preview_ready=1 and m.original_path is not null
    order by t.start_date desc,t.slug,tc.seq,c.id,l.sort_order,l.id,m.sort_order,m.id
  `)
  return Response.json(rows, { headers: { 'Cache-Control': 'private, no-store' } })
}
