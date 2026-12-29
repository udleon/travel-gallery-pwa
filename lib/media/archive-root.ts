import { constants } from 'node:fs'
import { access, lstat, realpath, stat } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'

/**
 * The archive root, and the only sanctioned way to turn a string into a path
 * inside it.
 *
 * A photograph's identity in the database is its path *within the archive* —
 * `Original/Photos/2025/...` — not its path on whichever machine happens to be
 * reading it. The same archive is currently reachable over SMB at
 * `/path/to/archive` and will live at `/archive` in the NAS
 * container, so an absolute path recorded now would be unresolvable there.
 *
 * Everything that needs a real filesystem path goes through this module. That
 * is the point: a relative path assembled by string concatenation somewhere
 * else is a path nobody validated.
 */

export const ARCHIVE_ROOT_ENV = 'ARCHIVE_ROOT'

/**
 * The archive's top-level directories.
 *
 * `Original`, `Import`, `Web` and `Database` are what make a directory a
 * TravelArchive root — without them it is just a folder that happens to have
 * the right name. `App` and `Backup` are recognised but not required.
 */
export const REQUIRED_ARCHIVE_DIRECTORIES = ['Original', 'Import', 'Web', 'Database'] as const
export const OPTIONAL_ARCHIVE_DIRECTORIES = ['App', 'Backup'] as const
export const ARCHIVE_DIRECTORIES = [
  ...REQUIRED_ARCHIVE_DIRECTORIES,
  ...OPTIONAL_ARCHIVE_DIRECTORIES,
] as const

export type ArchiveDirectory = (typeof ARCHIVE_DIRECTORIES)[number]

export class ArchiveRootError extends Error {}

export type ArchivePathErrorReason =
  | 'empty'
  | 'absolute'
  | 'drive-letter'
  | 'backslash'
  | 'traversal'
  | 'outside'
  | 'symlink-root'
  | 'symlink-escape'

export class ArchivePathError extends Error {
  constructor(
    readonly reason: ArchivePathErrorReason,
    message: string,
  ) {
    super(message)
    this.name = 'ArchivePathError'
  }
}

/** A validated archive root and its top-level directories, all absolute. */
export type ArchiveLayout = {
  root: string
  directories: Record<ArchiveDirectory, string>
  /** Directories that were present; optional ones may be absent. */
  present: ArchiveDirectory[]
}

/* --------------------------------------------------------------------------
   Root configuration and validation
   -------------------------------------------------------------------------- */

/**
 * The configured root, absolute. Throws when it is not set.
 *
 * There is deliberately no default. Falling back to the project directory or
 * the working directory would produce paths that look plausible and point at
 * the wrong tree — and a wrong `original_path` is written once and believed
 * forever.
 */
export function resolveArchiveRoot(): string {
  const configured = process.env[ARCHIVE_ROOT_ENV]?.trim()

  if (!configured) {
    throw new ArchiveRootError(
      `${ARCHIVE_ROOT_ENV} is not set. Archive-relative paths cannot be derived without it.`,
    )
  }

  return resolve(configured)
}

async function isDirectory(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory()
  } catch {
    return false
  }
}

/**
 * Confirms the configured root is a TravelArchive, and returns its layout.
 *
 * Checked in the order a person would check it — does it exist, is it a
 * directory, can we read it, does it contain the directories that make it an
 * archive — so the error names the first thing that is actually wrong rather
 * than a generic failure.
 */
export async function validateArchiveRoot(configured?: string): Promise<ArchiveLayout> {
  const root = configured ? resolve(configured) : resolveArchiveRoot()

  let stats
  try {
    stats = await stat(root)
  } catch {
    throw new ArchiveRootError(`archive root does not exist: ${root}`)
  }

  if (!stats.isDirectory()) {
    throw new ArchiveRootError(`archive root is not a directory: ${root}`)
  }

  try {
    await access(root, constants.R_OK)
  } catch {
    throw new ArchiveRootError(`archive root is not readable: ${root}`)
  }

  const missing: ArchiveDirectory[] = []
  const present: ArchiveDirectory[] = []
  const directories = {} as Record<ArchiveDirectory, string>

  for (const name of ARCHIVE_DIRECTORIES) {
    const path = join(root, name)
    directories[name] = path
    if (await isDirectory(path)) present.push(name)
    else missing.push(name)
  }

  const requiredMissing = missing.filter((name) =>
    (REQUIRED_ARCHIVE_DIRECTORIES as readonly string[]).includes(name),
  )

  if (requiredMissing.length > 0) {
    throw new ArchiveRootError(
      `not a TravelArchive root: ${root} is missing ${requiredMissing
        .map((name) => `${name}/`)
        .join(', ')}`,
    )
  }

  return { root, directories, present }
}

