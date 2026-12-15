// =============================================================
// ui/presets.js
// Preset tiles. A preset sets the three weights and the
// "Only show places we can build" toggle in one click.
// Green roofs needs building energy data, so it is shown but
// disabled for now.
//
// The words (title, short text, tooltip explanation) are in
// data/lang/*.json under preset.<id>.title / .text / .explain.
// =============================================================

import { t, onLangChange } from './i18n.js';

const third = 1 / 3;
const BALANCE = { he: third, v: third, gd: third };

export const PRESETS = {
  'balance': { weights: BALANCE, onlyBuildable: false },
  'cool-street': { weights: { he: 0.5, v: 0.2, gd: 0.3 }, onlyBuildable: false },
  'protect-vulnerable': { weights: { he: 0.3, v: 0.5, gd: 0.2 }, onlyBuildable: false },
  'pocket-parks': { weights: { he: 0.2, v: 0.4, gd: 0.4 }, onlyBuildable: false },
  'quick-wins': { weights: BALANCE, onlyBuildable: true },
};

// Shown but not clickable yet (tooltip text only).
export const COMING_SOON = ['green-roofs'];

// Weights this close (0.5 %) count as the same: moving one slider
// leaves fractions in the other two.
const TOLERANCE = 0.005 + 1e-9;

/**
 * The preset these settings belong to. Weights decide; the toggle
 * only picks between presets with the same weights (Balance and
 * Quick wins).
 *
 * @returns {string} preset id, or 'custom' when no preset fits
 */
export function matchPreset(weights, onlyBuildable) {
  const same = Object.keys(PRESETS).filter((id) =>
    Object.entries(PRESETS[id].weights).every(([f, w]) => Math.abs(weights[f] - w) <= TOLERANCE));
  return same.find((id) => PRESETS[id].onlyBuildable === onlyBuildable) ?? same[0] ?? 'custom';
}

/**
 * Wire up the preset tiles and the Reset button.
 *
 * @param {(preset: { weights: Object, onlyBuildable: boolean }, id: string) => void} apply
 *   sets the weights and the toggle, then redraws
 * @returns {{ select: (id: string) => void, show: (id: string) => void }}
 *   select: choose a preset from code (same as clicking its tile);
 *   show: only mark a preset (or 'custom') as the current one, used
 *   when the sliders or the toggle were moved by hand
 */
export function initPresets(apply) {
  const tiles = [...document.querySelectorAll('.preset[data-preset]')];
  const note = document.getElementById('preset-note');
  const customBadge = document.getElementById('custom-badge');
  let current = 'balance'; // preset id, or 'custom'

  function drawNote() {
    note.innerHTML = '';
    const strong = document.createElement('strong');
    strong.textContent = `${t(`preset.${current}.title`)}:`;
    note.append(strong, ` ${t(`preset.${current}.text`)}`);
  }

  // Light up the tile; for 'custom' no tile, but the "Custom" badge.
  function show(id) {
    if (id === current) return;
    current = id;
    tiles.forEach((tile) => tile.setAttribute('aria-pressed', String(tile.dataset.preset === id)));
    customBadge.hidden = id !== 'custom';
    drawNote();
  }

  function select(id) {
    const preset = PRESETS[id];
    if (!preset) return;
    show(id);
    apply(preset, id);
  }

  tiles.forEach((tile) => {
    tile.addEventListener('click', () => {
      // "Limited data" presets are visible but do nothing yet.
      if (tile.getAttribute('aria-disabled') === 'true') return;
      select(tile.dataset.preset);
    });
  });

  // Reset = Balance weights, toggle off.
  document.getElementById('reset-weights')
    .addEventListener('click', () => select('balance'));

  drawNote();
  onLangChange(drawNote);

  return { select, show };
}
