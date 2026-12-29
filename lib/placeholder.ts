/**
 * Deterministic placeholder imagery.
 *
 * Phase 0 has no photographs and no import pipeline, so the gallery is filled
 * with generated SVG scenes rather than grey boxes or stock images. Each scene
 * is a small abstract landscape — gradient sky, low sun, layered ridges, haze —
 * seeded from the media id, so it is stable across server and client renders
 * (no hydration mismatch) and varied enough to design an editorial grid against.
 *
 * Delete this file when the import pipeline lands; nothing else depends on the
 * technique, only on `Media.src` / `Media.thumbnail` being URLs.
 */

type Palette = {
  skyTop: string
  skyMid: string
  skyLow: string
  sun: string
  haze: string
  /** Ordered far → near, so the last entry is the darkest silhouette. */
  ridges: [string, string, string]
}

const PALETTES: Palette[] = [
  {
    skyTop: '#2b3450',
    skyMid: '#5c6180',
    skyLow: '#a08d80',
    sun: '#f0d0a0',
    haze: '#7b7a8e',
    ridges: ['#414a63', '#31374b', '#20242f'],
  },
  {
    skyTop: '#38434f',
    skyMid: '#67747f',
    skyLow: '#aab4ba',
    sun: '#f2f6f8',
    haze: '#939da5',
    ridges: ['#4d5761', '#3b444d', '#272e35'],
  },
  {
    skyTop: '#3d3229',
    skyMid: '#71593f',
    skyLow: '#b58d5f',
    sun: '#f5d9a3',
    haze: '#8d7050',
    ridges: ['#5a4631', '#423322', '#2c2015'],
  },
  {
    skyTop: '#27342c',
    skyMid: '#4a5d4f',
    skyLow: '#829481',
    sun: '#e8f0e0',
    haze: '#657862',
    ridges: ['#3d4e43', '#2d3b32', '#1e2823'],
  },
  {
    skyTop: '#2d2b33',
    skyMid: '#524f5b',
    skyLow: '#928e96',
    sun: '#e0c79a',
    haze: '#716e78',
    ridges: ['#403d48', '#312e37', '#211f27'],
  },
  {
    skyTop: '#22323b',
    skyMid: '#42626f',
    skyLow: '#84aab4',
    sun: '#e8f4f8',
    haze: '#577b86',
    ridges: ['#33484f', '#26363e', '#18242a'],
  },
]

/** FNV-1a, so the same media id always produces the same scene. */
function hashString(value: string): number {
  let hash = 2166136261
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function ridgePath(
  rand: () => number,
  width: number,
  height: number,
  baseY: number,
  amplitude: number,
  peaks: number,
): string {
  const points = [`M0 ${baseY.toFixed(1)}`]

  for (let i = 1; i < peaks; i += 1) {
    const x = (width * i) / peaks
    const y = baseY - amplitude * (0.3 + rand() * 0.7)
    points.push(`L${x.toFixed(1)} ${y.toFixed(1)}`)
  }

  points.push(`L${width} ${baseY.toFixed(1)}`)
  points.push(`L${width} ${height} L0 ${height} Z`)

  return points.join(' ')
}

/**
 * Builds a `data:` URI for an abstract landscape of the given aspect ratio.
 */
export function placeholderImage(seed: string, width: number, height: number): string {
  const rand = mulberry32(hashString(seed))
  const palette = PALETTES[hashString(`${seed}:palette`) % PALETTES.length]

  const horizon = height * (0.56 + rand() * 0.16)
  const sunX = width * (0.16 + rand() * 0.68)
  const sunY = horizon - height * (0.04 + rand() * 0.26)
  const sunR = Math.min(width, height) * (0.22 + rand() * 0.16)

  const layers = [
    { baseY: horizon, amplitude: height * 0.17, peaks: 5 + Math.floor(rand() * 3), opacity: 0.82 },
    { baseY: horizon + height * 0.035, amplitude: height * 0.12, peaks: 4 + Math.floor(rand() * 3), opacity: 0.92 },
    { baseY: horizon + height * 0.08, amplitude: height * 0.08, peaks: 3 + Math.floor(rand() * 3), opacity: 1 },
  ]

  const ridges = layers
    .map(
      (layer, index) =>
        `<path d="${ridgePath(rand, width, height, layer.baseY, layer.amplitude, layer.peaks)}" fill="${palette.ridges[index]}" opacity="${layer.opacity}"/>`,
    )
    .join('')

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice">`,
    '<defs>',
    '<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">',
    `<stop offset="0" stop-color="${palette.skyTop}"/>`,
    `<stop offset="0.6" stop-color="${palette.skyMid}"/>`,
    `<stop offset="1" stop-color="${palette.skyLow}"/>`,
    '</linearGradient>',
    '<radialGradient id="sun">',
    `<stop offset="0" stop-color="${palette.sun}" stop-opacity="0.62"/>`,
    `<stop offset="0.45" stop-color="${palette.sun}" stop-opacity="0.16"/>`,
    `<stop offset="1" stop-color="${palette.sun}" stop-opacity="0"/>`,
    '</radialGradient>',
    '<linearGradient id="haze" x1="0" y1="0" x2="0" y2="1">',
    `<stop offset="0" stop-color="${palette.haze}" stop-opacity="0"/>`,
    `<stop offset="1" stop-color="${palette.haze}" stop-opacity="0.38"/>`,
    '</linearGradient>',
    '<radialGradient id="vignette" cx="0.5" cy="0.46" r="0.78">',
    '<stop offset="0.6" stop-color="#000000" stop-opacity="0"/>',
    '<stop offset="1" stop-color="#000000" stop-opacity="0.26"/>',
    '</radialGradient>',
    '</defs>',
    `<rect width="${width}" height="${height}" fill="url(#sky)"/>`,
    `<circle cx="${sunX.toFixed(1)}" cy="${sunY.toFixed(1)}" r="${sunR.toFixed(1)}" fill="url(#sun)"/>`,
    ridges,
    `<rect x="0" y="${(horizon - height * 0.14).toFixed(1)}" width="${width}" height="${(height * 0.2).toFixed(1)}" fill="url(#haze)"/>`,
    `<rect width="${width}" height="${height}" fill="url(#vignette)"/>`,
    '</svg>',
  ].join('')

  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}
