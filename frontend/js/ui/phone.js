// =============================================================
// ui/phone.js
// Helpers for small screens. The width is the same as in the
// "@media (max-width: 768px)" rules in css/.
// =============================================================

import { applyDom } from './i18n.js';

export const phone = matchMedia('(max-width: 768px)');

// Also low windows, such as a phone held sideways.
const low = matchMedia('(max-height: 500px)');

/** Fold the Map layers panel where it would cover most of the map. */
export function foldLayersPanel() {
  const toggle = document.getElementById('layers-toggle');
  if ((phone.matches || low.matches) && toggle.getAttribute('aria-expanded') === 'true') toggle.click();
}

/** Shorter intro and search hint on phones, the full ones elsewhere. */
export function initShortTexts() {
  const intro = document.getElementById('intro-text');
  const search = document.getElementById('search-input');
  function update() {
    const end = phone.matches ? 'Short' : '';
    intro.dataset.i18n = `intro.text${end}`;
    search.dataset.i18nAttr = `placeholder:search.placeholder${end}`;
    applyDom();
  }
  phone.addEventListener('change', update);
  update();
}