/* --------------------------------------------------------------------------
   Safe path resolution
   -------------------------------------------------------------------------- */

/**
 * The deepest existing ancestor of `path`, canonicalised.
 *
 * Used instead of `realpath(path)` because the target usually does not exist
 * yet — a path being resolved for a future write. Resolving the nearest
 * existing ancestor is what catches a symlinked directory in the middle of the
 * path: `Original/link -> /etc` resolves `Original/link/passwd` to `/etc/passwd`
 * even though the file itself is absent.
 */
async function realPathOfNearestExisting(path: string): Promise<string> {
  let current = path

  for (;;) {
    try {
      return await realpath(current)
    } catch {
      const parent = dirname(current)
      if (parent === current) return current
      current = parent
    }
  }
}

/** True when `candidate` is the archive root or sits inside it. */
export function isInsideArchive(archiveRoot: string, candidate: string): boolean {
  const path = relative(resolve(archiveRoot), resolve(candidate))

  return path.length === 0 || (!path.startsWith('..') && !isAbsolute(path))
}

/** Splits an archive-relative path into segments, rejecting anything malformed. */
function checkedSegments(relativePath: string): string[] {
  if (relativePath.length === 0) {
    throw new ArchivePathError('empty', 'path is empty')
  }

  if (relativePath.includes('\\')) {
    // A Windows separator is not an archive-relative POSIX path. Treating it as
    // a literal character would let `..\..` slip past the traversal check on a
    // POSIX host, so it is refused rather than translated.
    throw new ArchivePathError(
      'backslash',
      `path contains a backslash; archive paths are POSIX: ${relativePath}`,
    )
  }

  if (isAbsolute(relativePath)) {
    throw new ArchivePathError(
      'absolute',
      `path is absolute; archive paths are relative: ${relativePath}`,
    )
  }

  if (/^[A-Za-z]:/.test(relativePath)) {
    throw new ArchivePathError(
      'drive-letter',
      `path starts with a drive letter; archive paths are relative: ${relativePath}`,
    )
  }

  const segments = relativePath
    .split('/')
    .filter((segment) => segment.length > 0 && segment !== '.')

  if (segments.length === 0) {
    throw new ArchivePathError('empty', `path has no segments: ${relativePath}`)
  }

  if (segments.includes('..')) {
    // Refused even when the result would land back inside the archive: a `..`
    // in an archive-relative path means the caller is confused about what it is
    // holding, and normalising it away hides that.
    throw new ArchivePathError(
      'traversal',
      `path contains ".."; archive paths may not traverse: ${relativePath}`,
    )
  }

  return segments
}

/**
 * A validated absolute path for an archive-relative one.
 *
 * Checks, in order: the input is a relative POSIX path, it does not traverse,
 * it resolves inside the archive, and no symlink along the way leads out. The
 * last check is the one string handling cannot do — `Original/Photos` can look
 * perfectly contained and still be a link to another volume.
 */
export async function resolveArchivePath(
  archiveRoot: string,
  relativePath: string,
): Promise<string> {
  const segments = checkedSegments(relativePath)

  const root = resolve(archiveRoot)
  const candidate = resolve(root, ...segments)

  if (!isInsideArchive(root, candidate)) {
    throw new ArchivePathError(
      'outside',
      `path resolves outside the archive: ${relativePath}`,
    )
  }

  // Compare canonical forms, so a symlinked root or a symlinked parent is not
  // mistaken for an escape — and a real escape is not mistaken for containment.
  const [realRoot, realCandidate] = await Promise.all([
    realPathOfNearestExisting(root),
    realPathOfNearestExisting(candidate),
  ])

  if (!isInsideArchive(realRoot, realCandidate)) {
    throw new ArchivePathError(
      'symlink-escape',
      `path escapes the archive through a symlink: ${relativePath}`,
    )
  }

  return candidate
}

