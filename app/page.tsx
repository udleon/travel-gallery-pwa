import { JourneyIndex } from '@/components/navigation/JourneyIndex'
import { journeyIndex } from '@/lib/db/journey'
import { MapScene } from '@/components/map/MapScene'
import { Stat } from '@/components/panels/primitives'
import { getCountryMarkers } from '@/lib/data'
import { getArchiveStats } from '@/lib/db/queries'
import { WORLD_CAMERA } from '@/lib/map/style'

/*
 * Rendered per request. The world view reads the archive — its counts and its
 * country markers — so a prerendered copy would be a snapshot of the database
 * as it stood at build time, and would go on serving it after a re-seed. The
 * other routes are dynamic already by virtue of their parameters.
 */
export const dynamic = 'force-dynamic'

/** The index remains available even when WebGL or external map tiles are unavailable. */
export default async function WorldPage() {
  const [stats, markers] = await Promise.all([
    getArchiveStats(),
    getCountryMarkers(),
  ])

  const trips = journeyIndex()
  return (
    <>
      <MapScene
        camera={{ center: WORLD_CAMERA.center, overview: true }}
        markers={markers}
      />

      <section
        aria-label="Archive summary"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-20 p-6 md:p-10"
      >
        <div className="anim-rise pointer-events-auto max-w-lg">
          <p className="label">旅行足迹</p>

          <dl className="mt-5 flex flex-wrap gap-x-10 gap-y-5">
            <Stat label="国家" value={stats.countries} />
            <Stat label="地区" value={stats.cities} />
            <Stat label="行程" value={stats.trips} />
            <Stat label="影像" value={stats.photos} />
          </dl>

          <JourneyIndex trips={trips} />
        </div>
      </section>
    </>
  )
}
