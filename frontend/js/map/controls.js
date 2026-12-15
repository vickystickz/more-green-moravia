// =============================================================
// map/controls.js
// Connects the buttons that float on the map (designed in Figma)
// to the MapLibre map: home, zoom, my location, and the map
// layers panel open / close.
// =============================================================

import { MAP_CONFIG } from '../config.js';
import { isOrthoOn, setOrthoBasemap } from './basemap.js';
import { applyDom } from '../ui/i18n.js';
import { foldLayersPanel } from '../ui/phone.js';
import { saveSatellite } from '../url-state.js';
import { initLocation } from './location.js';

/**
 * Wire up all map buttons.
 *
 * @param {maplibregl.Map} map
 * @param {{ satellite?: boolean }} [start] - satellite: open with the
 *   orthophoto
 */
export function initMapControls(map, { satellite = false } = {}) {
  // ---------- Home ----------
  // Fly back to the starting view (centre and zoom from config.js).
  document.getElementById('btn-home')
    .addEventListener('click', () => {
      map.flyTo({
        center: MAP_CONFIG.center,
        zoom: MAP_CONFIG.zoom,
        bearing: 0,
        pitch: 0,
      });
    });

  // ---------- Zoom in / out ----------
  document.getElementById('btn-zoom-in')
    .addEventListener('click', () => map.zoomIn());

  document.getElementById('btn-zoom-out')
    .addEventListener('click', () => map.zoomOut());

  // ---------- My location ----------
  // Green dot + "Clear" state: see location.js.
  initLocation(map);

  // ---------- Basemap switch ----------
  // Toggles between the light basemap and the ČÚZK orthophoto.
  // The button shows a picture of the one it switches to.
  const basemapBtn = document.getElementById('btn-basemap');
  function setSatellite(on) {
    setOrthoBasemap(map, on);
    const key = on ? 'btn.toMap' : 'btn.toSatellite';
    basemapBtn.dataset.next = on ? 'map' : 'satellite';
    basemapBtn.dataset.i18nAttr = `aria-label:${key},title:${key}`;
    applyDom(basemapBtn.parentElement);
  }
  if (satellite) setSatellite(true);
  basemapBtn.addEventListener('click', () => {
    setSatellite(!isOrthoOn());
    saveSatellite(isOrthoOn());
  });

  // ---------- Map layers panel: open / close ----------
  const toggle = document.getElementById('layers-toggle');
  const body = document.getElementById('layers-body');

  toggle.addEventListener('click', () => {
    const isOpen = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(!isOpen));
    body.hidden = isOpen; // hide when it was open, show when closed
  });
  foldLayersPanel(); // small screens start with the map free
}
