import { OVERVIEW_DIAMETER_AT_ZOOM_0 } from '@/lib/map/style'
import type { MapInset } from '@/lib/types/travel'

/** Below this the viewport counts as a phone, and the globe is framed to fit. */
const NARROW_WIDTH = 768

type Insets = { top: number; right: number; bottom: number; left: number }

/**
 * How large the globe should be drawn, in CSS pixels.
 *
 * On a laptop this is deliberately larger than the viewport is tall, so the
 * globe reads as the subject of the page rather than as a picture placed inside
 * a frame. On a phone it is tied to the width instead, because a globe sized to
 * the height would put the edge markers off-screen.
 */
export function overviewDiameter(width: number, height: number): number {
  if (width > height && height <= 520) return Math.min(width * 0.52, height * 0.79)
  if (width < NARROW_WIDTH) {
    /*
     * Sized to the width, because the countries nearest the limb sit roughly
     * 0.65 diameters from the centre — a globe that merely fills a phone's
     * width pushes Japan and Thailand off the screen edge entirely. At this
     * size all of them stay in frame.
     */
    return Math.min(width * 0.7, height * 0.4)
  }

  return Math.min(Math.max(height * 1.14, 850), 1050, width * 0.84)
}

export function overviewZoom(width: number, height: number): number {
  return Math.log2(overviewDiameter(width, height) / OVERVIEW_DIAMETER_AT_ZOOM_0)
}

/**
 * Insetting the left edge shifts the globe right, clearing the archive counts
 * in the bottom-left corner; the horizontal offset alone is enough for that.
 *
 * The vertical inset pushes the globe *down*, not up. It is already taller than
 * the viewport, and the countries nearest the top of the disc — Iceland sits
 * close to the limb — are the ones at risk of being cut off.
 */
export function overviewPadding(
  width: number,
  height: number,
): Insets | undefined {
  if (width < NARROW_WIDTH || height <= 520) return undefined

  return {
    top: Math.round(height * 0.1),
    right: 0,
    bottom: 0,
    left: Math.round(width * 0.15),
  }
}

/** Width of the country/city panel (`w-[26rem]`) plus its `left-10` margin. */
const PANEL_INSET = 416 + 40

/**
 * Insets that keep a framed subject clear of the content layer.
 *
 * On a phone both content layers become sheets rising from the bottom, so the
 * map that is actually visible is a strip across the top and the inset has to
 * come off the bottom instead of the side.
 */
export function insetPadding(
  inset: MapInset,
  width: number,
  height: number,
): Insets {
  if (inset === 'column' && width >= 768 && width <= 1180 && height >= width) {
    return { top: 90, right: 40, bottom: Math.round(height * 0.73) + 12, left: 40 }
  }
  if (inset === 'column' && width < 768 && height > width && height <= 670) {
    return { top: 48, right: 24, bottom: Math.min(Math.round(height * 0.81), height - 80), left: 24 }
  }
  if (width < NARROW_WIDTH) {
    // `column` (the trip gallery) rises higher than the country/city sheet.
    const covered = inset === 'column' ? 0.73 : 0.64
    const bottom = Math.round(height * covered)
    return {
      // Clear the masthead while leaving room to fit the map on short screens.
      top: Math.max(0, Math.min(96, height - bottom - 48)),
      right: 24,
      bottom,
      left: 24,
    }
  }

  if (height <= 520 && inset === 'column') {
    return { top: 32, right: 32, bottom: 32, left: 32 }
  }
  if (inset === 'panel') {
    return { top: 80, right: 80, bottom: 80, left: PANEL_INSET + 24 }
  }

  const share = width >= 1024 ? 0.58 : 0.64
  return {
    top: 150,
    right: 90,
    bottom: 130,
    left: Math.round(width * share) + 32,
  }
}
