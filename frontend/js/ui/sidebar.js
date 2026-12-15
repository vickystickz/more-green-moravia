// =============================================================
// ui/sidebar.js
// Phones only (up to 768px): the sidebar's priorities and ranking
// are a panel that slides in from the left over the map, like the
// Ask AI panel does from the right. The button next to the logo
// opens it. On larger screens the sidebar is always visible and
// this file does nothing. The look is in css/components/sidebar.css.
// =============================================================

import { phone } from './phone.js';

/**
 * @returns {{ close: () => void }} close the panel (does nothing on
 *   larger screens or when it is already closed)
 */
export function initSidebar() {
  const app = document.querySelector('.app');
  const panel = document.getElementById('sidebar-panel');
  const toggle = document.getElementById('sidebar-toggle');
  const closeBtn = document.getElementById('sidebar-close');
  // Covered by the open panel: not reachable with the keyboard.
  const behind = [document.querySelector('.app-header'), document.querySelector('.map-frame')];

  const isOpen = () => app.classList.contains('is-sidebar-open');

  function setOpen(open) {
    if (open === isOpen()) return;
    app.classList.toggle('is-sidebar-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    behind.forEach((el) => { el.inert = open; });
    if (phone.matches) (open ? closeBtn : toggle).focus({ preventScroll: true });
  }

  toggle.addEventListener('click', () => setOpen(!isOpen()));
  closeBtn.addEventListener('click', () => setOpen(false));
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setOpen(false);
  });
  // Phone turned sideways, window made wider: back to the normal sidebar.
  phone.addEventListener('change', () => setOpen(false));

  return { close: () => setOpen(false) };
}
