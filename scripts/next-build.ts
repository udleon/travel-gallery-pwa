import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

/**
 * Isolated production build.
 *
 * The application does not read the archive during prerendering, but a future
 * page could accidentally do so. `next build` is therefore always run with
 * `DB_FILE_NAME` and `ARCHIVE_ROOT` pointed at a disposable empty directory:
 * any accidental database query fails against an empty temporary database,
 * and no build path can reach the configured production database or archive.
 *
 * The temporary database is created here, under the OS temporary directory,
 * and removed after the child exits. This wrapper never loads `.env.local` and
 * overrides both database-related environment variables for the child.
 */

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const nextBin = join(projectRoot, 'node_modules', 'next', 'dist', 'bin', 'next')

function runNextBuild(env: NodeJS.ProcessEnv): Promise<number | null> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [nextBin, 'build'], {
      cwd: projectRoot,
      env,
      stdio: 'inherit',
    })

    const forward = (signal: NodeJS.Signals) => {
      child.kill(signal)
    }
    process.once('SIGINT', forward)
    process.once('SIGTERM', forward)

    child.once('error', (error) => {
      process.removeListener('SIGINT', forward)
      process.removeListener('SIGTERM', forward)
      reject(error)
    })
    child.once('exit', (code) => {
      process.removeListener('SIGINT', forward)
      process.removeListener('SIGTERM', forward)
      resolve(code)
    })
  })
}

async function main(): Promise<void> {
  const temporaryRoot = await mkdtemp(join(tmpdir(), 'travel-gallery-build-'))
  const databasePath = join(temporaryRoot, 'build.db')
  const archiveRoot = join(temporaryRoot, 'archive')

  try {
    for (const name of ['Original', 'Import', 'Web', 'Database']) {
      await mkdir(join(archiveRoot, name), { recursive: true })
    }

    // Empty, disposable database. Any accidental build-time query fails here
    // rather than opening the configured archive database.
    new DatabaseSync(databasePath).close()

    console.error(`[build] isolated database: ${databasePath}`)
    const exitCode = await runNextBuild({
      ...process.env,
      DB_FILE_NAME: databasePath,
      ARCHIVE_ROOT: archiveRoot,
    })

    if (exitCode !== 0) {
      throw new Error(`next build exited with code ${exitCode ?? 'unknown'}`)
    }
  } finally {
    await rm(temporaryRoot, { recursive: true, force: true })
  }
}

main().catch((error) => {
  console.error(`[build] ${(error as Error).message}`)
  process.exit(1)
})
