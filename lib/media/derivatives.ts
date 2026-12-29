/**
 * Derivative naming and response metadata, shared by the derive command, the
 * media route, and the server-side query layer.
 *
 * Deliberately free of `node:fs`, so a client component may import the URL
 * helper without pulling filesystem code into the browser bundle.
 */

export type MediaVariant = 'thumb' | 'large' | 'poster' | 'original'

export const MEDIA_VARIANTS: readonly MediaVariant[] = [
  'thumb',
  'large',
  'poster',
  'original',
]

export function isMediaVariant(value: string): value is MediaVariant {
  return (MEDIA_VARIANTS as readonly string[]).includes(value)
}

/**
 * Media ids are used as path segments on the NAS. They are also checked against
 * the database, but a strict character set keeps a malformed id from ever
 * becoming a filesystem fragment.
 */
export function isSafeMediaId(value: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(value)
}

/**
 * Archive-relative path of a generated derivative inside `Web/`.
 *
 * The media id is the filename, so the path is stable across runs and cannot
 * collide with another content record.
 */
export function derivedRelativePath(
  mediaId: string,
  variant: 'thumb' | 'large' | 'poster',
): string {
  if (!isSafeMediaId(mediaId)) {
    throw new Error('unsafe media id')
  }

  switch (variant) {
    case 'thumb':
      return `thumbnails/${mediaId}.jpg`
    case 'large':
      return `large/${mediaId}.jpg`
    case 'poster':
      return `video/${mediaId}.jpg`
  }
}

/** App URL for a media variant. The route resolves the id against the DB. */
export function mediaVariantUrl(
  mediaId: string,
  variant: MediaVariant,
): string {
  return `/media/${encodeURIComponent(mediaId)}/${variant}`
}

const CONTENT_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  avif: 'image/avif',
  gif: 'image/gif',
  bmp: 'image/bmp',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  m4v: 'video/x-m4v',
  webm: 'video/webm',
}

export function extensionOf(path: string): string {
  const slash = path.lastIndexOf('/')
  const basename = slash === -1 ? path : path.slice(slash + 1)
  const dot = basename.lastIndexOf('.')
  return dot > 0 ? basename.slice(dot + 1).toLowerCase() : ''
}

export function contentTypeForPath(path: string): string {
  return CONTENT_TYPES[extensionOf(path)] ?? 'application/octet-stream'
}

/** Input formats `sips` can turn into a JPEG preview on this platform. */
export const PHOTO_PREVIEW_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'webp',
  'tiff',
  'tif',
  'heic',
  'heif',
])

/** Video containers AVFoundation can read a poster frame from. */
export const VIDEO_POSTER_EXTENSIONS = new Set(['mp4', 'mov', 'm4v'])

/** Large enough for a lightbox on a high-density screen. */
export const LARGE_MAX_DIMENSION = 2560
/** Grid thumbnail. */
export const THUMB_MAX_DIMENSION = 960
