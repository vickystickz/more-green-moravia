// =============================================================
// map/brownfields.js
// The "Brownfields and vacant land" layer: the exact outlines of the
// city's brownfield sites (olomouc_brown_fields.geojson).
//
// The file is fetched the first time the layer is shown. Clicks
// still reach the hexagons underneath.
// =============================================================

import { DATA_PATHS, BROWNFIELD_STYLE } from '../config.js';
import { underBuildings } from './buildings.js';
import { whenStyleReady } from './map.js';

const SOURCE = 'brownfields';
const FILL = 'brownfields-fill'; // invisible: catches the mouse (hover-popup.js)
const HALO = 'brownfields-halo';
const LINE = 'brownfields-line';

let wanted = false;
let loading = null;

async function addLayer(map) {
  const res = await fetch(DATA_PATHS.brownfields);
  if (!res.ok) throw new Error(`Could not load ${DATA_PATHS.brownfields} (${res.status})`);
  map.addSource(SOURCE, { type: 'geojson', data: await res.json() });
  const before = underBuildings(map);
  const visibility = wanted ? 'visible' : 'none';
  const line = (id, color, width) => map.addLayer({
    id,
    type: 'line',
    source: SOURCE,
    layout: { visibility, 'line-join': 'round' },
    paint: { 'line-color': color, 'line-width': width },
  }, before);
  map.addLayer({
    id: FILL,
    type: 'fill',
    source: SOURCE,
    layout: { visibility },
    paint: { 'fill-opacity': 0 },
  }, before);
  // White edge first: keeps the dark outline visible on the orthophoto.
  line(HALO, '#ffffff', BROWNFIELD_STYLE.lineWidth + 2);
  line(LINE, BROWNFIELD_STYLE.line, BROWNFIELD_STYLE.lineWidth);
}

/** Show or hide the brownfield outlines (loads them the first time). */
export function setBrownfieldsVisible(map, visible) {
  wanted = visible;
  whenStyleReady(map, () => {
    if (map.getLayer(LINE)) {
      [FILL, HALO, LINE].forEach((id) =>
        map.setLayoutProperty(id, 'visibility', wanted ? 'visible' : 'none'));
      return;
    }
    if (!wanted || loading) return;
    loading = addLayer(map).catch((err) => {
      console.warn('Brownfields layer not loaded:', err.message);
      loading = null; // try again next time
    });
  });
}
