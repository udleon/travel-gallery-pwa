import type { StyleSpecification } from 'maplibre-gl'

/**
 * A deliberately bare basemap.
 *
 * The stock MapLibre demo style is a light, coloured world map. This replaces
 * its paint with the archive palette so the map reads as *space* rather than as
 * a navigation widget: land a shade above the canvas, borders a hairline, a
 * faint graticule, and no roads, POIs, or place labels competing with the
 * photographs.
 *
 * The world uses the MapLibre demo tiles. City pages mount a separate vector
 * source with real street and shoreline geometry under the archive markers.
 */
export const MAP_STYLE: StyleSpecification = {
  version: 8,
  name: 'travel-archive',
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  projection: { type: 'globe' },
  sources: {
    basemap: {
      type: 'vector',
      url: 'https://demotiles.maplibre.org/tiles/tiles.json',
      attribution: '<a href="https://maplibre.org/" target="_blank" rel="noreferrer">MapLibre</a>',
    },
    /*
     * Both of these are declared empty here and filled in by `setData` as you
     * navigate. Registering the layers up front — rather than adding them from
     * components — is what fixes the drawing order: streets under the trip
     * route, everything under the DOM markers above.
     */
    'city-water': {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    },
    'city-roads': {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    },
    'trip-route': {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    },
  },
  sky: {
    'sky-color': '#0a0a0b',
    'horizon-color': '#1d1d24',
    'fog-color': '#0a0a0b',
    'fog-ground-blend': 0.35,
    'horizon-fog-blend': 0.55,
    'sky-horizon-blend': 0.5,
    'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0.9, 5, 0],
  },
  layers: [
    /*
     * The basemap's tiles stop at zoom 6. Past that the coastline is overzoomed
     * into long straight steps, which at city zoom reads as a rendering fault
     * rather than as a shore. So the land gives way as the background takes over
     * its colour — by zoom 9 the view is one flat ground tone with nothing
     * coarse left in it. The detailed city basemap can then draw on that ground.
     */
    {
      id: 'background',
      type: 'background',
      paint: {
        /*
         * At globe zooms this colour IS the ocean. It was the same value as the
         * space around the globe, which meant the Pacific was drawn in the void
         * colour: two thirds of the sphere was invisible, and the world view
         * looked like a small globe sitting left of a large empty right side.
         * Lifting it a few points makes the whole disc read as a sphere.
         *
         * It falls back to the void colour by zoom 4.2 so the country view keeps
         * its land/sea contrast, then rises to the land tone by zoom 9, where
         * the city maps want one flat ground.
         */
        'background-color': [
          'interpolate',
          ['linear'],
          ['zoom'],
          2.6,
          '#121519',
          4.2,
          '#0a0a0b',
          6,
          '#0a0a0b',
          9,
          '#15161a',
        ],
      },
    },
    {
      id: 'land',
      type: 'fill',
      source: 'basemap',
      'source-layer': 'countries',
      paint: {
        'fill-color': '#15161a',
        'fill-opacity': ['interpolate', ['linear'], ['zoom'], 6, 1, 9, 0],
      },
    },
    {
      id: 'land-borders',
      type: 'line',
      source: 'basemap',
      'source-layer': 'countries',
      paint: {
        'line-color': '#ece9e3',
        'line-width': 0.4,
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.16, 9, 0],
      },
    },
    {
      id: 'graticule',
      type: 'line',
      source: 'basemap',
      'source-layer': 'geolines',
      paint: {
        'line-color': '#ece9e3',
        'line-width': 0.3,
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 4, 0.05, 6, 0],
      },
    },

    /*
     * Rivers. A dark channel cut into the ground tone rather than a blue line:
     * enough to place the city against something natural, far too quiet to
     * compete with the streets, and nothing like a map app's idea of water.
     *
     * Water sits under the streets on purpose — a river is context, a street is
     * structure, and on the rare occasion they cross, the street is right.
     */
    {
      id: 'city-water',
      type: 'line',
      source: 'city-water',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#0b0d11',
        'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1.1, 13, 2, 16, 3.6],
        'line-opacity': 0.72,
        'line-blur': 0.5,
      },
    },

    /*
     * Curated streets are the fallback until the detailed city tiles load.
     */
    {
      id: 'city-roads-secondary',
      type: 'line',
      source: 'city-roads',
      filter: ['==', ['get', 'rank'], 'secondary'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#ece9e3',
        'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.4, 13, 0.65, 15, 1.1],
        'line-opacity': 0.16,
      },
    },
    {
      id: 'city-roads-primary',
      type: 'line',
      source: 'city-roads',
      filter: ['==', ['get', 'rank'], 'primary'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#ece9e3',
        'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.7, 13, 1.1, 15, 1.7],
        'line-opacity': 0.34,
      },
    },

    // The one piece of genuinely dynamic line work, so it sits above the streets.
    {
      id: 'trip-route-line',
      type: 'line',
      source: 'trip-route',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#c3a67c',
        'line-width': ['interpolate', ['linear'], ['zoom'], 2, 1, 9, 2],
        'line-opacity': 0.45,
        'line-blur': 0.5,
      },
    },
  ],
}

/**
 * Where the globe faces on the world view.
 *
 * A globe is a hemisphere at a time, and the archive's countries span 237° of
 * longitude — so something is always on the far side. This centre keeps five of
 * the six visible (everything but the United States) rather than any other
 * arrangement, which drops two.
 *
 * The zoom is not fixed here: `MapScene` derives it from the viewport so the
 * globe fills the screen. See `OVERVIEW_DIAMETER_AT_ZOOM_0`.
 */
export const WORLD_CAMERA = {
  center: [65, 52] as [number, number],
}

/**
 * The rendered diameter of the globe, in CSS pixels, at zoom 0.
 *
 * Measured rather than derived: MapLibre draws the sphere smaller than the
 * Mercator world width, so the usual `512 * 2^zoom` does not apply. The globe
 * measures 750px across at zoom 2.385, which gives this constant — and the
 * relationship holds linearly across the range the world view uses.
 *
 * Measure it with the lit part of the sphere only. A lower brightness
 * threshold also catches the atmosphere glow, which is wider than the globe and
 * makes it read as ~40% larger than it is.
 */
export const OVERVIEW_DIAMETER_AT_ZOOM_0 = 144
