'use client'

import { useEffect, useRef, useState } from 'react'
import type { MouseEvent, PointerEvent } from 'react'
import { GalleryImage } from '@/components/gallery/GalleryItem'
import type { GalleryPhoto } from '@/components/gallery/types'
import {
  formatAperture,
  formatCamera,
  formatDurationMs,
  formatFileType,
  formatFocalLength,
  formatIso,
} from '@/lib/format'

type Point = { x: number; y: number }

function pointInFrame(event: MouseEvent<HTMLButtonElement>): Point {
  const box = event.currentTarget.getBoundingClientRect()
  const percent = (offset: number, size: number) =>
    Math.min(100, Math.max(0, (offset / size) * 100))

  return {
    x: percent(event.clientX - box.left, box.width),
    y: percent(event.clientY - box.top, box.height),
  }
}

export function GalleryStage({ photo, onStep }: { photo: GalleryPhoto; onStep?: (delta: number) => void }) {
  const [zoom, setZoom] = useState<Point | null>(null)
  const [playing, setPlaying] = useState(false)
  const [videoFailed, setVideoFailed] = useState(false)
  const pointerDown = useRef<Point | null>(null)
  const dragged = useRef(false)
  const preview = useRef<HTMLButtonElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const stop = useRef<HTMLButtonElement>(null)
  const title = photo.title || photo.place
  const isVideo = photo.kind === 'video'

  useEffect(() => {
    if (playing) (video.current ?? stop.current)?.focus({ preventScroll: true })
  }, [playing])

  function closePlayback() {
    setPlaying(false)
    requestAnimationFrame(() => preview.current?.focus({ preventScroll: true }))
  }

  function pan(event: PointerEvent<HTMLButtonElement>) {
    const start = pointerDown.current
    if (!zoom || !start || event.buttons !== 1) return
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 7) {
      dragged.current = true
      setZoom(pointInFrame(event))
    }
  }

  function activate(event: MouseEvent<HTMLButtonElement>) {
    if (dragged.current && event.detail > 0) return
    if (isVideo) {
      setVideoFailed(false)
      setPlaying(true)
      return
    }
    const atControl = (event.target as Element).closest('[data-zoom-control]')
    setZoom(zoom ? null : event.detail === 0 || atControl ? { x: 50, y: 50 } : pointInFrame(event))
  }

  return (
    <div
      data-gallery-stage
      className="relative min-h-0 flex-1 overflow-hidden rounded-xl border border-line bg-canvas-deep"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        if (playing) closePlayback()
        else if (zoom) setZoom(null)
      }}
    >
      {playing ? (
        <>
          {videoFailed ? (
            <p role="status" className="grid h-full place-items-center text-sm text-ink-muted">视频无法播放</p>
          ) : (
            <video
              ref={video}
              src={photo.src}
              poster={photo.poster ?? undefined}
              aria-label={title}
              autoPlay
              controls
              playsInline
              preload="metadata"
              className="h-full w-full object-contain"
              onError={() => {
                setVideoFailed(true)
                requestAnimationFrame(() => stop.current?.focus({ preventScroll: true }))
              }}
            />
          )}
          <button
            ref={stop}
            type="button"
            onClick={closePlayback}
            className="absolute right-3 top-3 min-h-11 rounded-full border border-white/30 bg-black/75 px-3 text-sm text-white hover:bg-black"
          >
            退出播放
          </button>
        </>
      ) : (
        <button
          ref={preview}
          type="button"
          aria-label={isVideo ? 'Play ' + title : (zoom ? 'Reset zoom: ' : 'Zoom photo: ') + title}
          aria-pressed={isVideo ? undefined : Boolean(zoom)}
          onClick={activate}
          onPointerDown={(event) => {
            dragged.current = false
            pointerDown.current = { x: event.clientX, y: event.clientY }
            if (event.isPrimary && event.button === 0 && (zoom || event.pointerType === 'touch')) {
              event.currentTarget.setPointerCapture(event.pointerId)
            }
          }}
          style={{ touchAction: zoom ? 'none' : 'pan-y pinch-zoom' }}
          onPointerCancel={() => { pointerDown.current = null }}
          onPointerUp={event => {
            const start = pointerDown.current
            pointerDown.current = null
            if (!start || zoom || !onStep || !event.isPrimary || event.pointerType !== 'touch') return
            const dx = event.clientX - start.x
            const dy = event.clientY - start.y
            if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.5) {
              dragged.current = true
              event.preventDefault()
              onStep(dx < 0 ? 1 : -1)
            }
          }}
          onPointerMove={pan}
          className={'group absolute inset-0 block h-full w-full select-none ' +
            (isVideo ? 'cursor-pointer' : zoom ? 'touch-none cursor-grab active:cursor-grabbing' : 'cursor-zoom-in')}
        >
          <span
            className="pointer-events-none absolute inset-0 block motion-safe:transition-transform motion-safe:duration-150"
            style={zoom ? {
              transform: 'scale(2)',
              transformOrigin: zoom.x + '% ' + zoom.y + '%',
            } : undefined}
          >
            <GalleryImage photo={photo} featured />
          </span>
          {isVideo ? (
            <span aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center">
              <span className="grid size-14 place-items-center rounded-full border border-white/30 bg-black/60 text-xl text-white transition-colors group-hover:bg-black/80">
                ▶
              </span>
            </span>
          ) : (
            <span
              data-zoom-control
              aria-hidden="true"
              className="absolute bottom-3 right-3 grid min-h-11 place-items-center rounded-full border border-white/30 bg-black/65 px-3 text-sm text-white transition-colors group-hover:bg-black/90"
            >
              {zoom ? '还原' : '放大'}
            </span>
          )}
        </button>
      )}
    </div>
  )
}

