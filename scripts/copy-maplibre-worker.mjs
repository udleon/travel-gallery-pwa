/**
 * MapLibre GL JS v6 ships as ES modules only and no longer inlines its worker.
 * Bundlers — Turbopack included — cannot resolve the worker through the module
 * graph, so it has to be served as a static asset and registered at runtime
 * with `setWorkerUrl()`.
 *
 * The worker imports `./maplibre-gl-shared.mjs` by relative path, so both files
 * must be copied into the *same* directory. Copying is skipped when the
 * destination already matches, so running on every dev/build start is cheap and
 * won't retrigger the dev server.
 *
 * @see https://maplibre.org/maplibre-gl-js/docs/guides/v5-to-v6-migration-guide/
 */
import { createRequire } from 'node:module'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const projectRoot = join(dirname(fileURLToPath(import.meta.url)), '..')

const distDir = join(dirname(require.resolve('maplibre-gl/package.json')), 'dist')
const targetDir = join(projectRoot, 'public', 'maplibre')

/** Must stay in sync with `MAPLIBRE_WORKER_URL` in components/map/map-context.tsx */
const FILES = ['maplibre-gl-worker.mjs', 'maplibre-gl-shared.mjs']

await mkdir(targetDir, { recursive: true })

let copied = 0
for (const file of FILES) {
  const next = await readFile(join(distDir, file))
  const target = join(targetDir, file)
  const current = await readFile(target).catch(() => null)

  if (current?.equals(next)) continue

  await writeFile(target, next)
  copied += 1
}

console.log(
  copied === 0
    ? '[maplibre] worker assets up to date'
    : `[maplibre] copied ${copied} worker asset(s) into public/maplibre`,
)
