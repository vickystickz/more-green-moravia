// =============================================================
// map/buildings.js
// Two layers drawn from the same footprints, buildings_with_class
// (data/olomouc_buildings.geojson):
//   - "Building": every building, in the same style as the public
//     buildings of an Ask AI answer (BUILDING_STYLE)
//   - "Public buildings": only buildings with category "public"
//
// The file is fetched the first time one of them is shown. The
// footprints are drawn on top of the hexagons and overlays (under
// the basemap's street and place names); clicks still reach the
// hexagons underneath.
// =============================================================

import { DATA_PATHS, BUILDING_STYLE, PUBLIC_BUILDING_STYLE } from '../config.js';
import { whenStyleReady } from './map.js';

const SOURCE = 'buildings';
const ALL = ['buildings-fill', 'buildings-line'];
const PUBLIC = ['buildings-public-fill', 'buildings-public-line'];
const IS_PUBLIC = ['==', ['get', 'category'], 'public'];

let allWanted = false;
let publicWanted = false;
let loading = null;

function firstLabelLayer(map) {
  return map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
}

// Fill + outline of one layer; `filter` picks the buildings.
// Outlines are thinner when zoomed out, so the city doesn't turn dark.
function addFootprints(map, [fillId, lineId], style, thinWidth, filter) {
  const before = firstLabelLayer(map); // on top of our data, under the labels
  const common = { source: SOURCE, ...(filter && { filter }) };
  map.addLayer({
    ...common,
    id: fillId,
    type: 'fill',
    paint: { 'fill-color': style.fill, 'fill-opacity': style.fillOpacity },
  }, before);
  map.addLayer({
    ...common,
    id: lineId,
    type: 'line',
    paint: {
      'line-color': style.line,
      'line-width': ['interpolate', ['linear'], ['zoom'], 13, thinWidth, 16, style.lineWidth],
    },
  }, before);
}

async function addLayers(map) {
  const res = await fetch(DATA_PATHS.buildings);
  if (!res.ok) throw new Error(`Could not load ${DATA_PATHS.buildings} (${res.status})`);
  map.addSource(SOURCE, { type: 'geojson', data: await res.json() });
  addFootprints(map, ALL, BUILDING_STYLE, 0.3);
  // Public buildings last, so they stand out when both are shown.
  addFootprints(map, PUBLIC, PUBLIC_BUILDING_STYLE, 0.8, IS_PUBLIC);
  applyVisibility(map);
}

function applyVisibility(map) {
  const set = (ids, visible) => ids.forEach((id) =>
    map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none'));
  set(ALL, allWanted);
  set(PUBLIC, publicWanted);
}

// Draw what is wanted now; loads the footprints the first time.
function update(map) {
  if (map.getSource(SOURCE)) {
    applyVisibility(map);
    return;
  }
  if (!(allWanted || publicWanted) || loading) return;
  loading = addLayers(map).catch((err) => {
    console.warn('Building layers not loaded:', err.message);
    loading = null; // try again next time
  });
}

/**
 * Layer id to insert other data layers before, so the building
 * footprints stay on top of them (or the first label layer when the
 * buildings are not loaded yet).
 */
export function underBuildings(map) {
  return map.getLayer(ALL[0]) ? ALL[0] : firstLabelLayer(map);
}

/** Show or hide all building footprints. */
export function showBuildingLayer(map, visible) {
  allWanted = visible;
  update(map);
}

/** Show or hide the public buildings. */
export function setPublicVisible(map, visible) {
  publicWanted = visible;
  whenStyleReady(map, () => update(map));
}
