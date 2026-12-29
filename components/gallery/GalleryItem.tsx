'use client'

/* eslint-disable @next/next/no-img-element -- Display images are already generated on the NAS. */

import { useState } from 'react'
import { formatDurationMs } from '@/lib/format'
import type { GalleryPhoto } from '@/components/gallery/types'

export function GalleryImage({ photo, featured = false }: { photo: GalleryPhoto; featured?: boolean }) {
  const [loadState, setLoadState] = useState<'initial' | 'thumbnail' | 'failed'>('initial')
  const isVideo = photo.kind === 'video'
  const initialSource = featured && !isVideo ? photo.src : photo.thumbnail

  if (loadState === 'failed') {
    return (
      <span className="grid h-full w-full place-items-center px-2 text-center text-xs text-ink-muted">
        {isVideo ? '视频预览不可用' : '图像预览不可用'}
      </span>
    )
  }

  return (
    <img
      src={loadState === 'thumbnail' ? photo.thumbnail : initialSource}
      alt=""
      loading={featured ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => setLoadState(
        loadState === 'initial' && initialSource !== photo.thumbnail ? 'thumbnail' : 'failed',
      )}
      className={featured
        ? 'anim-fade h-full w-full object-contain'
        : 'h-full w-full object-cover transition-transform duration-300 motion-safe:group-hover:scale-[1.04]'}
    />
  )
}

export function GalleryItem({
  photo,
  selected,
  onSelect,
}: {
  photo: GalleryPhoto
  selected: boolean
  onSelect: () => void
}) {
  const title = photo.title || photo.place
  const isVideo = photo.kind === 'video'
  const duration = formatDurationMs(photo.durationMs)

  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={'Preview ' + title + (isVideo ? ', video' : '')}
      onClick={onSelect}
      className={'group relative aspect-[16/10] h-[clamp(3rem,8.5dvh,5.75rem)] w-auto shrink-0 overflow-hidden rounded-lg border bg-canvas-deep text-left transition-[border-color,opacity] ' +
        (selected ? 'border-accent ring-1 ring-accent' : 'border-line opacity-80 hover:border-line-strong hover:opacity-100')}
    >
      <GalleryImage photo={photo} />
      <span
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-linear-to-t from-black/95 via-black/65 to-transparent px-2 pt-4 pb-1.5 text-xs leading-tight text-white"
      >
        {isVideo && <span className="shrink-0">▶</span>}
        <span className="min-w-0 flex-1 truncate">{title}</span>
        {isVideo && duration && <span className="shrink-0 tabular-nums">{duration}</span>}
      </span>
    </button>
  )
}
