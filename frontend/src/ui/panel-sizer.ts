import { t } from './i18n';

export interface SizerOptions {
  /** The element whose width is measured when a drag starts. */
  panel: HTMLElement;
  /** Where the CSS variable is written (the grid that reads it). */
  host: HTMLElement;
  name: string;
  store: string;
  /** Which edge of the panel the handle sits on: dragging it outward widens the panel. */
  edge: 'start' | 'end';
  min: number;
  max: () => number;
  label: string;
  /** Where the handle goes, when that is not `panel` (a scrolling panel, whose own edge would scroll with it). */
  mount?: HTMLElement;
}

const rtl = (): boolean => document.documentElement.dir === 'rtl';

/** A handle on a panel's edge that widens or narrows it by mouse, pen or touch, kept for the next start. */
export function attachSizer(o: SizerOptions): HTMLElement {
  const handle = document.createElement('div');
  handle.className = `fm-psize is-${o.edge}`;
  handle.setAttribute('role', 'separator');
  handle.setAttribute('aria-orientation', 'vertical');
  handle.setAttribute('aria-label', t(o.label));
  handle.title = t(o.label);
  const apply = (w: number): void => { o.host.style.setProperty(o.name, `${Math.round(w)}px`); };
  try { const w = Number(localStorage.getItem(o.store)); if (w >= o.min) apply(Math.min(w, o.max())); } catch { /* the default width */ }
  let start: { x: number; w: number; id: number } | null = null;
  handle.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    start = { x: e.clientX, w: o.panel.getBoundingClientRect().width, id: e.pointerId };
    handle.setPointerCapture(e.pointerId);
    handle.classList.add('is-on');
  });
  handle.addEventListener('pointermove', (e) => {
    if (!start || e.pointerId !== start.id) return;
    const dx = (e.clientX - start.x) * (rtl() ? -1 : 1) * (o.edge === 'end' ? 1 : -1);
    apply(Math.max(o.min, Math.min(o.max(), start.w + dx)));
  });
  const end = (): void => {
    if (!start) return;
    start = null;
    handle.classList.remove('is-on');
    try { localStorage.setItem(o.store, String(Math.round(o.panel.getBoundingClientRect().width))); } catch { /* not kept */ }
  };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
  handle.addEventListener('dblclick', () => {
    o.host.style.removeProperty(o.name);
    try { localStorage.removeItem(o.store); } catch { /* nothing kept */ }
  });
  (o.mount ?? o.panel).append(handle);
  return handle;
}
