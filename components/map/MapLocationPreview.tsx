'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import type { Popup } from 'maplibre-gl'
import { useMap } from '@/components/map/map-context'

type PreviewAlbum = { href: string; thumbnail: string; caption: string }

export function MapLocationPreview({
  lng,
  lat,
  name,
  album,
}: {
  lng: number
  lat: number
  name: string
  album?: PreviewAlbum
}) {
  const { map, loaded } = useMap()
  const router = useRouter()

  useEffect(() => {
    if (!map || !loaded) return

    let cancelled = false
    let popup: Popup | undefined
    void (async () => {
      const { Popup } = await import('maplibre-gl')
      if (cancelled) return

      const card = document.createElement(album ? 'a' : 'div')
      card.className = 'flex w-max max-w-52 items-center gap-2.5 rounded-lg border border-line bg-canvas p-1.5 pr-3 text-ink shadow-xl'

      if (album && card instanceof HTMLAnchorElement) {
        card.href = album.href
        card.classList.add('transition-colors', 'hover:border-accent', 'hover:bg-white/10')
        card.setAttribute('aria-label', name + '：查看地点相册')
        card.addEventListener('click', (event) => {
          event.stopPropagation()
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
          event.preventDefault()
          router.push(album.href, { scroll: false })
        })

        const thumbnail = document.createElement('img')
        thumbnail.alt = ''
        thumbnail.className = 'h-12 w-16 shrink-0 rounded-md bg-canvas-deep object-cover'
        thumbnail.addEventListener('error', () => thumbnail.remove(), { once: true })
        thumbnail.src = album.thumbnail
        card.append(thumbnail)
      }

      const copy = document.createElement('div')
      copy.className = 'min-w-0 py-1 pl-1'
      const title = document.createElement('p')
      title.className = 'truncate font-display text-base leading-tight'
      title.textContent = name
      const caption = document.createElement('p')
      caption.className = 'mt-0.5 text-xs leading-tight text-ink-muted'
      caption.textContent = album?.caption ?? '暂无关联影像'
      copy.append(title, caption)
      card.append(copy)

      popup = new Popup({
        className: 'poi-preview',
        closeButton: false,
        closeOnClick: false,
        focusAfterOpen: false,
        maxWidth: 'none',
        offset: 14,
        padding: { top: 12, bottom: 12, left: 12, right: 12 },
      })
        .setLngLat([lng, lat])
        .setDOMContent(card)
        .addTo(map)
    })()

    return () => {
      cancelled = true
      popup?.remove()
    }
  }, [album, lat, lng, loaded, map, name, router])

  return null
}
