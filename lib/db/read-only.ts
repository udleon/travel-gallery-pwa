import { DatabaseSync } from 'node:sqlite'
import { drizzle } from 'drizzle-orm/node-sqlite'
import { resolveDbPath } from '@/lib/db/config'

/**
 * A database connection that cannot write.
 *
 * `readOnly: true` is enforced by SQLite itself: any INSERT, UPDATE or DELETE
 * on this handle fails with `SQLITE_READONLY` rather than relying on the caller
 * to have remembered not to issue one. The distinction is the difference
 * between "the preview does not write" and "the preview cannot write".
 *
 * Deliberately separate from `lib/db/client.ts`: that module opens the
 * application's read-write connection as a side effect of import. Read-only
 * tools must be able to load without a write handle being opened before their
 * own lock or path checks have run.
 *
 * WAL caveat: even a read-only open may create or touch `-wal`/`-shm` sidecars
 * when they are absent. The main database file and its journal mode are not
 * changed, but this is not zero filesystem activity.
 */
export function openReadOnlyDatabase() {
  const client = new DatabaseSync(resolveDbPath(), { readOnly: true })
  client.exec('PRAGMA busy_timeout = 5000')

  return { client, db: drizzle({ client }) }
}

type ReadOnlyConnection = ReturnType<typeof openReadOnlyDatabase>

const globalForReadOnly = globalThis as typeof globalThis & {
  __travelArchiveReadOnlyDb?: ReadOnlyConnection
}

let appConnection: ReadOnlyConnection | null = null

/**
 * Application query connection.
 *
 * Lazily opened so importing the query layer (for example while Next collects
 * routes or prerenders a page) cannot create or modify the database. The query
 * layer only gets this handle; it never receives `lib/db/client.ts`.
 *
 * The connection is cached because Next re-evaluates modules during development
 * and a server process serves many requests. It remains read-only for its whole
 * lifetime and is not closed per query.
 */
export function getAppReadOnlyDatabase(): ReadOnlyConnection['db'] {
  if (appConnection === null) {
    appConnection =
      globalForReadOnly.__travelArchiveReadOnlyDb ?? openReadOnlyDatabase()
  }

  if (process.env.NODE_ENV !== 'production') {
    globalForReadOnly.__travelArchiveReadOnlyDb = appConnection
  }

  return appConnection.db
}
