import type { StyleSpecification, ExpressionSpecification, LayerSpecification } from 'maplibre-gl'
import { GLYPHS_URL, TILES_URL } from '../lib/services'

const FONT = ['Noto Sans Regular']
const NAME: ExpressionSpecification = ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']]

const MAIN = ['motorway', 'trunk', 'primary', 'secondary']
const MID = ['tertiary', 'minor', 'busway']
const SMALL = ['service', 'track', 'path']

const width = (z12: number, z16: number, z19: number): ExpressionSpecification => [
  'interpolate', ['exponential', 1.6], ['zoom'], 12, z12, 16, z16, 19, z19,
]

function road(id: string, classes: string[], color: string, w: ExpressionSpecification, minzoom: number): LayerSpecification {
  return {
    id, type: 'line', source: 'osm', 'source-layer': 'transportation', minzoom,
    filter: ['in', ['get', 'class'], ['literal', classes]],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': color, 'line-width': w },
  }
}

const area = (id: string, layer: string, color: string, classes?: string[]): LayerSpecification => ({
  id, type: 'fill', source: 'osm', 'source-layer': layer,
  ...(classes ? { filter: ['in', ['get', 'class'], ['literal', classes]] as ExpressionSpecification } : {}),
  paint: { 'fill-color': color },
})

const HALO = { 'text-color': '#33434a', 'text-halo-color': '#ffffff', 'text-halo-width': 1.6 }

export const mapStyle: StyleSpecification = {
  version: 8,
  glyphs: GLYPHS_URL,
  sources: { osm: { type: 'vector', url: TILES_URL } },
  sky: { 'sky-color': '#7cc7e8', 'horizon-color': '#e4f4f4', 'fog-color': '#e4f0ec', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.7 },
  light: { anchor: 'map', position: [1.3, 215, 35], color: '#fff6e0', intensity: 0.25 },
  layers: [
    { id: 'ground', type: 'background', paint: { 'background-color': '#e6ebe4' } },
    area('green', 'landcover', '#c3e0b4', ['grass', 'wood', 'farmland', 'wetland']),
    area('campus', 'landuse', '#dfe6d3', ['school', 'university', 'college', 'hospital', 'stadium']),
    area('park', 'park', '#b5dba4'),
    area('water', 'water', '#7ccbdc'),
    { id: 'canal', type: 'line', source: 'osm', 'source-layer': 'waterway', paint: { 'line-color': '#7ccbdc', 'line-width': width(1, 4, 14) } },
    road('small-edge', SMALL, '#cbd2cb', width(0.4, 4, 20), 14),
    road('mid-edge', MID, '#c1cac3', width(1, 9.5, 52), 12),
    road('main-edge', MAIN, '#e0a92c', width(3, 17, 88), 5),
    road('small', SMALL, '#f7f8f5', width(0.2, 2.6, 15), 14),
    road('mid', MID, '#ffffff', width(0.6, 7.5, 44), 12),
    road('main', MAIN, '#ffdf87', width(2, 14, 78), 5),
    {
      id: 'rail', type: 'line', source: 'osm', 'source-layer': 'transportation', filter: ['==', ['get', 'class'], 'rail'], minzoom: 12,
      paint: { 'line-color': '#8a9699', 'line-width': 2, 'line-dasharray': [4, 3] },
    },
    {
      id: 'buildings', type: 'fill-extrusion', source: 'osm', 'source-layer': 'building', minzoom: 14,
      filter: ['!=', ['get', 'hide_3d'], true],
      paint: {
        'fill-extrusion-color': [
          'interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 6], 0, '#f1dcc8', 15, '#f0c9b4', 40, '#cfd8e6', 100, '#b4c6dd',
        ],
        'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 14, 0, 15.5, ['coalesce', ['get', 'render_height'], 6]],
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
        'fill-extrusion-opacity': 0.82,
      },
    },
    {
      id: 'road-names', type: 'symbol', source: 'osm', 'source-layer': 'transportation_name', minzoom: 14,
      layout: { 'symbol-placement': 'line', 'text-field': NAME, 'text-font': FONT, 'text-size': 13 }, paint: HALO,
    },
    {
      id: 'pois', type: 'symbol', source: 'osm', 'source-layer': 'poi', minzoom: 16, filter: ['<=', ['get', 'rank'], 12],
      layout: { 'text-field': NAME, 'text-font': FONT, 'text-size': 12, 'text-max-width': 8 }, paint: { ...HALO, 'text-color': '#0b6e6e' },
    },
    {
      id: 'places', type: 'symbol', source: 'osm', 'source-layer': 'place', maxzoom: 16,
      layout: { 'text-field': NAME, 'text-font': FONT, 'text-size': ['interpolate', ['linear'], ['zoom'], 6, 12, 14, 16] }, paint: HALO,
    },
  ],
}
