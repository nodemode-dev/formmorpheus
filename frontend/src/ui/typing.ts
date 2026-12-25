// The on-screen keyboard of an Android phone or tablet makes the window shorter while a field is typed in. The field stays
// in view: what it lies in scrolls to it, and a card held at a fixed place moves up with it.
import { onAndroid } from '../platform/android';

const FIELD = 'input:not([type="checkbox"], [type="radio"], [type="range"], [type="button"], [type="color"], [type="file"]), textarea, [contenteditable="true"]';
const ROOM = 8;

/** The field being typed in inside `within`, or null. */
export function typingIn(within: Node): HTMLElement | null {
  const at = document.activeElement;
  return at instanceof HTMLElement && at.matches(FIELD) && within.contains(at) ? at : null;
}

/** Scrolls only what a person could scroll too, so nothing stays shifted when the keyboard goes. */
export function revealField(field: HTMLElement): void {
  for (let p = field.parentElement; p; p = p.parentElement) {
    if (p.scrollHeight <= p.clientHeight || !/auto|scroll/.test(getComputedStyle(p).overflowY)) continue;
    const f = field.getBoundingClientRect(), b = p.getBoundingClientRect();
    const top = Math.max(0, b.top) + ROOM, bottom = Math.min(window.innerHeight, b.bottom) - ROOM;
    const by = f.top < top || f.height > bottom - top ? f.top - top : f.bottom > bottom ? f.bottom - bottom : 0;
    if (by) p.scrollTop += by;
  }
}

/** Calls `place` when the window changes height, not width, under a field in `card`: a keyboard came or went. Android only. */
export function onKeyboard(card: HTMLElement, place: () => void): void {
  if (!onAndroid()) return;
  let wide = window.innerWidth;
  window.addEventListener('resize', () => {
    const same = window.innerWidth === wide;
    wide = window.innerWidth;
    if (same && typingIn(card)) place();
  });
}

/** Below this height the panel that is typed in takes the Timeline's room too (styles/android.css, is-typing). */
const SHORT = 500;
const GIVES_WAY = '.fm-split, .fm-tl-host, .fm-fr-grid, .fm-sch';

export function keepFieldInView(): void {
  let frame = 0, wide = window.innerWidth, high = window.innerHeight, fingers = 0;
  const root = document.documentElement;
  const mode = (): void => {
    const f = typingIn(document);
    const short = !!f && window.innerHeight < Math.min(SHORT, high - 100);
    root.classList.toggle('has-keyboard', short);
    root.classList.toggle('is-typing', short && !!f?.closest('.cv-main') && !f.closest(GIVES_WAY));
  };
  // the panels come back only once no finger is down: a button must not move away under the tap that ended the typing
  const left = (): void => { window.setTimeout(() => { if (!fingers && !typingIn(document)) root.classList.remove('is-typing', 'has-keyboard'); }, 60); };
  window.addEventListener('pointerdown', () => { fingers++; }, true);
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => { fingers = Math.max(0, fingers - 1); left(); }, true);
  window.addEventListener('focusout', left);
  window.addEventListener('resize', () => {
    high = window.innerWidth === wide ? Math.max(high, window.innerHeight) : window.innerHeight;
    wide = window.innerWidth;
    mode();
    cancelAnimationFrame(frame);
    // one frame later, once the panels have taken their new sizes
    frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => { const f = typingIn(document); if (f) revealField(f); }); });
  });
}
