'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { Marker as MapLibreMarker } from 'maplibre-gl'
import { useMap } from '@/components/map/map-context'

type Entry = {
  marker: MapLibreMarker
  element: HTMLElement
  lng: number
  lat: number
  interactive: boolean
  href?: string
  label: string
}

/** `margin` keeps labels from merely touching, which reads as a collision too. */
function overlaps(a: DOMRect, b: DOMRect, margin = 0): boolean {
  return (
    a.left - margin < b.right &&
    a.right + margin > b.left &&
    a.top - margin < b.bottom &&
    a.bottom + margin > b.top
  )
}

const LABEL_MARGIN = 7

// A label or a neighbouring button's padded touch target can sit on top of
// another dot. Rank by the displayed centres, including after a zoom or pan.
function pickDots(entries: Iterable<Entry>, x: number, y: number) {
  const hits: { href: string; label: string; distance: number }[] = []
  for (const { href, label, element } of entries) {
    if (!href || element.dataset.offscreen === 'true') continue
    const box = element.getBoundingClientRect()
    if (!box.width || !box.height) continue
    const distance = Math.hypot(x - box.left - box.width / 2, y - box.top - box.height / 2)
    if (distance <= 16) hits.push({ href, label, distance })
  }
  hits.sort((a,b) => a.distance - b.distance)
  return hits.filter(hit => hit.distance <= hits[0].distance + 9)
}

/**
 * Beyond this many degrees from the point the globe is facing, a marker is on
 * the far side of the planet. MapLibre still projects it — onto the near face —
 * so without this it would appear to sit somewhere it does not.
 */
const FAR_SIDE_DEGREES = 88

/** Above this zoom MapLibre has flattened the globe into a Mercator map. */
const GLOBE_MAX_ZOOM = 5

function centralAngle(
  lng1: number,
  lat1: number,
  lng2: number,
  lat2: number,
): number {
  const d = Math.PI / 180
  const cosine =
    Math.sin(lat1 * d) * Math.sin(lat2 * d) +
    Math.cos(lat1 * d) * Math.cos(lat2 * d) * Math.cos((lng2 - lng1) * d)

  return Math.acos(Math.min(1, Math.max(-1, cosine))) / d
}

function labelPrefix(kind: string): string {
  if (kind === 'city') return 'City'
  if (kind === 'location') return 'Visited'
  if (kind === 'landmark') return 'Landmark'
  return 'Country'
}

/**
 * Places, as small quiet dots.
 *
 * Markers that lead somewhere are real `<button>` elements, so they are
 * keyboard focusable and carry an accessible name; markers that are only
 * annotation — landmarks, and the places you photographed, which have no page
 * of their own yet — are spans with a `role="img"`, and are not in the tab
 * order at all.
 *
 * Shared ids keep their elements across routes. Leaving the globe removes
 * all country buttons, including their hit areas and keyboard focus targets.
 */
