import type { FilterSpecification, LayerSpecification, VectorSourceSpecification } from 'maplibre-gl'

export const CITY_DETAIL_SOURCE_ID = 'city-detail'

export const CITY_DETAIL_SOURCE: VectorSourceSpecification = {
  type: 'vector',
  url: 'https://tiles.openfreemap.org/planet',
}

const MAJOR_ROADS = ['motorway', 'trunk', 'primary']
const CONNECTING_ROADS = ['secondary', 'tertiary']

function surfaceLines(classes: string[]): FilterSpecification {
  return [
    'all',
    ['==', ['geometry-type'], 'LineString'],
    ['match', ['get', 'class'], classes, true, false],
    ['!=', ['get', 'brunnel'], 'tunnel'],
  ]
}

// Use numeric administrative levels from the same tiles as streets and water.
// Exclude maritime bounds and polygon features when tracing land divisions.
function landBoundary(levels: number[]): FilterSpecification {
  return [
    'all',
    ['==', ['geometry-type'], 'LineString'],
    ['match', ['get', 'admin_level'], levels, true, false],
    ['!=', ['get', 'maritime'], 1],
  ]
}

/** Detailed cartography below markers, present only after leaving the globe. */
export const CITY_DETAIL_LAYERS: LayerSpecification[] = [
  {
    id: 'city-detail-parks',
    type: 'fill',
    source: CITY_DETAIL_SOURCE_ID,
    'source-layer': 'park',
    minzoom: 9,
    paint: { 'fill-color': '#252e29', 'fill-opacity': 0.76 },
  },
  {
    id: 'city-detail-water',
    type: 'fill',
    source: CITY_DETAIL_SOURCE_ID,
    'source-layer': 'water',
    minzoom: 3,
    paint: {
      'fill-color': ['interpolate', ['linear'], ['zoom'], 3, '#15212a', 8, '#24333c'],
      'fill-opacity': ['interpolate', ['linear'], ['zoom'], 3, 0.48, 7, 0.85, 9, 1],
    },
  },
  {
    id: 'city-detail-waterways',
    type: 'line',
    source: CITY_DETAIL_SOURCE_ID,
    'source-layer': 'waterway',
    minzoom: 3,
    filter: ['==', ['get', 'class'], 'river'],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': '#6195ae',
      'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.8, 6, 1.25, 10, 1.8, 14, 3],
      'line-opacity': ['interpolate', ['linear'], ['zoom'], 3, 0.55, 7, 0.8, 13, 0.55],
    },
  },
  {
    id: 'city-detail-streams',
    type: 'line',
    source: CITY_DETAIL_SOURCE_ID,
    'source-layer': 'waterway',
    minzoom: 10,
    filter: ['!=', ['get', 'class'], 'river'],
    paint: {
      'line-color': '#344b57',
      'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.45, 12, 1, 14, 2.2],
    },
  },
  {
    id: 'region-national',
    type: 'line',
    source: CITY_DETAIL_SOURCE_ID,
    'source-layer': 'boundary',
    minzoom: 3,
    filter: landBoundary([2]),
    paint: {
      'line-color': '#ded8ce',
      'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.8, 8, 1.55, 14, 2],
      'line-opacity': ['interpolate', ['linear'], ['zoom'], 3, 0.32, 8, 0.68, 14, 0.42],
    },
  },
  {
    id: 'region-provinces',
    type: 'line',
    source: CITY_DETAIL_SOURCE_ID,
    'source-layer': 'boundary',
    minzoom: 3,
    filter: landBoundary([3, 4]),
    paint: {
      'line-color': '#cfc8ba',
      'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.8, 7, 1.2, 12, 1.55],
      'line-opacity': ['interpolate', ['linear'], ['zoom'], 3, 0.39, 6, 0.62, 12, 0.38],
      'line-dasharray': [5, 2.5],
    },
  },
  {
    id: 'region-districts',
    type: 'line',
    source: CITY_DETAIL_SOURCE_ID,
    'source-layer': 'boundary',
    minzoom: 6,
    filter: landBoundary([5, 6]),
    paint: {
      'line-color': '#b4b6be',
      'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.65, 10, 1, 14, 1.25],
      'line-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.15, 8, 0.5, 14, 0.32],
      'line-dasharray': [3, 2.5],
    },
  },
  {
    id: 'region-local',
    type: 'line',
    source: CITY_DETAIL_SOURCE_ID,
    'source-layer': 'boundary',
    minzoom: 9,
    filter: landBoundary([7, 8]),
    paint: {
      'line-color': '#b4b6be',
      'line-width': 0.9,
      'line-opacity': ['interpolate', ['linear'], ['zoom'], 9, 0.08, 11, 0.36, 14, 0.24],
      'line-dasharray': [2, 3],
    },
  },
  {
    id: 'city-detail-buildings',
    type: 'fill',
    source: CITY_DETAIL_SOURCE_ID,
    'source-layer': 'building',
    minzoom: 13.3,
    paint: {
      'fill-color': '#2b2a2e',
      'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13.3, 0, 14, 0.74],
    },
  },
  {
    id: 'city-detail-alleys',
    type: 'line',
    source: CITY_DETAIL_SOURCE_ID,
    'source-layer': 'transportation',
    minzoom: 12.5,
    filter: surfaceLines(['path', 'service', 'track']),
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': '#403c3d',
      'line-opacity': ['interpolate', ['linear'], ['zoom'], 12.5, 0, 14, 0.8],
      'line-width': ['interpolate', ['linear'], ['zoom'], 12.5, 0.4, 14, 1],
    },
  },
  {
    id: 'city-detail-local-streets',
    type: 'line',
    source: CITY_DETAIL_SOURCE_ID,
    'source-layer': 'transportation',
    minzoom: 10.5,
    filter: surfaceLines(['minor']),
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': '#534c4d',
      'line-opacity': ['interpolate', ['linear'], ['zoom'], 10.5, 0.34, 12, 0.75, 14, 0.88],
      'line-width': ['interpolate', ['linear'], ['zoom'], 10.5, 0.48, 12, 0.78, 14, 1.25],
    },
  },
  {
    id: 'city-detail-rail',
    type: 'line',
    source: CITY_DETAIL_SOURCE_ID,
    'source-layer': 'transportation',
    minzoom: 11,
    filter: surfaceLines(['rail', 'transit']),
    paint: {
      'line-color': '#777989',
      'line-opacity': 0.62,
      'line-dasharray': [2, 2.4],
      'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.5, 14, 1.3],
    },
  },
  {
    id: 'city-detail-connecting-roads',
    type: 'line',
    source: CITY_DETAIL_SOURCE_ID,
    'source-layer': 'transportation',
    minzoom: 9,
    filter: surfaceLines(CONNECTING_ROADS),
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': '#746963',
      'line-opacity': 0.9,
      'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.55, 12, 1, 14, 1.95],
    },
  },
  {
    id: 'city-detail-major-roads',
    type: 'line',
    source: CITY_DETAIL_SOURCE_ID,
    'source-layer': 'transportation',
    minzoom: 8,
    filter: surfaceLines(MAJOR_ROADS),
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': '#a49689',
      'line-opacity': 0.86,
      'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.6, 11, 1.1, 13, 1.9, 14, 2.5],
    },
  },
  {
    id: 'city-detail-road-names',
    type: 'symbol',
    source: CITY_DETAIL_SOURCE_ID,
    'source-layer': 'transportation_name',
    minzoom: 13,
    filter: ['match', ['get', 'class'], ['primary', 'secondary', 'trunk'], true, false],
    layout: {
      'symbol-placement': 'line',
      'symbol-spacing': 280,
      'text-field': ['coalesce', ['get', 'name:zh'], ['get', 'name'], ['get', 'name:en'], ['get', 'name:latin'], ''],
      'text-font': ['Noto Sans Regular'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 13, 10, 14, 11],
      'text-max-angle': 28,
      'text-padding': 5,
    },
    paint: {
      'text-color': '#b2a59b',
      'text-halo-color': '#15161a',
      'text-halo-width': 1.3,
    },
  },
]

