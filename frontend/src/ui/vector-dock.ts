import { el, q, setClass, setHidden } from './dom';
import { icon } from './icons';
import { t } from './i18n';
import { attachSizer } from './panel-sizer';
import { scrollerBars } from './drag-bar';
import { onKeyboard } from './typing';

const FOLD_KEY = 'formmorpheus.vecDock.folds';
const OPEN_KEY = 'formmorpheus.vecDock.open';

/** What opens over a drawing panel: a press there keeps the panel, and Escape closes that first. */
export const ABOVE = '.cv-menu, .cv-dd-pop, .cv-dialog, .cv-kit-fly, .fm-pop';
export const openAbove = (): boolean => Array.from(document.querySelectorAll(ABOVE)).some((x) => x.getClientRects().length > 0);

function readFolds(): Record<string, boolean> {
  try { const v = JSON.parse(localStorage.getItem(FOLD_KEY) ?? '{}') as unknown; return v && typeof v === 'object' ? v as Record<string, boolean> : {}; } catch { return {}; }
}

/**
 * The drawing panels docked down the right of the Stage while a Vector drawing is open, each folding on its head, with
 * a column of their icons on the dock's outer edge, as FormPath has it. With the dock open an icon unfolds its panel
 * and scrolls it to the top; with the dock hidden the column stays and an icon opens that panel in a small panel beside
 * it. The dock's width (the edge on its left), each fold and whether it shows are kept for the next visit. Built once;
 * panels are filled by their owners and only patched after.
 */
export class VecDock {
  readonly root: HTMLElement;
  private readonly body: HTMLElement;
  private readonly strip: HTMLElement;
  private readonly end: HTMLElement;
  private readonly folds = readFolds();
  private open = true;
  private fly: HTMLElement | null = null;
  private flown: { pnl: HTMLElement; mark: Comment; btn: HTMLElement } | null = null;

