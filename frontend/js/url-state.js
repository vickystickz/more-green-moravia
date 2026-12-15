// =============================================================
// url-state.js
// Keeps what is on the map in the address, so a link (or a reload)
// opens the same map:
//
//   ?lat=49.5938&lng=17.2509&z=14.5      centre and zoom
//   &layers=score,public,boundaries      layers that are on
//   &opacity=40                          hexagon colours, 0–100 %
//   &basemap=satellite                   orthophoto
//   &preset=cool-street                  selected priority preset
//   &weights=50,20,30                    sliders moved by hand, in %:
//                                        heat, vulnerable, lack of green
//   &buildable=1                         "Only show places we can build"
//                                        (0/1, when it isn't the preset's)
//
// `layers` uses the ids from MAP_LAYERS (config.js) and the
// data-layer names in index.html; "none" = every layer off.
// Anything missing, or not valid, means the normal starting map, so
// the address stays short until something is changed. Other
// parameters (lang, utm_…) are left alone.
// =============================================================

import { MAP_CONFIG, MAP_LAYERS, HEX_OPACITY, FACTORS, MIN_WEIGHT } from './config.js';
import { PRESETS } from './ui/presets.js';

const OVERLAYS = ['public', 'buildings', 'vacant', 'boundaries'];
const DEFAULT_VIEW = viewParams({ lat: MAP_CONFIG.center[1], lng: MAP_CONFIG.center[0] }, MAP_CONFIG.zoom);
const DEFAULT_LAYERS = MAP_LAYERS[0].id;
const DEFAULT_PRESET = 'balance';
const DEFAULT_OPACITY = Math.round(HEX_OPACITY * 100);
const WRITE_DELAY = 200; // ms; zooming ends in several quick moves

const pending = {};
let timer = null;

// 4 decimals ≈ 10 m.
function viewParams({ lat, lng }, zoom) {
  return {
    lat: String(Number(lat.toFixed(4))),
    lng: String(Number(lng.toFixed(4))),
    z: String(Number(zoom.toFixed(2))),
  };
}

// A number from the address, or null when missing / not a number.
function readNumber(params, name) {
  const text = params.get(name)?.trim();
  const value = Number(text);
  return text && Number.isFinite(value) ? value : null;
}

// "50,20,30" → { he: 0.5, v: 0.2, gd: 0.3 }, or null when it isn't
// three weights the sliders can have.
function readWeights(params) {
  const values = (params.get('weights') ?? '').split(',').map(Number);
  const sum = values.reduce((s, x) => s + x, 0);
  const valid = values.length === FACTORS.length
    && Math.abs(sum - 100) <= 1 // rounding, e.g. 33,33,33
    && values.every((x) => x >= MIN_WEIGHT * 100);
  return valid ? Object.fromEntries(FACTORS.map((f, i) => [f, values[i] / sum])) : null;
}

/**
 * What the address asks for.
 *
 * @returns {{
 *   view: { center: [number, number], zoom: number } | null,
 *   layers: { view: string|null, overlays: string[] } | null,
 *   opacity: number | null,   // 0–100
 *   satellite: boolean,
 *   preset: string | null,
 *   weights: Object<string, number> | null,   // wins over preset
 *   onlyBuildable: boolean | null,
 * }} null = not in the address (use the normal start)
 */
export function readUrlState() {
  const params = new URLSearchParams(location.search);

  // Only a place the map can show; zoom is kept within its limits.
  const [[west, south], [east, north]] = MAP_CONFIG.maxBounds;
  const lat = readNumber(params, 'lat');
  const lng = readNumber(params, 'lng');
  const z = readNumber(params, 'z') ?? MAP_CONFIG.zoom;
  const inside = lat !== null && lng !== null
    && lat >= south && lat <= north && lng >= west && lng <= east;

  const text = params.get('layers');
  const ids = (text ?? '').split(',').map((id) => id.trim());
  const view = MAP_LAYERS.find((l) => ids.includes(l.id))?.id ?? null;
  const overlays = OVERLAYS.filter((id) => ids.includes(id));
  const known = view !== null || overlays.length > 0 || text === 'none';

  const opacity = readNumber(params, 'opacity');

  return {
    view: inside
      ? { center: [lng, lat], zoom: Math.min(Math.max(z, MAP_CONFIG.minZoom), MAP_CONFIG.maxZoom) }
      : null,
    layers: known ? { view, overlays } : null,
    opacity: opacity !== null && opacity >= 0 && opacity <= 100 ? opacity : null,
    satellite: params.get('basemap') === 'satellite',
    preset: Object.hasOwn(PRESETS, params.get('preset') ?? '') ? params.get('preset') : null,
    weights: readWeights(params),
    onlyBuildable: { 0: false, 1: true }[params.get('buildable')] ?? null,
  };
}

// Write the changes that are waiting. A null value removes the
// parameter.
function write() {
  const url = new URL(location.href);
  Object.entries(pending).forEach(([name, value]) => {
    delete pending[name];
    if (value === null) url.searchParams.delete(name);
    else url.searchParams.set(name, value);
  });
  url.search = url.search.replace(/%2C/gi, ','); // easier to read
  if (url.href === location.href) return;
  try {
    // replaceState: no new step for the Back button. Called on the
    // prototype because Google Analytics replaces
    // history.replaceState and would count every move of the map as
    // a page view.
    History.prototype.replaceState.call(history, history.state, '', url);
  } catch { /* the browser limits how often this may run */ }
}

function queue(changes) {
  Object.assign(pending, changes);
  clearTimeout(timer);
  timer = setTimeout(write, WRITE_DELAY);
}

/**
 * Follow the map's centre and zoom.
 *
 * Flying to the user's own position is skipped (`fromLocation`, see
 * map/location.js): a copied link shouldn't give away where they are.
 *
 * @param {maplibregl.Map} map
 */
export function trackMapView(map) {
  map.on('moveend', (event) => {
    if (event.fromLocation) return;
    const params = viewParams(map.getCenter(), map.getZoom());
    const isDefault = Object.keys(params).every((k) => params[k] === DEFAULT_VIEW[k]);
    queue(isDefault ? { lat: null, lng: null, z: null } : params);
  });
}

/** @param {string[]} ids - ids of the layers that are on */
export function saveLayers(ids) {
  const text = ids.join(',') || 'none';
  queue({ layers: text === DEFAULT_LAYERS ? null : text });
}

/** @param {number} opacity - of the hexagon colours, 0–1 */
export function saveOpacity(opacity) {
  const value = Math.round(opacity * 100);
  queue({ opacity: value === DEFAULT_OPACITY ? null : String(value) });
}

/** @param {boolean} on - is the orthophoto shown? */
export function saveSatellite(on) {
  queue({ basemap: on ? 'satellite' : null });
}

/**
 * Priorities: the preset, or the weights when they were set by hand.
 *
 * @param {{ preset: string, weights: Object<string, number>, onlyBuildable: boolean }} state
 */
export function savePriorities({ preset, weights, onlyBuildable }) {
  const custom = !Object.hasOwn(PRESETS, preset);
  // 2 decimals: moving one slider leaves fractions in the others.
  const text = FACTORS.map((f) => Number((weights[f] * 100).toFixed(2))).join(',');
  const usual = custom ? false : PRESETS[preset].onlyBuildable;
  queue({
    preset: custom || preset === DEFAULT_PRESET ? null : preset,
    weights: custom ? text : null,
    buildable: onlyBuildable === usual ? null : String(Number(onlyBuildable)),
  });
}
