// =============================================================
// map/hover-popup.js
// Small popup that follows the mouse over the layers switched on
// in the Map layers panel: public buildings, buildings, brownfields
// and microzones. It shows only the main facts of one feature, the
// topmost one under the mouse (LAYERS order).
//
// Mouse only: on touch screens a tap opens the area details.
// =============================================================

import { t, num } from '../ui/i18n.js';

const canHover = matchMedia('(hover: hover)');

// OpenStreetMap building types → text key `building.<group>`. Types
// not listed here are shown as "Building" (or "Public building").
const TYPE_GROUPS = {
  house: ['house', 'detached', 'semidetached_house', 'terrace', 'bungalow'],
  apartments: ['apartments'],
  residential: ['residential'],
  garage: ['garage', 'garages', 'carport'],
  industrial: ['industrial'],
  warehouse: ['warehouse'],
  farm: ['barn', 'farm_auxiliary'],
  greenhouse: ['greenhouse'],
  shed: ['shed', 'outbuilding', 'cabin', 'hut', 'allotment_house'],
  shelter: ['roof', 'shelter'],
  shop: ['retail', 'supermarket', 'mall', 'kiosk'],
  commercial: ['commercial'],
  office: ['office', 'company'],
  hotel: ['hotel'],
  food: ['fast_food', 'cafe', 'pub'],
  worship: ['place_of_worship', 'chapel', 'cathedral', 'monastery'],
  school: ['school'],
  kindergarten: ['kindergarten'],
  university: ['university', 'college'],
  dormitory: ['dormitory'],
  hospital: ['hospital'],
  doctor: ['clinic', 'doctors'],
  pharmacy: ['pharmacy'],
  social: ['social_facility', 'social_centre'],
  library: ['library'],
  police: ['police'],
  fireStation: ['fire_station'],
  government: ['government', 'townhall'],
  court: ['courthouse'],
  transport: ['transportation', 'train_station', 'bus_station'],
  parking: ['parking'],
  construction: ['construction'],
};
const GROUP_OF = Object.fromEntries(
  Object.entries(TYPE_GROUPS).flatMap(([group, types]) => types.map((type) => [type, group])));

// Ownership as written in the city's brownfields file → text key.
const OWNERSHIP = {
  'veřejné': 'ownership.public',
  'soukromé': 'ownership.private',
  'smíšené': 'ownership.mixed',
};

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);

// Each describe function returns { title, rows: [[label, value], …] }.

function describeBuilding(p) {
  const group = GROUP_OF[p.type];
  const fallback = p.category === 'public' ? 'building.public' : 'building.other';
  const type = t(group ? `building.${group}` : fallback);
  return {
    title: p.name || type,
    rows: [
      p.name && [t('hover.type'), type],
      isNumber(p.area_m2) && [t('hover.footprint'), `${num(p.area_m2)} m²`],
    ],
  };
}

function describeBrownfield(p) {
  // Small sites in m², the rest in hectares.
  const size = p.area_ha < 1 ? `${num(p.area_ha * 10000)} m²` : `${num(p.area_ha, 1)} ha`;
  return {
    title: p.name || t('hover.brownfield'),
    rows: [
      isNumber(p.area_ha) && [t('hover.size'), size],
      OWNERSHIP[p.ownership] && [t('hover.ownership'), t(OWNERSHIP[p.ownership])],
    ],
  };
}

function describeMicrozone(p) {
  return {
    title: String(p.Name || t('area.unnamed')).replace(/^Mikrozóna\s+/i, ''),
    rows: [
      // Same residents column as the backend (app/ingest.py).
      isNumber(p.PopGrid_No) && [t('hover.residents'), num(p.PopGrid_No)],
      isNumber(p.Termal_MEA) && [t('hover.surfaceTemp'), `${num(p.Termal_MEA, 1)} °C`],
    ],
  };
}

// Fill layers that react to the mouse, most specific first.
const LAYERS = [
  ['buildings-public-fill', describeBuilding],
  ['buildings-fill', describeBuilding],
  ['brownfields-fill', describeBrownfield],
  ['microzones-fill', describeMicrozone],
];

function content({ title, rows }) {
  const box = document.createElement('div');
  const name = document.createElement('strong');
  name.className = 'hover-popup__title';
  name.textContent = title;
  box.append(name);
  rows.filter(Boolean).forEach(([label, value]) => {
    const row = document.createElement('div');
    row.className = 'hover-popup__row';
    const key = document.createElement('span');
    key.textContent = label;
    const val = document.createElement('span');
    val.textContent = value;
    row.append(key, val);
    box.append(row);
  });
  return box;
}

/**
 * Show the popup for whatever switched-on layer is under the mouse.
 * Hidden layers are never found by queryRenderedFeatures, so the eye
 * buttons need no extra wiring here.
 *
 * @param {maplibregl.Map} map
 */
export function initHoverPopup(map) {
  const popup = new maplibregl.Popup({
    closeButton: false,
    closeOnClick: false,
    className: 'hover-popup',
    maxWidth: '240px',
    offset: 12,
  });
  let shown = null; // text on screen, so it is only redrawn when it changes

  function hide() {
    popup.remove();
    shown = null;
  }

  function featureAt(point) {
    const layers = LAYERS.map(([id]) => id).filter((id) => map.getLayer(id));
    if (!layers.length) return null;
    const found = map.queryRenderedFeatures(point, { layers });
    for (const [id, describe] of LAYERS) {
      const feature = found.find((f) => f.layer.id === id);
      if (feature) return describe(feature.properties);
    }
    return null;
  }

  map.on('mousemove', (e) => {
    // Not while dragging, nor over a clicked popup or marker.
    const onMap = e.originalEvent.target === map.getCanvas();
    const info = canHover.matches && onMap && !e.originalEvent.buttons ? featureAt(e.point) : null;
    if (!info) {
      hide();
      return;
    }
    const key = JSON.stringify(info);
    if (key !== shown) {
      popup.setDOMContent(content(info));
      shown = key;
    }
    popup.setLngLat(e.lngLat);
    if (!popup.isOpen()) popup.addTo(map);
  });
  map.on('mouseout', hide);
  // The feature under a still mouse changes when the map moves, and
  // a click opens the area details or an Ask AI popup.
  map.on('movestart', hide);
  map.on('click', hide);
  // A layer was switched off (e.g. by an Ask AI answer).
  document.getElementById('layers-body').addEventListener('click', hide);
}
