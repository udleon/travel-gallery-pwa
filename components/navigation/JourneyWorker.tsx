'use client'

import { useEffect } from 'react'

export function JourneyWorker() {
  useEffect(() => {
    if (!window.isSecureContext || !('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/journey-sw.js', { scope: '/', updateViaCache: 'none' })
      .catch(() => console.warn('旅行相册离线提示页未启用'))
  }, [])
  return null
}