/**
 * A validated path inside one of the archive's top-level directories.
 *
 * `resolveArchivePath('Original/foo.jpg')` would work; this states the
 * boundary explicitly so a caller cannot pass a path that drifts into a
 * different top-level directory.
 */
export async function resolveWithinDirectory(
  layout: ArchiveLayout,
  directory: ArchiveDirectory,
  relativePath: string,
): Promise<string> {
  // Validate the caller's fragment on its own first, so a traversal is reported
  // as a traversal rather than as something the prefix happened to mask.
  checkedSegments(relativePath)

  return resolveArchivePath(layout.root, `${directory}/${relativePath}`)
}

/** A validated scan root, plus the archive boundaries it was checked against. */
export type OriginalScanRoot = {
  archiveRoot: string
  originalRoot: string
  scanRoot: string
}

/**
 * Validates a directory as a scan root inside the archive's `Original` tree.
 *
 * Four checks, all of which must pass:
 *
 *   1. `ARCHIVE_ROOT` names a real TravelArchive (see `validateArchiveRoot`).
 *   2. The path is lexically inside `<root>/Original` — `Import`, `Web`,
 *      `Database`, the archive root itself, and anything outside are refused.
 *   3. The root itself exists, is a directory, and is not a symlink. `lstat`
 *      does not follow the final component, so a link to another directory
 *      inside `Original` is refused just like a link that points outside.
 *   4. The canonical nearest existing ancestor of the path is inside the
 *      canonical `Original`, and `Original` itself is inside the canonical
 *      archive root. This catches a symlinked ancestor escaping the archive
 *      even when the text of the path looks contained.
 *
 * No error message includes a link target: `realpath` results are compared,
 * never printed. If any check cannot be confirmed, the scan is refused.
 */
export async function resolveOriginalScanRootLayout(
  directory: string,
  archiveRoot?: string,
): Promise<OriginalScanRoot> {
  const layout = await validateArchiveRoot(archiveRoot)
  const originalRoot = layout.directories.Original
  const candidate = resolve(directory)

  if (!isInsideArchive(originalRoot, candidate)) {
    throw new ArchiveRootError(
      `scan root is not inside ${originalRoot}: ${candidate}`,
    )
  }

  let info
  try {
    info = await lstat(candidate)
  } catch {
    throw new ArchiveRootError(
      `scan root does not exist or cannot be inspected: ${candidate}`,
    )
  }

  if (info.isSymbolicLink()) {
    throw new ArchivePathError(
      'symlink-root',
      `scan root is a symbolic link: ${candidate}`,
    )
  }

  if (!info.isDirectory()) {
    throw new ArchiveRootError(`scan root is not a directory: ${candidate}`)
  }

  const [realRoot, realOriginal, realCandidate] = await Promise.all([
    realPathOfNearestExisting(layout.root),
    realPathOfNearestExisting(originalRoot),
    realPathOfNearestExisting(candidate),
  ])

  if (!isInsideArchive(realRoot, realOriginal)) {
    throw new ArchivePathError(
      'symlink-escape',
      `Original escapes the archive root through a symlink: ${originalRoot}`,
    )
  }

  if (!isInsideArchive(realOriginal, realCandidate)) {
    throw new ArchivePathError(
      'symlink-escape',
      `scan root escapes Original through a symlink: ${candidate}`,
    )
  }

  return { archiveRoot: layout.root, originalRoot, scanRoot: candidate }
}

/** Convenience wrapper for callers that only need the validated scan path. */
export async function resolveOriginalScanRoot(directory: string): Promise<string> {
  const { scanRoot } = await resolveOriginalScanRootLayout(directory)
  return scanRoot
}

/* --------------------------------------------------------------------------
   The reverse direction
   -------------------------------------------------------------------------- */

/**
 * `absolutePath` expressed relative to the archive root, POSIX separators.
 *
 * Returns null when the path lies outside the archive. The caller must treat
 * that as a failure rather than falling back to an absolute path — a file
 * outside the archive has no archive identity.
 */
export function toArchivePath(archiveRoot: string, absolutePath: string): string | null {
  const path = relative(resolve(archiveRoot), resolve(absolutePath))

  if (path.length === 0 || path.startsWith('..') || isAbsolute(path)) return null

  return path.split(sep).join('/')
}
