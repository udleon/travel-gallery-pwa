'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMap, type MapView } from '@/components/map/map-context'
import { insetPadding, overviewPadding, overviewZoom } from '@/lib/map/camera'

/**
 * Tells the persistent map what to show for the current route.
 *
 * A page renders `<MapScene camera={...} markers={...} />` and nothing else;
 * it never receives the map object. The props are serialised into a signature
 * so the effect fires on an actual change of place, not on every render.
 *
 * Fitting a trip's route is the one thing that cannot be decided on the server,
 * because the content layer covers a different share of the viewport on a phone
 * than on a desktop. When bounds are present the inset is therefore recomputed
 * here, where the viewport size is known.
 */
export function MapScene({ parent, ...props }: MapView & {
  parent?: { href: string; label: string; dismissPlace?: boolean }
}) {
  const { setView, map } = useMap()
  const router = useRouter()
  const href = parent?.href
  const dismissPlace = parent?.dismissPlace
  const signature = JSON.stringify(props)

  useEffect(() => {
    function applyScene() {
      const view = JSON.parse(signature) as MapView

      const { innerWidth: width, innerHeight: height } = window

      if (view.camera.overview) {
        view.camera = {
          ...view.camera,
          zoom: overviewZoom(width, height),
          padding: overviewPadding(width, height),
        }
      } else if (view.camera.inset) {
        view.camera = {
          ...view.camera,
          padding: insetPadding(view.camera.inset, width, height),
        }
      }

      setView(view)
    }
    applyScene()
    let timer = 0
    function resize() {
      window.clearTimeout(timer)
      timer = window.setTimeout(applyScene, 160)
    }
    window.addEventListener('resize', resize)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('resize', resize)
    }
  }, [signature, setView])

  // Follow the hierarchy even when this page was opened from a direct link.
  useEffect(() => {
    if (!href) return
    const up = () => router.push(href, { scroll: false })
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.repeat || event.defaultPrevented ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        event.isComposing || document.fullscreenElement || document.querySelector('dialog[open]')) return
      if (event.target instanceof Element &&
        event.target.closest('input,textarea,select,[contenteditable],[role="dialog"]')) return
      event.preventDefault()
      up()
    }
    function blankMap(event: { originalEvent: Event }) {
      if (event.originalEvent.target === map?.getCanvas() && !event.originalEvent.defaultPrevented) up()
    }
    window.addEventListener('keydown', escape)
    if (dismissPlace) map?.on('click', blankMap)
    return () => {
      window.removeEventListener('keydown', escape)
      if (dismissPlace) map?.off('click', blankMap)
    }
  }, [href, dismissPlace, map, router])

  if (!parent) return null
  return (
    <Link
      className="map-up"
      href={parent.href}
      scroll={false}
      prefetch={false}
      aria-keyshortcuts="Escape"
      aria-label={`返回${parent.label}`}
      title={`返回${parent.label} (Esc)`}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M20 12H4m7-7-7 7 7 7" stroke="currentColor" strokeWidth="1.7"
          strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span>返回{parent.label}</span>
    </Link>
  )
}
