'use client'

import { useEffect, useRef, useState } from 'react'
import { GalleryItem } from '@/components/gallery/GalleryItem'
import { GalleryStage, MediaDetails } from '@/components/gallery/GalleryStage'
import type { GalleryPhoto } from '@/components/gallery/types'

const arrowStyle =
  'grid size-11 shrink-0 place-items-center rounded-full border border-line text-ink transition-colors hover:border-line-strong hover:bg-white/10'

export function Gallery({
  photos,
  label = 'Trip gallery',
  initialPhotoId,
}: {
  photos: GalleryPhoto[]
  label?: string
  initialPhotoId?: string
}) {
  const [selectedIndex, setSelectedIndex] = useState(
    () => Math.max(0, photos.findIndex((photo) => photo.id === initialPhotoId)),
  )
  const thumbnailStrip = useRef<HTMLDivElement>(null)
  const index = Math.min(selectedIndex, photos.length - 1)
  const photo = photos[index]
  const memoryKey = useRef('')
  useEffect(() => {
    const key = 'journey:page:' + location.pathname + location.search
    if (memoryKey.current !== key) {
      memoryKey.current = key
      if (!initialPhotoId) {
        try {
          const last = sessionStorage.getItem(key)
          const stored = photos.findIndex(p => p.id === last)
          if (stored >= 0 && stored !== index) { setSelectedIndex(stored); return }
        } catch {}
      }
    }
    if (photo) try { sessionStorage.setItem(key,photo.id) } catch {}
  }, [photos, index, initialPhotoId, photo])

  useEffect(() => {
    const strip = thumbnailStrip.current
    const selected = strip?.querySelector('[aria-pressed="true"]')
    if (!strip || !selected) return

    const viewport = strip.getBoundingClientRect()
    const thumbnail = selected.getBoundingClientRect()
    if (thumbnail.left < viewport.left + 4) {
      strip.scrollBy({ left: thumbnail.left - viewport.left - 4 })
    } else if (thumbnail.right > viewport.right - 4) {
      strip.scrollBy({ left: thumbnail.right - viewport.right + 4 })
    }
  }, [index])

  if (!photo) {
    return <p className="mt-6 text-sm text-ink-muted">暂无照片或视频</p>
  }

  const title = photo.title || photo.place

  function step(delta: number) {
    setSelectedIndex((index + delta + photos.length) % photos.length)
  }

  return (
    <section
      aria-label={label}
      tabIndex={-1}
      className="flex min-h-0 flex-1 flex-col gap-2"
      onKeyDown={(event) => {
        if (event.target instanceof HTMLVideoElement || photos.length < 2) return
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        event.preventDefault()
        if (event.target instanceof Element && event.target.closest('[data-gallery-stage]')) {
          event.currentTarget.focus({ preventScroll: true })
        }
        step(event.key === 'ArrowLeft' ? -1 : 1)
      }}
    >
      <figure className="flex min-h-0 flex-1 flex-col gap-2">
        <GalleryStage key={photo.id} photo={photo} onStep={photos.length > 1 ? step : undefined} />

        <figcaption className="relative flex min-w-0 shrink-0 items-center gap-2">
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-base leading-tight text-ink sm:text-xl" title={title}>
              {title}
            </p>
            <p className="truncate text-xs text-ink-muted">
              {photo.place !== title ? photo.place + ' · ' : ''}{photo.takenAt}
            </p>
          </div>
          <MediaDetails photo={photo} />
          <div className="flex shrink-0 items-center gap-1">
            <span aria-live="polite" className="mr-1 whitespace-nowrap text-xs tabular-nums text-ink-muted">
              {index + 1} / {photos.length}
            </span>
            {photos.length > 1 && (
              <>
                <button type="button" aria-label="Previous preview" className={arrowStyle} onClick={() => step(-1)}>
                  ←
                </button>
                <button type="button" aria-label="Next preview" className={arrowStyle} onClick={() => step(1)}>
                  →
                </button>
              </>
            )}
          </div>
        </figcaption>
      </figure>

      <div
        ref={thumbnailStrip}
        role="group"
        aria-label="Album thumbnails"
        className="flex shrink-0 gap-2 overflow-x-auto overscroll-x-contain px-1 pb-1.5 pt-1 [scrollbar-width:thin] motion-safe:scroll-smooth sm:gap-3"
      >
        {photos.map((item, itemIndex) => (
          <GalleryItem
            key={item.id}
            photo={item}
            selected={itemIndex === index}
            onSelect={() => setSelectedIndex(itemIndex)}
          />
        ))}
      </div>
    </section>
  )
}
