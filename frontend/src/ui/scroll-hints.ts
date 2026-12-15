// A bar that must stay one row: when its buttons are wider than it, it scrolls sideways with its scrollbar hidden,
// and an arrow at each end shows there is more that way (a click on it scrolls there). The mouse wheel scrolls it too.
import { el, setHidden } from './dom';
import { icon } from './icons';
import { t } from './i18n';

export function scrollHints(scroller: HTMLElement): () => void {
  const host = scroller.parentElement ?? scroller;
  host.classList.add('fm-sh-host');
  scroller.classList.add('fm-sh-scroller');
  const mk = (side: 'start' | 'end'): HTMLButtonElement => {
    const b = el<HTMLButtonElement>(`<button class="fm-sh fm-sh-${side}" type="button" tabindex="-1" hidden>${icon(side === 'start' ? 'chevronLeft' : 'chevronRight', 14)}</button>`);
    b.title = t(side === 'start' ? 'More to the left' : 'More to the right');
    b.setAttribute('aria-label', b.title);
    return b;
  };
  const start = mk('start'), end = mk('end');
  host.append(start, end);
  const rtl = (): boolean => getComputedStyle(scroller).direction === 'rtl';
  let lastTop = '', lastH = '';
  const update = (): void => {
    const max = scroller.scrollWidth - scroller.clientWidth;
    const x = Math.abs(scroller.scrollLeft);
    if (start.hidden !== !(max > 1 && x > 1)) setHidden(start, !(max > 1 && x > 1));
    if (end.hidden !== !(max > 1 && x < max - 1)) setHidden(end, !(max > 1 && x < max - 1));
    // the arrows lie over the bar's own ends, wherever it sits in its parent
    const top = `${scroller.offsetTop}px`, h = `${scroller.offsetHeight}px`;
    if (top !== lastTop || h !== lastH) {
      lastTop = top; lastH = h;
      for (const b of [start, end]) { b.style.top = top; b.style.height = h; }
    }
  };
  const go = (dir: 1 | -1): void => {
    const step = Math.max(80, scroller.clientWidth * 0.6) * dir * (rtl() ? -1 : 1);
    scroller.scrollBy({ left: step, behavior: 'smooth' });
  };
  start.addEventListener('click', () => go(-1));
  end.addEventListener('click', () => go(1));
  scroller.addEventListener('scroll', update, { passive: true });
  scroller.addEventListener('wheel', (e) => {
    if (scroller.scrollWidth <= scroller.clientWidth + 1 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    scroller.scrollLeft += e.deltaY * (rtl() ? -1 : 1);
    e.preventDefault();
  }, { passive: false });
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(update).observe(scroller);
  new MutationObserver(() => requestAnimationFrame(update)).observe(scroller, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });
  requestAnimationFrame(update);
  return update;
}
