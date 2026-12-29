import { createReadStream } from 'node:fs'
import { lstat } from 'node:fs/promises'
import type { Stats } from 'node:fs'
import { Readable } from 'node:stream'
import { getServableMedia } from '@/lib/db/queries'
import {
  resolveArchivePath,
  resolveWithinDirectory,
  validateArchiveRoot,
} from '@/lib/media/archive-root'
import {
  contentTypeForPath,
  derivedRelativePath,
  isMediaVariant,
  isSafeMediaId,
} from '@/lib/media/derivatives'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * Controlled media reader.
 *
 * The URL names a registered media id and a variant, never a path. The id is
 * resolved through the database, then through the archive-root validators, so
 * neither a crafted id nor a symlink can name an arbitrary NAS file.
 */

class MediaResponseError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
    this.name = 'MediaResponseError'
  }
}

type ServedFile = {
  absolutePath: string
  contentType: string
  cacheControl: string
  fileName: string
  info: Stats
}

type Range = { start: number; end: number }

function contentDisposition(fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_')
  return `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`
}

async function safeLstat(path: string): Promise<Stats | null> {
  try {
    return await lstat(path)
  } catch {
    return null
  }
}

async function resolveRequestedFile(
  id: string,
  variant: string,
): Promise<ServedFile> {
  if (!isSafeMediaId(id) || (variant !== 'uhd' && !isMediaVariant(variant))) {
    throw new MediaResponseError(404, 'not found')
  }

  const servable = await getServableMedia(id)
  if (!servable) {
    throw new MediaResponseError(404, 'not found')
  }

  let layout
  try {
    layout = await validateArchiveRoot()
  } catch {
    throw new MediaResponseError(500, 'archive is not configured')
  }

  let absolutePath: string

  if (variant === 'original') {
    if (!servable.originalPath.startsWith('Original/')) {
      throw new MediaResponseError(404, 'not found')
    }

    try {
      absolutePath = await resolveArchivePath(
        layout.root,
        servable.originalPath,
      )
    } catch {
      throw new MediaResponseError(404, 'not found')
    }
  } else {
    if (variant === 'poster' && servable.kind !== 'video') {
      throw new MediaResponseError(404, 'not found')
    }
    if (variant !== 'poster' && servable.kind !== 'photo') {
      throw new MediaResponseError(404, 'not found')
    }

    try {
      absolutePath = await resolveWithinDirectory(
        layout,
        'Web',
        variant === 'uhd' ? 'uhd/' + id + '.jpg' : derivedRelativePath(id, variant),
      )
    } catch {
      throw new MediaResponseError(404, 'not found')
    }
  }

  const info = await safeLstat(absolutePath)

  // A symlink is never served, even when it points inside the archive.
  if (!info || info.isSymbolicLink() || !info.isFile()) {
    throw new MediaResponseError(404, 'not found')
  }

  const fileName =
    servable.originalName ?? absolutePath.split('/').pop() ?? servable.id

  return {
    absolutePath,
    contentType: contentTypeForPath(absolutePath),
    cacheControl:
      variant === 'original'
        ? 'private, max-age=3600'
        : 'private, max-age=31536000, immutable',
    fileName,
    info,
  }
}

function parseRange(header: string | null, size: number): Range | null | 'invalid' {
  if (header === null) return null

  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!match) return 'invalid'

  const [, startText, endText] = match
  if (startText.length === 0 && endText.length === 0) return 'invalid'

  if (startText.length === 0) {
    const suffixLength = Number(endText)
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) return 'invalid'

    return {
      start: Math.max(size - suffixLength, 0),
      end: size - 1,
    }
  }

  const start = Number(startText)
  const requestedEnd = endText.length === 0 ? size - 1 : Number(endText)

  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(requestedEnd) ||
    start < 0 ||
    start >= size ||
    requestedEnd < start
  ) {
    return 'invalid'
  }

  return { start, end: Math.min(requestedEnd, size - 1) }
}

async function serve(
  request: Request,
  context: RouteContext<'/media/[id]/[variant]'>,
  headOnly: boolean,
): Promise<Response> {
  const { id, variant } = await context.params

  let file: ServedFile
  try {
    file = await resolveRequestedFile(id, variant)
  } catch (error) {
    if (error instanceof MediaResponseError) {
      return new Response(null, {
        status: error.status,
        headers: { 'Cache-Control': 'no-store' },
      })
    }

    console.error('media route failed', error)
    return new Response(null, {
      status: 500,
      headers: { 'Cache-Control': 'no-store' },
    })
  }

  const range = headOnly
    ? null
    : parseRange(request.headers.get('range'), file.info.size)

  if (range === 'invalid') {
    return new Response(null, {
      status: 416,
      headers: {
        'Accept-Ranges': 'bytes',
        'Content-Range': `bytes */${file.info.size}`,
        'Cache-Control': 'no-store',
      },
    })
  }

  const headers = new Headers({
    'Accept-Ranges': 'bytes',
    'Content-Type': file.contentType,
    'Cache-Control': process.env.JOURNEY_PRIVATE === '1' ? 'private, no-store' : file.cacheControl,
    'Last-Modified': file.info.mtime.toUTCString(),
    ETag: `W/"${file.info.size}-${Math.floor(file.info.mtimeMs)}"`,
    'X-Content-Type-Options': 'nosniff',
  })

  const status = range ? 206 : 200
  const start = range?.start ?? 0
  const end = range?.end ?? Math.max(file.info.size - 1, 0)
  const length = file.info.size === 0 ? 0 : end - start + 1

  headers.set('Content-Length', String(length))
  if (range) headers.set('Content-Range', `bytes ${start}-${end}/${file.info.size}`)
  if (variant === 'original') {
    headers.set('Content-Disposition', contentDisposition(file.fileName))
  }

  if (headOnly) {
    return new Response(null, { status, headers })
  }

  const nodeStream =
    file.info.size === 0
      ? createReadStream(file.absolutePath)
      : createReadStream(file.absolutePath, { start, end })

  return new Response(Readable.toWeb(nodeStream) as unknown as ReadableStream, {
    status,
    headers,
  })
}

export async function GET(
  request: Request,
  context: RouteContext<'/media/[id]/[variant]'>,
): Promise<Response> {
  return serve(request, context, false)
}

export async function HEAD(
  request: Request,
  context: RouteContext<'/media/[id]/[variant]'>,
): Promise<Response> {
  return serve(request, context, true)
}