// Reveal geographic context by scale. Keep the photo pins above every tile layer.
CITY_DETAIL_LAYERS.push(
  {
    id:'atlas-settlements', type:'symbol', source:CITY_DETAIL_SOURCE_ID,
    'source-layer':'place', minzoom:4,
    filter:['match',['get','class'],['city','town'],true,false],
    layout:{
      'text-field':['coalesce',['get','name:zh'],['get','name'],['get','name:en'],''],
      'text-font':['Noto Sans Regular'],'text-size':['interpolate',['linear'],['zoom'],4,10,10,13],
      'text-padding':['interpolate',['linear'],['zoom'],4,62,10,23],
      'symbol-sort-key':['to-number',['get','rank'],99],
    },
    paint:{
      'text-color':'#c7c3bb','text-halo-color':'#15171b','text-halo-width':1.4,
      'text-opacity':['interpolate',['linear'],['zoom'],4,0,5.5,.72,10,.7,13,0],
    },
  },
  {
    id:'atlas-footprints',type:'line',source:CITY_DETAIL_SOURCE_ID,
    'source-layer':'building',minzoom:14,
    paint:{
      'line-color':'#a09788','line-width':['interpolate',['linear'],['zoom'],14,.4,17,.95],
      'line-opacity':['interpolate',['linear'],['zoom'],14,0,17,.42],
    },
  },
  {
    id:'atlas-landmarks', type:'symbol',source:CITY_DETAIL_SOURCE_ID,
    'source-layer':'poi',minzoom:14.5,
    filter:['match',['get','class'],['museum','attraction','castle','monument','park','place_of_worship','viewpoint','art_gallery'],true,false],
    layout:{
      'text-field':['coalesce',['get','name:zh'],['get','name'],['get','name:en'],''],
      'text-size':11,'text-font':['Noto Sans Regular'],'text-padding':18,'text-max-width':8,
    },
    paint:{
      'text-color':'#d3c6ad','text-halo-color':'#16171c','text-halo-width':1.3,
      'text-opacity':['interpolate',['linear'],['zoom'],14.5,0,16,.85],
    },
  },
)
