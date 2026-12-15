// =============================================================
// map/layers.js
// Adds the GI index hexagons to the map and recolours them.
//
// The scores live in MapLibre "feature state" (keyed by h3_index),
// not in the GeoJSON itself. Updating feature state for ~500 hexes
// is much faster than re-sending the whole GeoJSON, so the map
// keeps up while a slider is being dragged (~3,000 hexes at r10).
// =============================================================

import { SCORE_CLASSES, HEX_OPACITY, RES } from '../config.js';

const SOURCE = 'gi-hexes';
const FILL = 'gi-hexes-fill';
const OUTLINE = 'gi-hexes-outline';
const SELECTED = 'gi-hexes-selected';
const BOUNDARY_SOURCE = 'microzones';
const BOUNDARY_LAYER = 'microzones-line';
const BOUNDARY_FILL = 'microzones-fill'; // invisible: catches the mouse (hover-popup.js)

// Colour expression for one feature-state value: each class gets
// one flat colour ('step'). Hexes without a value are light grey.
function colourBy(key, classes = SCORE_CLASSES) {
  const value = ['feature-state', key];
  return [
    'case',
    ['==', ['typeof', value], 'number'],
    ['step', value, classes[0].color,
      ...classes.slice(1).flatMap((c) => [c.from, c.color])],
    '#e6e6e6',
  ];
}

// Put our layers under the basemap's first label layer, so street
// and place names stay readable on top of the colours. Brownfields
// and buildings stay on top too, if they were loaded first.
const OVERLAYS = ['brownfields', 'buildings'];
function layerAbove(map) {
  return map.getStyle().layers
    .find((l) => l.type === 'symbol' || OVERLAYS.includes(l.source))?.id;
}

/**
 * Add the hexagon source and layers.
 *
 * @param {maplibregl.Map} map
 * @param {GeoJSON.FeatureCollection} geojson
 * @param {(h3: string) => void} onClick - called with the clicked hex id
 */
export function addHexLayer(map, geojson, onClick) {
  const before = layerAbove(map);

  map.addSource(SOURCE, {
    type: 'geojson',
    data: geojson,
    promoteId: 'h3_index', // feature-state is keyed by h3_index
  });

  map.addLayer({
    id: FILL,
    type: 'fill',
    source: SOURCE,
    paint: {
      'fill-color': colourBy('score'),
      'fill-opacity': HEX_OPACITY,
    },
  }, before);

  map.addLayer({
    id: OUTLINE,
    type: 'line',
    source: SOURCE,
    paint: {
      'line-color': '#ffffff',
      'line-width': RES.outline.width,
      // Small hexagons (r10): no outlines when zoomed out, so the
      // map reads as a smooth surface; they fade in when zooming in.
      'line-opacity': RES.outline.fade
        ? ['interpolate', ['linear'], ['zoom'], RES.outline.fade[0], 0, RES.outline.fade[1], 0.8]
        : 0.8,
    },
  }, before);

  // Thick dark outline around the selected hex.
  map.addLayer({
    id: SELECTED,
    type: 'line',
    source: SOURCE,
    filter: ['==', ['get', 'h3_index'], ''],
    paint: { 'line-color': '#3A3A3A', 'line-width': 2.5 },
  }, before);

  map.on('click', FILL, (e) => {
    const id = e.features?.[0]?.properties?.h3_index;
    if (id) onClick(id);
  });
  map.on('mouseenter', FILL, () => { map.getCanvas().style.cursor = 'pointer'; });
  map.on('mouseleave', FILL, () => { map.getCanvas().style.cursor = ''; });
}

/**
 * Write the current values of every hex into feature state.
 *
 * @param {maplibregl.Map} map
 * @param {Array<{ id: string, score: number, dims: Object }>} hexes
 */
export function updateHexValues(map, hexes) {
  if (!map.getSource(SOURCE)) return;
  for (const h of hexes) {
    map.setFeatureState(
      { source: SOURCE, id: h.id },
      {
        score: h.score, he: h.dims.he, v: h.dims.v, gd: h.dims.gd, feas: h.dims.feas,
        lst: h.props.raw_lst_copernicus, // Surface temperature (Landsat), °C
        night: h.props.mu_heatwave_tmin, // Night-time heat (raw 0–1 membership)
        sealing: h.props.raw_sealing,    // Sealed ground, share 0–1
        veg: h.props.raw_vegetation_share, // Green vegetation (NDVI), share 0–1
        reports: h.props.val_perceived_heat, // Residents' heat reports, 0–1 or null (grey)
      },
    );
  }
}

/**
 * Colour the map by another value (a `key` from MAP_LAYERS in
 * config.js), with that layer's colour classes when it has its own.
 */
export function setColourKey(map, key, classes) {
  if (map.getLayer(FILL)) map.setPaintProperty(FILL, 'fill-color', colourBy(key, classes));
}

/** Opacity of the hexagon colours, 0–1. */
export function setHexOpacity(map, opacity) {
  if (map.getLayer(FILL)) map.setPaintProperty(FILL, 'fill-opacity', opacity);
}

/** Outline one hex (or none with null). */
export function highlightHex(map, h3) {
  if (map.getLayer(SELECTED)) {
    map.setFilter(SELECTED, ['==', ['get', 'h3_index'], h3 ?? '']);
  }
}

/** Show or hide all hexagons (fill, outline and selection). */
export function setHexesVisible(map, visible) {
  [FILL, OUTLINE, SELECTED].forEach((id) => {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
  });
}

/**
 * Optional microzone outlines (dashed dark lines), hidden at start
 * (or as the user set the eye before the file loaded).
 * Added after the hexagons so the outlines are drawn ON TOP of them
 * (still under the basemap's place names).
 */
let boundariesVisible = false;

export function addBoundaryLayer(map, geojson) {
  map.addSource(BOUNDARY_SOURCE, { type: 'geojson', data: geojson });
  map.addLayer({
    id: BOUNDARY_FILL,
    type: 'fill',
    source: BOUNDARY_SOURCE,
    layout: { visibility: boundariesVisible ? 'visible' : 'none' },
    paint: { 'fill-opacity': 0 },
  }, layerAbove(map));
  map.addLayer({
    id: BOUNDARY_LAYER,
    type: 'line',
    source: BOUNDARY_SOURCE,
    layout: { visibility: boundariesVisible ? 'visible' : 'none' },
    paint: { 'line-color': '#3A3A3A', 'line-width': 1.2, 'line-dasharray': [2, 1.5] },
  }, layerAbove(map));
}

export function setBoundariesVisible(map, visible) {
  boundariesVisible = visible;
  [BOUNDARY_FILL, BOUNDARY_LAYER].forEach((id) => {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
  });
}

// The Building layer is switched together with the basemap's own
// footprints, so basemap.js owns it (see map/buildings.js).
export { setBuildingsVisible } from './basemap.js';
