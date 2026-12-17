import { t } from './i18n';

/** Where a scrolled view stands: its first shown unit, how many units show, and how many there are in all. */
export interface BarState { pos: number; view: number; total: number }

export interface DragBar {
  readonly el: HTMLElement;
  /** Redraws the thumb from the view's state; the bar hides when everything already shows. */
  update(): void;
}

/**
 * A thin scrollbar a mouse, pen or finger can drag, for views whose own scrollbars the app hides. Dragging the thumb
 * moves the view; pressing the track pages toward the press. The bar is placed by its parent's CSS.
 */
export function dragBar(axis: 'x' | 'y', state: () => BarState | null, setPos: (pos: number) => void, label: string): DragBar {
  const el = document.createElement('div');
  el.className = `fm-dbar is-${axis}`;
  el.setAttribute('role', 'scrollbar');
  el.setAttribute('aria-orientation', axis === 'x' ? 'horizontal' : 'vertical');
  el.setAttribute('aria-label', t(label));
  const thumb = document.createElement('div');
  thumb.className = 'fm-dbar-thumb';
  el.append(thumb);
  const len = (): number => (axis === 'x' ? el.clientWidth : el.clientHeight);
  const at = (e: PointerEvent): number => { const r = el.getBoundingClientRect(); return axis === 'x' ? e.clientX - r.left : e.clientY - r.top; };
  let shown = '';
  const update = (): void => {
    const s = state();
    const off = !s || s.total <= s.view + 0.5 || s.total <= 0;
    el.hidden = off;
    if (off || !s) return;
    const L = len(), size = Math.max(24, (s.view / s.total) * L), room = Math.max(0, L - size);
    const max = Math.max(1e-6, s.total - s.view);
    const off2 = (Math.max(0, Math.min(max, s.pos)) / max) * room;
    const key = `${Math.round(size)}|${Math.round(off2)}`;
    if (key === shown) return;
    shown = key;
    if (axis === 'x') { thumb.style.width = `${size}px`; thumb.style.transform = `translateX(${off2}px)`; }
    else { thumb.style.height = `${size}px`; thumb.style.transform = `translateY(${off2}px)`; }
    el.setAttribute('aria-valuenow', String(Math.round((s.pos / max) * 100)));
  };
  let drag: { id: number; p0: number; pos0: number } | null = null;
  el.addEventListener('pointerdown', (e) => {
    const s = state();
    if (!s || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.target !== thumb) {
      const r = thumb.getBoundingClientRect(), p = axis === 'x' ? e.clientX : e.clientY, lo = axis === 'x' ? r.left : r.top;
      setPos(s.pos + (p < lo ? -s.view : s.view) * 0.9);
      update();
      return;
    }
    drag = { id: e.pointerId, p0: at(e), pos0: s.pos };
    el.setPointerCapture(e.pointerId);
    el.classList.add('is-on');
  });
  el.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const s = state();
    if (!s) return;
    const L = len(), size = Math.max(24, (s.view / s.total) * L), room = Math.max(1, L - size);
    setPos(drag.pos0 + ((at(e) - drag.p0) / room) * Math.max(0, s.total - s.view));
    update();
  });
  const end = (e: PointerEvent): void => {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    el.classList.remove('is-on');
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
  return { el, update };
}

/** Drag bars on an element that scrolls by itself (its own scrollbars hidden): one per axis asked for. */
export function scrollerBars(scroller: HTMLElement, axes: Array<'x' | 'y'>, label: string): void {
  const host = scroller.parentElement;
  if (!host) return;
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  const bars = axes.map((axis) => dragBar(axis,
    () => (axis === 'x' ? { pos: scroller.scrollLeft, view: scroller.clientWidth, total: scroller.scrollWidth } : { pos: scroller.scrollTop, view: scroller.clientHeight, total: scroller.scrollHeight }),
    (pos) => { if (axis === 'x') scroller.scrollLeft = pos; else scroller.scrollTop = pos; },
    label));
  const place = (): void => {
    for (const [k, b] of bars.entries()) {
      const axis = axes[k];
      const st = b.el.style;
      if (axis === 'y') {
        st.top = `${scroller.offsetTop}px`;
        st.height = `${scroller.clientHeight}px`;
        st.left = `${scroller.offsetLeft + scroller.offsetWidth - 8}px`;
      } else {
        st.left = `${scroller.offsetLeft}px`;
        st.width = `${scroller.clientWidth}px`;
        st.top = `${scroller.offsetTop + scroller.offsetHeight - 8}px`;
      }
      b.update();
    }
  };
  for (const b of bars) host.append(b.el);
  scroller.addEventListener('scroll', () => { for (const b of bars) b.update(); }, { passive: true });
  const ro = new ResizeObserver(place);
  ro.observe(scroller);
  ro.observe(host);
  new MutationObserver(() => { for (const b of bars) b.update(); }).observe(scroller, { childList: true, subtree: true });
  place();
}
