// The small pop-ups the Properties panel's Fill, Stroke color and Stroke label open, as in FormPath: Swatches and Color
// in one card, and the stroke options in another. They sit over the panel they were opened from, docked or in the
// fly-out beside the icon column, and leave it open.
import type { Engine } from '@formai/vector';
import { ColorPanel, StrokePanel, SwatchesPanel, type ColorPicker } from '@formai/vector/ui/kit';
import { el, setClass, setHidden } from '../dom';
import { t } from '../i18n';
import { ABOVE, openAbove } from '../vector-dock';
import { vicon } from './lib';

const TAB_KEY = 'formmorpheus.vecStudio.paintTab';
const MARGIN = 8, GAP = 6;

class Card {
  readonly root: HTMLElement;
  private anchor: HTMLElement | null = null;

  constructor(cls: string, label: string) {
    this.root = el(`<div class="fm-vec-paint cv-kit ${cls}" role="dialog" hidden></div>`);
    this.root.setAttribute('aria-label', t(label));
    document.addEventListener('pointerdown', (e) => {
      const at = e.target as Element;
      if (this.anchor && !this.root.contains(at) && !this.anchor.contains(at) && !at.closest?.(ABOVE)) this.close();
    }, true);
    // on the window, so it is asked before the fly-out this card may lie over
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !this.anchor || openAbove()) return;
      e.preventDefault();
      e.stopPropagation();
      this.close();
    }, true);
  }

  get isOpen(): boolean { return !!this.anchor; }

  toggle(anchor: HTMLElement): void {
    if (this.anchor === anchor) { this.close(); return; }
    this.close();
    this.anchor = anchor;
    setClass(anchor, 'is-menu-open', true);
    // last in the layer, so it lies over a fly-out built after it
    (document.getElementById('overlay-root') ?? document.body).appendChild(this.root);
    setHidden(this.root, false);
    this.place();
  }

  place(): void {
    if (!this.anchor) return;
    const r = this.anchor.getBoundingClientRect(), w = this.root.offsetWidth, h = this.root.offsetHeight;
    const top = r.bottom + GAP + h <= window.innerHeight - MARGIN ? r.bottom + GAP : r.top - GAP - h;
    const left = r.left + w <= window.innerWidth - MARGIN ? r.left : r.right - w;
    this.root.style.left = `${Math.round(Math.max(MARGIN, Math.min(left, window.innerWidth - w - MARGIN)))}px`;
    this.root.style.top = `${Math.round(Math.max(MARGIN, Math.min(top, window.innerHeight - h - MARGIN)))}px`;
  }

  close(): void {
    if (!this.anchor) return;
    setClass(this.anchor, 'is-menu-open', false);
    this.anchor = null;
    setHidden(this.root, true);
  }
}

export interface PaintPopHost {
  pick: ColorPicker['pick'];
  /** The swatch libraries' menu, under `anchor`. */
  libraries(anchor: HTMLElement): void;
  /** Shows the details of these swatches. */
  info(ids: string[]): void;
}

/** Both cards, each built when it is first opened. */
export class PaintPops {
  private paint: Card | null = null;
  private stroke: Card | null = null;

  constructor(private readonly engine: Engine, private readonly host: PaintPopHost) {}

  openPaint(anchor: HTMLElement): void { (this.paint ??= this.buildPaint()).toggle(anchor); }

  openStroke(anchor: HTMLElement): void {
    if (!this.stroke) {
      this.stroke = new Card('fm-vec-paint-stroke', 'Stroke');
      this.stroke.root.appendChild(new StrokePanel(this.engine).body);
    }
    this.stroke.toggle(anchor);
  }

  get isOpen(): boolean { return !!this.paint?.isOpen || !!this.stroke?.isOpen; }

  close(): void { this.paint?.close(); this.stroke?.close(); }

  private buildPaint(): Card {
    const card = new Card('fm-vec-paint-color', 'Color'), head = el('<div class="fm-vec-paint-head" role="tablist"></div>');
    const swatches: SwatchesPanel = new SwatchesPanel(this.engine, this.host.pick, (a) => this.host.libraries(a), () => this.host.info(swatches.pickedIds()));
    const tabs = ([['swatches', 'swatchGrid', 'Swatches', swatches.body], ['color', 'paintColor', 'Color', new ColorPanel(this.engine).body]] as const).map(([id, ic, label, page]) => {
      const btn = el<HTMLButtonElement>(`<button class="fm-vec-paint-tab" type="button" role="tab">${vicon(ic, 16)}</button>`);
      btn.title = t(label);
      btn.setAttribute('aria-label', t(label));
      btn.addEventListener('click', () => show(id, true));
      head.appendChild(btn);
      return { id, btn, page };
    });
    const show = (id: string, keep: boolean): void => {
      for (const x of tabs) { setClass(x.btn, 'is-active', x.id === id); x.btn.setAttribute('aria-selected', String(x.id === id)); setHidden(x.page, x.id !== id); }
      if (!keep) return;
      card.place();
      try { localStorage.setItem(TAB_KEY, id); } catch { /* not kept */ }
    };
    card.root.append(head, ...tabs.map((x) => x.page));
    let start: string | null = null;
    try { start = localStorage.getItem(TAB_KEY); } catch { /* the first tab */ }
    show(start === 'color' ? 'color' : 'swatches', false);
    return card;
  }
}
