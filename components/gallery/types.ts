/**
 * What the gallery needs, already formatted.
 *
 * Built on the server from `Media` + `Location` so the client island receives
 * display-ready strings and no data-access code.
 */
export type GalleryPhoto = {
  id: string
  kind: 'photo' | 'video'
  title: string
  /** Place name shown under the frame, e.g. `Arashiyama`. */
  place: string
  /** Pre-formatted date, e.g. `APR 16, 2025`; `日期未知` when absent. */
  takenAt: string
  src: string
  thumbnail: string
  poster: string | null
  fileName: string | null
  /** Null when the stored dimensions are unknown. */
  width: number | null
  height: number | null
  cameraMake: string | null
  cameraModel: string | null
  lens: string | null
  focalLength: number | null
  aperture: number | null
  shutterSpeed: string | null
  iso: number | null
  durationMs: number | null
}
