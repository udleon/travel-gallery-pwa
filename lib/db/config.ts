import { isAbsolute, resolve } from 'node:path'

/**
 * Where the database lives is deployment, not code — so it is read from the
 * environment rather than hard-coded. Development points at `./data/travel.db`;
 * on the NAS the Docker bind mount puts it at `/data/travel.db`, which is why
 * an absolute path has to be accepted unchanged.
 */
export const DEFAULT_DB_FILE_NAME = './data/travel.db'

export function resolveDbFileName(): string {
  const configured = process.env.DB_FILE_NAME?.trim()

  return configured && configured.length > 0
    ? configured
    : DEFAULT_DB_FILE_NAME
}

/**
 * Absolute path to the database file. Relative values resolve against cwd.
 *
 * The path is deliberately dynamic — it comes from the environment so the same
 * build runs against `./data/travel.db` in development and `/data/travel.db` on
 * the NAS. Turbopack cannot follow that, and assumes a read it cannot resolve
 * might reach any file, which would pull the whole repository into the server
 * bundle. It is opted out here: the database is runtime data that lives outside
 * the build, never a build input.
 */
export function resolveDbPath(projectRoot?: string): string {
  const fileName = resolveDbFileName()

  return isAbsolute(fileName)
    ? fileName
    : resolve(
        /* turbopackIgnore: true */ projectRoot ?? process.cwd(),
        fileName,
      )
}
