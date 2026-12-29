import Link from 'next/link'
import type { ReactNode } from 'react'
import { Gallery } from '@/components/gallery/Gallery'
import type { GalleryPhoto } from '@/components/gallery/types'
import { formatDay, resolveMediaPlace } from '@/lib/format'
import type { Media } from '@/lib/types/travel'

/** Shared one-screen layout and media formatting for trip and place albums. */
export function AlbumPanel({
  title,
  subtitle,
  backHref,
  label,
  items,
  placeById,
  initialPhotoId,
  details,
}: {
  title: string
  subtitle?: string
  backHref: string
  label?: string
  items: Media[]
  placeById: Map<string, string>
  initialPhotoId?: string
  details?: ReactNode
}) {
  const photos: GalleryPhoto[] = items.map((item) => ({
    id: item.id,
    kind: item.kind,
    title: item.title,
    place: resolveMediaPlace(item.locationId, placeById),
    takenAt: formatDay(item.takenAt),
    src: item.src,
    thumbnail: item.thumbnail,
    poster: item.poster ?? null,
    fileName: item.fileName ?? null,
    width: item.width,
    height: item.height,
    cameraMake: item.cameraMake ?? null,
    cameraModel: item.cameraModel ?? null,
    lens: item.lens ?? null,
    focalLength: item.focalLength ?? null,
    aperture: item.aperture ?? null,
    shutterSpeed: item.shutterSpeed ?? null,
    iso: item.iso ?? null,
    durationMs: item.durationMs ?? null,
  }))

  return (
    <section
      aria-label={title}
      className="trip-veil fixed inset-x-0 bottom-0 top-[27vh] z-20 overflow-hidden border-t border-line md:inset-y-0 md:right-auto md:top-0 md:w-[64%] md:border-t-0 lg:w-[58%]"
    >
      <div className="flex h-full min-h-0 flex-col gap-2 px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-6 md:gap-3 md:px-8 md:pt-24 md:pb-4 lg:px-12 md:[@media(max-height:480px)]:gap-2 md:[@media(max-height:480px)]:pt-20 md:[@media(max-height:480px)]:pb-3">
        <header className="relative z-10 flex min-w-0 shrink-0 items-center gap-2 sm:gap-3">
          <Link
            href={backHref}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-line px-3 text-sm text-ink transition-colors hover:border-line-strong hover:bg-white/10"
          >
            <span aria-hidden="true">←</span> 返回地图
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-xl leading-tight text-ink sm:text-2xl">{title}</h1>
            {subtitle && <p className="truncate text-xs text-ink-muted">{subtitle}</p>}
          </div>
          {details}
        </header>
        <Gallery photos={photos} label={label} initialPhotoId={initialPhotoId} />
      </div>
    </section>
  )
}
