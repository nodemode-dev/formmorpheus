import { el, q, setClass, setHidden } from './dom';
import { icon } from './icons';
import { t } from './i18n';
import { attachSizer } from './panel-sizer';
import { scrollerBars } from './drag-bar';

const FOLD_KEY = 'formmorpheus.vecDock.folds';
const OPEN_KEY = 'formmorpheus.vecDock.open';

function readFolds(): Record<string, boolean> {
  try { const v = JSON.parse(localStorage.getItem(FOLD_KEY) ?? '{}') as unknown; return v && typeof v === 'object' ? v as Record<string, boolean> : {}; } catch { return {}; }
}

/**
 * The drawing panels docked down the right of the Stage while a Vector drawing is open: Palette, Style, Stroke,
 * Shapes, Arrange, Drawings, Onion and Objects, each folding on its head. Its width (the edge on its left), each fold
 * and whether it shows at all are kept for the next visit. Built once; panels are filled by their owners and only
 * patched after.
 */
export class VecDock {
  readonly root: HTMLElement;
  private readonly body: HTMLElement;
  private readonly folds = readFolds();
  private open = true;

  constructor(private readonly wrap: HTMLElement) {
    this.root = el(`<aside class="fm-vec-dock" aria-label="${t('Drawing panels')}"><div class="fm-vec-dock-body"></div></aside>`);
    this.body = q(this.root, '.fm-vec-dock-body');
    try { this.open = localStorage.getItem(OPEN_KEY) !== '0'; } catch { this.open = true; }
    this.body.addEventListener('click', (e) => {
      const head = (e.target as HTMLElement).closest<HTMLElement>('.fm-vec-pnl-head');
      if (!head || !this.body.contains(head)) return;
      const pnl = head.parentElement as HTMLElement;
      this.fold(pnl.dataset.pnl ?? '', !pnl.classList.contains('is-folded'));
    });
  }

  /** Called once the dock is in the page: the width edge and the drag bar need its layout. */
  mount(): void {
    attachSizer({ panel: this.root, host: this.wrap, name: '--fm-vec-dock-w', store: 'formmorpheus.vecDock.width', edge: 'start', min: 200, max: () => Math.max(220, Math.round(this.wrap.clientWidth * 0.5)), label: 'Drag to widen or narrow the drawing panels' });
    scrollerBars(this.body, ['y'], 'Drawing panels');
    this.apply();
  }

  /** A folding panel; its body is returned for the owner to fill. */
  panel(id: string, title: string, iconName: string): HTMLElement {
    const p = el(`<section class="fm-vec-pnl" data-pnl="${id}"><button class="fm-vec-pnl-head" type="button" aria-expanded="true"><span class="fm-vec-pnl-chev">${icon('chevronDown', 12)}</span><span class="fm-vec-pnl-ic">${icon(iconName, 14)}</span><span class="fm-vec-pnl-title"></span></button><div class="fm-vec-pnl-body"></div></section>`);
    q(p, '.fm-vec-pnl-title').textContent = t(title);
    this.body.appendChild(p);
    this.setFold(p, !!this.folds[id]);
    return q(p, '.fm-vec-pnl-body');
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
    setClass(this.wrap, 'vec-dock-off', !this.open);
    setHidden(this.root, !this.open);
  }
}