export function MapMarkers() {
  const { map, loaded, markers } = useMap()
  const router = useRouter()
  const entries = useRef(new Map<string, Entry>())
  const chooser = useRef<HTMLDialogElement>(null)
  const [choices, setChoices] = useState<ReturnType<typeof pickDots>>([])

  useEffect(() => {
    if (choices.length > 1) chooser.current?.showModal()
  }, [choices])

  useEffect(() => {
    chooser.current?.close()
  }, [markers])

  /**
   * Decides which labels are shown, and which markers exist at all.
   *
   * Because the labels are DOM elements, MapLibre's own label collision
   * detection does not apply to them — at world zoom, France, Italy, and
   * Iceland would print on top of one another. Markers are processed in the
   * order the scene lists them, so the more important layers claim their space
   * first and the annotations give way.
   */
  const resolveVisibility = useCallback(() => {
    const taken: DOMRect[] = []
    const edge = window.innerWidth - LABEL_MARGIN

    const center = map?.getCenter()
    const onGlobe = map ? map.getZoom() < GLOBE_MAX_ZOOM : false

    const viewportWidth = window.innerWidth
    const viewportHeight = window.innerHeight

    const visible: HTMLElement[] = []
    for (const entry of entries.current.values()) {
      const { element } = entry
      const box = element.getBoundingClientRect()

      const farSide =
        onGlobe &&
        center !== undefined &&
        centralAngle(center.lng, center.lat, entry.lng, entry.lat) > FAR_SIDE_DEGREES

      /*
       * A marker just past the edge would otherwise leave its label stranded
       * half off-screen — flipped to the inside, but still clipped, because the
       * dot it belongs to is the thing that is out of view. Past the edge the
       * whole marker goes, and comes back when you pan.
       */
      const beyondEdge =
        box.right < 0 ||
        box.left > viewportWidth ||
        box.bottom < 0 ||
        box.top > viewportHeight

      if (farSide || beyondEdge) {
        element.dataset.offscreen = 'true'
        continue
      }
      element.dataset.offscreen = 'false'
      visible.push(element)
      taken.push(element.getBoundingClientRect())
    }

    // Reserve every dot first. A later marker must not be covered by the
    // label of an earlier one, even if the two names do not overlap.
    for (const element of visible) {
      const label = element.querySelector('.mk__label')
      if (!(label instanceof HTMLElement)) continue

      // A label to the right of a dot near the right edge would be clipped, so
      // it flips to the other side of the dot when it would not fit.
      element.dataset.labelSide = 'right'
      if (label.getBoundingClientRect().right > edge) {
        element.dataset.labelSide = 'left'
      }

      const labelRect = label.getBoundingClientRect()
      const collides = taken.some((rect) => overlaps(rect, labelRect, LABEL_MARGIN))

      element.dataset.labelHidden = String(collides)

      if (!collides) taken.push(labelRect)
    }
  }, [map])

  useEffect(() => {
    const store = entries.current

    return () => {
      store.forEach((entry) => entry.marker.remove())
      store.clear()
    }
  }, [])

  useEffect(() => {
    if (!map || !loaded) return

    const handleMoveEnd = () => resolveVisibility()
    handleMoveEnd()

    map.on('moveend', handleMoveEnd)

    return () => {
      map.off('moveend', handleMoveEnd)
    }
  }, [map, loaded, resolveVisibility])

  useEffect(() => {
    if (!map || !loaded) return

    let cancelled = false

    void (async () => {
      const maplibre = await import('maplibre-gl')
      if (cancelled) return

      const store = entries.current
      const next = new Map<string, Entry>()

      for (const marker of markers) {
        const interactive = Boolean(marker.href)
        const existing = store.get(marker.id)

        if (existing && existing.interactive === interactive && existing.element.dataset.kind === marker.kind &&
          existing.href === marker.href && existing.label === marker.label &&
          existing.lat === marker.lat && existing.lng === marker.lng) {
          existing.element.dataset.kind = marker.kind
          existing.element.dataset.active = String(marker.active ?? false)
          existing.element.dataset.showLabel = String(marker.showLabel ?? false)
          next.set(marker.id, existing)
          continue
        }
        existing?.marker.remove()

        const element = document.createElement(interactive ? 'button' : 'span')
        element.className = 'mk'
        element.dataset.kind = marker.kind
        element.dataset.active = String(marker.active ?? false)
        element.dataset.showLabel = String(marker.showLabel ?? false)

        const accessibleName = `${labelPrefix(marker.kind)}: ${marker.label}`
        element.setAttribute('aria-label', accessibleName)

        const dot = document.createElement('span')
        dot.className = 'mk__dot'

        const label = document.createElement('span')
        label.className = 'mk__label'
        label.textContent = marker.label

        element.append(dot, label)

        if (interactive && marker.href) {
          const button = element as HTMLButtonElement
          button.type = 'button'
          button.dataset.destination = marker.href
          button.addEventListener('click', (event) => {
            event.stopPropagation()
            const hits = event.detail === 0 ? [] : pickDots(entries.current.values(), event.clientX, event.clientY)
            if (hits.length > 1) {
              setChoices(hits)
              return
            }
            router.push(hits[0]?.href ?? (marker.href as string))
          })
        } else {
          // Annotation, not a control: named for assistive tech, not focusable.
          element.setAttribute('role', 'img')
        }

        next.set(marker.id, {
          element,
          lng: marker.lng,
          lat: marker.lat,
          interactive,
          href: marker.href,
          label: marker.label,
          marker: new maplibre.Marker({ element })
            .setLngLat([marker.lng, marker.lat])
            .addTo(map),
        })
      }

      store.forEach((entry, id) => {
        if (!next.has(id)) entry.marker.remove()
      })

      entries.current = next
      resolveVisibility()
    })()

    return () => {
      cancelled = true
    }
  }, [map, loaded, markers, router, resolveVisibility])

  return (
    <dialog className="map-choices" ref={chooser} aria-label="选择地图地点"
      onClose={() => setChoices([])}
      onClick={event => { if (event.target === event.currentTarget) chooser.current?.close() }}>
      <div>
        <header>
          <strong>选择地点</strong>
          <button type="button" aria-label="关闭" onClick={() => chooser.current?.close()}>×</button>
        </header>
        {choices.map(item => (
          <button type="button" key={item.href} onClick={() => {
            chooser.current?.close()
            router.push(item.href)
          }}>
            {item.label} <span aria-hidden="true">→</span>
          </button>
        ))}
      </div>
    </dialog>
  )
}
