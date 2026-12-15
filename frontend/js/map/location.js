// =============================================================
// map/location.js
// The "my location" button. One button, three states
// (data-state on the button; the look is in css/map.css):
//
//   idle     → click: ask the browser for the position
//   locating → icon fades in and out; click: cancel
//   active   → green dot on the map, button says "Clear";
//              click: remove the dot and stop following
//
// The dot follows the user while it is shown. The position stays
// in the browser: it is never sent or saved anywhere.
// Browsers only allow geolocation on https:// or localhost.
// =============================================================

import { MAP_CONFIG } from '../config.js';
import { applyDom } from '../ui/i18n.js';

const LOCATE_ZOOM = 15;        // closest zoom we fly to
const MESSAGE_MS = 6000;       // how long an error message stays
const MAX_CIRCLE_PX = 3000;    // a larger circle covers the whole map anyway
const EARTH_CIRCUMFERENCE = 40075016.686; // metres, at the equator

// Button text per state (keys in data/lang/*.json).
const BUTTON_TEXT = {
  idle: 'btn.locate',
  locating: 'btn.locateCancel',
  active: 'btn.locateClear',
};

const GEO_OPTIONS = { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 };

/** Is the position inside the area the map can show? */
function isOnMap(lng, lat) {
  const [[west, south], [east, north]] = MAP_CONFIG.maxBounds;
  return lng >= west && lng <= east && lat >= south && lat <= north;
}

// On a phone the open map layers panel covers the middle of the
// map, so the dot would be hidden behind it. Fold the panel.
function foldLayersPanel() {
  const toggle = document.getElementById('layers-toggle');
  if (window.matchMedia('(max-width: 768px)').matches
    && toggle.getAttribute('aria-expanded') === 'true') toggle.click();
}

/**
 * Wire up the "my location" button.
 *
 * @param {maplibregl.Map} map
 */
export function initLocation(map) {
  const btn = document.getElementById('btn-locate');
  const message = document.getElementById('locate-message');

  let state = 'idle';
  let watchId = null;
  let messageTimer = null;
  let marker = null;   // the dot, its pulse and the accuracy circle
  let circle = null;   // accuracy circle element inside the marker
  let accuracy = 0;    // metres

  function setState(next) {
    state = next;
    btn.dataset.state = next;
    btn.setAttribute('aria-busy', String(next === 'locating'));
    const key = BUTTON_TEXT[next];
    btn.dataset.i18nAttr = `aria-label:${key},title:${key}`;
    applyDom(btn.parentElement);
  }

  function hideMessage() {
    clearTimeout(messageTimer);
    delete message.dataset.i18n;
    message.textContent = '';
  }

  function showMessage(key) {
    hideMessage();
    message.dataset.i18n = key; // so it follows the language switch
    applyDom(message.parentElement);
    messageTimer = setTimeout(hideMessage, MESSAGE_MS);
  }

  // The accuracy circle is in metres, so its size in pixels
  // changes with the zoom.
  function resizeCircle() {
    if (!marker) return;
    const { lat } = marker.getLngLat();
    const metresPerPixel = (EARTH_CIRCUMFERENCE * Math.cos((lat * Math.PI) / 180))
      / (512 * 2 ** map.getZoom());
    const size = (2 * accuracy) / metresPerPixel;
    circle.hidden = size > MAX_CIRCLE_PX;
    circle.style.width = `${size}px`;
    circle.style.height = `${size}px`;
  }

  function drawMarker(lngLat) {
    if (!marker) {
      const el = document.createElement('div');
      el.className = 'user-location';
      el.setAttribute('role', 'img');
      el.dataset.i18nAttr = 'aria-label:map.youAreHere';
      el.innerHTML = `
        <span class="user-location__accuracy"></span>
        <span class="user-location__pulse"></span>
        <span class="user-location__dot"></span>`;
      circle = el.querySelector('.user-location__accuracy');
      marker = new maplibregl.Marker({ element: el }).setLngLat(lngLat).addTo(map);
      applyDom(map.getContainer());
      map.on('zoom', resizeCircle);
    }
    marker.setLngLat(lngLat);
    resizeCircle();
  }

  // Back to the start: no dot, no following.
  function stop() {
    if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    watchId = null;
    map.off('zoom', resizeCircle);
    marker?.remove();
    marker = null;
    circle = null;
    setState('idle');
  }

  function onPosition({ coords }) {
    if (state === 'idle') return; // cancelled in the meantime
    const { longitude: lng, latitude: lat } = coords;

    if (!isOnMap(lng, lat)) {
      stop();
      showMessage('locate.outside');
      return;
    }

    const isFirst = state === 'locating';
    accuracy = coords.accuracy;
    drawMarker([lng, lat]);

    // Move the map only the first time, so it doesn't jump while
    // the user is exploring. A rough position gets a wider view.
    if (isFirst) {
      setState('active');
      foldLayersPanel();
      map.fitBounds(maplibregl.LngLatBounds.fromLngLat(
        new maplibregl.LngLat(lng, lat), accuracy), {
        maxZoom: Math.max(map.getZoom(), LOCATE_ZOOM),
        padding: 40,
      }, { fromLocation: true }); // not saved in the address (url-state.js)
    }
  }

  function onError(err) {
    if (state === 'idle') return;
    const denied = err.code === err.PERMISSION_DENIED;
    // Signal lost for a moment: keep the last known position.
    if (state === 'active' && !denied) return;
    console.warn('Location not available:', err.message);
    stop();
    showMessage(denied ? 'locate.denied' : 'locate.error');
  }

  btn.addEventListener('click', () => {
    hideMessage();
    if (state !== 'idle') {
      stop();
      return;
    }
    if (!('geolocation' in navigator)) {
      showMessage('locate.error');
      return;
    }
    setState('locating');
    watchId = navigator.geolocation.watchPosition(onPosition, onError, GEO_OPTIONS);
  });

  setState('idle');
}
