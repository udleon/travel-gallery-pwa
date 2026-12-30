import Script from 'next/script'
import type { Metadata, Viewport } from 'next'
import './globals.css'
import './journey.css'
import { JourneyWorker } from '@/components/navigation/JourneyWorker'
import { MapCanvas } from '@/components/map/MapCanvas'
import { MapCityDetail } from '@/components/map/MapCityDetail'
import { MapMarkers } from '@/components/map/MapMarkers'
import { MapProvider } from '@/components/map/map-context'
import { MapRoads } from '@/components/map/MapRoads'
import { MapRoute } from '@/components/map/MapRoute'
import { MapWater } from '@/components/map/MapWater'
import { SiteHeader } from '@/components/navigation/SiteHeader'

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0a0a0b',
}

export const metadata: Metadata = {
  applicationName: '旅行相册',
  appleWebApp: { capable: true, title: '旅行相册', statusBarStyle: 'black-translucent' },
  icons: { apple: [{ url: '/journey/icon-180.png', sizes: '180x180', type: 'image/png' }] },
  robots: { index: false, follow: false },
  title: {
    default: 'My Journey — A Personal Travel Archive',
    template: '%s — My Journey',
  },
  description:
    'A private archive of travel photographs, arranged by place and time.',
}

/**
 * The map is mounted here, once, and every route renders above it. Because a
 * layout is not remounted on navigation, moving from the world to a country to
 * a city keeps the same map instance — so the camera flies continuously
 * instead of the map being rebuilt at each step.
 */
export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="zh-CN" className="h-full">
      <body className="min-h-full">
        <JourneyWorker />
        <Script src="/journey/album-2774fd8c5388.js" strategy="afterInteractive" />
        <MapProvider>
          <div className="fixed inset-0 z-0">
            <MapCanvas />
          </div>

          <MapWater />
          <MapRoads />
          <MapCityDetail />
          <MapRoute />
          <MapMarkers />

          <div
            className="vignette pointer-events-none fixed inset-0 z-10"
            aria-hidden="true"
          />

          <SiteHeader />
          {children}
        </MapProvider>
      </body>
    </html>
  )
}