export function MediaDetails({ photo }: { photo: GalleryPhoto }) {
  const isVideo = photo.kind === 'video'
  const metadata = [
    { label: 'File', value: photo.fileName },
    { label: 'Type', value: formatFileType(photo.fileName) ?? (isVideo ? 'VIDEO' : 'PHOTO') },
    { label: 'Captured', value: photo.takenAt },
    { label: 'Place', value: photo.place },
    { label: 'Camera', value: formatCamera(photo.cameraMake, photo.cameraModel) },
    { label: 'Lens', value: photo.lens },
    { label: 'Focal', value: formatFocalLength(photo.focalLength) },
    { label: 'Aperture', value: formatAperture(photo.aperture) },
    { label: 'Shutter', value: photo.shutterSpeed },
    { label: 'ISO', value: formatIso(photo.iso) },
    ...(isVideo ? [{ label: 'Duration', value: formatDurationMs(photo.durationMs) }] : []),
    {
      label: 'Size',
      value: photo.width && photo.height ? photo.width + ' × ' + photo.height : null,
    },
  ].filter((entry): entry is { label: string; value: string } => Boolean(entry.value))

  return (
    <details className="shrink-0">
      <summary className="flex min-h-11 cursor-pointer list-none items-center whitespace-nowrap rounded-full px-2 text-xs text-ink-muted transition-colors hover:bg-white/10 hover:text-ink [&::-webkit-details-marker]:hidden">
        拍摄信息
      </summary>
      <dl
        aria-label="Media details"
        className="absolute inset-x-0 bottom-full z-10 mb-2 ml-auto grid max-h-[min(36dvh,16rem)] w-full max-w-[23rem] gap-1.5 overflow-y-auto rounded-lg border border-line bg-canvas px-4 py-3 text-sm shadow-2xl"
      >
        {metadata.map(({ label, value }) => (
          <div key={label} className="grid grid-cols-[4rem_minmax(0,1fr)] gap-2">
            <dt className="text-ink-muted">{label}</dt>
            <dd className="break-words text-ink">{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  )
}