  constructor(private readonly wrap: HTMLElement, private readonly iconOf: (name: string, size: number) => string = icon) {
    this.root = el('<aside class="fm-vec-dock"><div class="fm-vec-dock-body"><div class="fm-vec-dock-end" aria-hidden="true"></div></div><nav class="fm-vec-strip"></nav></aside>');
    this.root.setAttribute('aria-label', t('Drawing panels'));
    this.body = q(this.root, '.fm-vec-dock-body');
    this.end = q(this.root, '.fm-vec-dock-end');
    this.strip = q(this.root, '.fm-vec-strip');
    this.strip.setAttribute('aria-label', t('Drawing panels'));
    // on a phone the panels would cover the whole canvas, so they start as their icons
    const first = document.documentElement.dataset.form !== 'phone';
    try { const kept = localStorage.getItem(OPEN_KEY); this.open = kept === null ? first : kept !== '0'; } catch { this.open = first; }
    this.body.addEventListener('click', (e) => {
      const head = (e.target as HTMLElement).closest<HTMLElement>('.fm-vec-pnl-head');
      if (!head || !this.body.contains(head)) return;
      const pnl = head.parentElement as HTMLElement;
      this.fold(pnl.dataset.pnl ?? '', !pnl.classList.contains('is-folded'));
    });
    this.strip.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('.fm-vec-strip-btn');
      if (btn?.dataset.pnl) this.reveal(btn.dataset.pnl);
    });
  }

  /** Called once the dock is in the page: the width edge and the drag bar need its layout. */
  mount(): void {
    attachSizer({ panel: this.body, mount: this.root, host: this.wrap, name: '--fm-vec-dock-w', store: 'formmorpheus.vecDock.width', edge: 'start', min: 200, max: () => Math.max(220, Math.round(this.wrap.clientWidth * 0.5)), label: 'Drag to widen or narrow the drawing panels' });
    scrollerBars(this.body, ['y'], 'Drawing panels');
    this.apply();
  }

  /** A folding panel; its body is returned for the owner to fill. */
  panel(id: string, title: string, iconName: string): HTMLElement {
    const p = el(`<section class="fm-vec-pnl" data-pnl="${id}"><button class="fm-vec-pnl-head" type="button" aria-expanded="true"><span class="fm-vec-pnl-chev">${icon('chevronDown', 12)}</span><span class="fm-vec-pnl-ic">${this.iconOf(iconName, 14)}</span><span class="fm-vec-pnl-title"></span></button><div class="fm-vec-pnl-body"></div></section>`);
    q(p, '.fm-vec-pnl-title').textContent = t(title);
    this.body.insertBefore(p, this.end);
    this.setFold(p, !!this.folds[id]);
    const btn = el<HTMLButtonElement>(`<button class="fm-vec-strip-btn" type="button" aria-expanded="false">${this.iconOf(iconName, 16)}</button>`);
    btn.dataset.pnl = id;
    btn.title = t(title);
    btn.setAttribute('aria-label', t(title));
    this.strip.appendChild(btn);
    return q(p, '.fm-vec-pnl-body');
  }

  /** Brings panel `id` into view: with the dock open, unfolded and scrolled to the dock's top; with it hidden, in the
   *  small panel beside the icon column (a second click on the same icon closes it). */
  reveal(id: string): void {
    const p = this.flown?.pnl.dataset.pnl === id ? this.flown.pnl : this.body.querySelector<HTMLElement>(`[data-pnl="${id}"]`);
    if (!p) return;
    if (!this.open) { if (this.flown?.pnl === p) this.closeFly(); else this.openFly(p); return; }
    this.fold(id, false);
    const room = this.body.clientHeight - (this.body.scrollHeight - this.end.offsetHeight - p.offsetTop);
    this.end.style.height = room > 0 ? `${Math.ceil(room)}px` : '';
    this.body.scrollTo({ top: p.offsetTop, behavior: 'smooth' });
  }

  private openFly(p: HTMLElement): void {
    this.closeFly();
    const btn = this.strip.querySelector<HTMLElement>(`[data-pnl="${p.dataset.pnl}"]`);
    if (!btn) return;
    if (!this.fly) {
      this.fly = el('<div class="fm-vec-fly cv-kit" role="dialog" hidden></div>');
      (document.getElementById('overlay-root') ?? document.body).appendChild(this.fly);
      onKeyboard(this.fly, () => this.flyTop());
      document.addEventListener('pointerdown', (e) => { const n = e.target as Node; if (this.flown && !this.fly?.contains(n) && !this.strip.contains(n) && !(n as Element).closest?.(`${ABOVE}, .fm-vec-paint`)) this.closeFly(); }, true);
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.flown && !openAbove()) { e.stopPropagation(); this.closeFly(); } }, true);
    }
    const mark = document.createComment('');
    p.replaceWith(mark);
    this.fly.appendChild(p);
    setHidden(q(p, '.fm-vec-pnl-body'), false);
    this.fly.setAttribute('aria-label', q(p, '.fm-vec-pnl-title').textContent ?? '');
    this.flown = { pnl: p, mark, btn };
    btn.setAttribute('aria-expanded', 'true');
    setClass(btn, 'is-on', true);
    const b = btn.getBoundingClientRect(), s = this.strip.getBoundingClientRect(), rtl = getComputedStyle(this.root).direction === 'rtl';
    this.fly.style.setProperty('--fly-x', `${Math.round(rtl ? s.right + 4 : s.left - 4)}px`);
    this.flyAt = b.top;
    this.flyTop();
    setClass(this.fly, 'is-rtl', rtl);
    setHidden(this.fly, false);
  }

  private flyAt = 0;
  private flyTop(): void {
    this.fly?.style.setProperty('--fly-y', `${Math.round(Math.max(8, Math.min(this.flyAt, window.innerHeight - 160)))}px`);
  }

  /** Puts the panel shown beside the icon column back in the dock, folded as it was. */
  closeFly(): void {
    const f = this.flown;
    if (!f || !this.fly) return;
    this.flown = null;
    setHidden(this.fly, true);
    f.mark.replaceWith(f.pnl);
    setHidden(q(f.pnl, '.fm-vec-pnl-body'), f.pnl.classList.contains('is-folded'));
    f.btn.setAttribute('aria-expanded', 'false');
    setClass(f.btn, 'is-on', false);
  }

  /** Opens or folds panel `id` (kept). */
  fold(id: string, on: boolean): void {
    const p = this.body.querySelector<HTMLElement>(`[data-pnl="${id}"]`);
    if (!p) return;
    this.setFold(p, on);
    this.folds[id] = on;
    try { localStorage.setItem(FOLD_KEY, JSON.stringify(this.folds)); } catch { /* not kept */ }
  }

  private setFold(p: HTMLElement, on: boolean): void {
    setClass(p, 'is-folded', on);
    const head = q(p, '.fm-vec-pnl-head');
    if (head.getAttribute('aria-expanded') !== String(!on)) head.setAttribute('aria-expanded', String(!on));
    setHidden(q(p, '.fm-vec-pnl-body'), on);
  }

  get isOpen(): boolean { return this.open; }

  /** Shows or hides the whole dock (kept); the Stage takes the room back while it is hidden. */
  toggle(on = !this.open): void {
    this.open = on;
    try { localStorage.setItem(OPEN_KEY, on ? '1' : '0'); } catch { /* not kept */ }
    this.apply();
  }

  private apply(): void {
    if (this.open) this.closeFly();
    setClass(this.wrap, 'vec-dock-off', !this.open);
    setClass(this.root, 'is-off', !this.open);
    setHidden(this.body, !this.open);
  }
}
