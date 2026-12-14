import { el, q, setClass, setHidden } from './dom';
import { icon } from './icons';
import { t } from './i18n';
import { directMerged, onWorkflowPrefs, vecLayout, type VecLayout } from './workflow-prefs';

/**
 * Related tools that share a slot in the one-column layout, as in illustration apps; the slot shows the last one used,
 * and a right-click or a press held on it lists the others. Tools in no slot get one of their own.
 */
const SLOTS: string[][] = [
  ['select', 'lasso'],
  ['direct', 'points'],
  ['brush', 'pencil', 'smooth'],
  ['pen', 'curve', 'addpt', 'delpt', 'convert'],
  ['rect', 'ellipse', 'polygon', 'star', 'line'],
  ['eraser', 'patherase'],
  ['scissors', 'knife', 'join'],
  ['width'],
  ['fill', 'gap'],
  ['eyedropper'],
];
/** Whether the tools panel floats, and where (px from the Stage area's top-left); kept between visits. */
interface Place { float: boolean; x: number; y: number }
const PLACE_KEY = 'formmorpheus.vecToolsPlace';
function readPlace(): Place {
  try {
    const r = JSON.parse(localStorage.getItem(PLACE_KEY) ?? 'null') as Partial<Place> | null;
    if (r && typeof r.float === 'boolean') return { float: r.float, x: Number(r.x) || 0, y: Number(r.y) || 0 };
  } catch { return { float: false, x: 0, y: 0 }; }
  return { float: false, x: 0, y: 0 };
}
function writePlace(p: Place): void { try { localStorage.setItem(PLACE_KEY, JSON.stringify(p)); } catch { return; } }

/** The control bar's sections, in the order they give way to the More menu when the bar runs out of room. */
const GIVE_WAY = ['tween', 'arrange', 'shapes', 'stroke', 'drawings', 'tool'];

/**
 * The vector workspace laid out as in vector apps: the tools in a panel docked down the left of the Stage (two
 * columns with every tool, or one column of grouped slots), or in a row of their own at the top (Settings); the
 * options of the tool in use in one control bar along the top. The Stage gives them room rather than lying under them.
 */
export class VecWorkspace {
  readonly tools: HTMLElement;
  private readonly wrap: HTMLElement;
  private readonly main: HTMLElement | null;
  private readonly row1: HTMLElement;
  private readonly row2: HTMLElement;
  private readonly swatches: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly foot: HTMLElement;
  private readonly fly: HTMLElement;
  private readonly more: HTMLButtonElement;
  private readonly morePop: HTMLElement;
  private readonly secs: HTMLElement[];
  private layout: VecLayout = vecLayout();
  private shown = false;
  private tool = '';
  private readonly current = new Map<number, string>();
  private hold = 0;
  private readonly grip: HTMLElement;
  private readonly place: Place;
  private drag: { id: number; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null = null;

  constructor(private readonly bar: HTMLElement, stage: HTMLElement, onClick: (e: MouseEvent) => void) {
    this.wrap = stage.parentElement ?? stage;
    this.main = this.wrap.closest<HTMLElement>('.fm-main');
    this.row1 = q(bar, '.fm-vec-row1');
    this.row2 = q(bar, '.fm-vec-row2');
    this.tools = q(bar, '[data-g="tools"]');
    this.swatches = q(bar, '.fm-vec-swatches');
    this.secs = Array.from(this.row2.querySelectorAll<HTMLElement>('.fm-vec-sec'));
    this.panel = el(`<nav class="fm-vec-tools" aria-label="${t('Vector tools')}" hidden><div class="fm-vec-tools-grip" title="${t('Drag to move the tools anywhere; double-click or drop at the left edge to dock them')}"><span class="fm-vec-gripmark" aria-hidden="true"></span><button class="fm-vec-tools-dock" type="button" title="${t('Dock the tools')}" aria-label="${t('Dock the tools')}">${icon('chevronLeft', 12)}</button></div><div class="fm-vec-tools-foot"></div><div class="fm-vec-fly" role="menu" hidden></div></nav>`);
    this.grip = q(this.panel, '.fm-vec-tools-grip');
    this.place = readPlace();
    this.foot = q(this.panel, '.fm-vec-tools-foot');
    this.fly = q(this.panel, '.fm-vec-fly');
    this.more = el<HTMLButtonElement>(`<button class="fm-vec-txt fm-vec-more" type="button" aria-haspopup="true" aria-expanded="false" hidden>${t('More')}</button>`);
    this.morePop = el(`<div class="fm-vec-morepop" role="group" aria-label="${t('More')}" hidden></div>`);
    this.row2.insertBefore(this.more, q(this.row2, '.fm-vec-done'));
    bar.appendChild(this.morePop);
    this.wrap.append(bar, this.panel);

    this.panel.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('[data-tool], [data-act]')) { onClick(e); this.closeFly(); }
    });
    this.panel.addEventListener('contextmenu', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('.fm-vec-tools [data-tool]');
      if (!b || this.layout !== 'grouped') return;
      e.preventDefault();
      this.openFly(b);
    });
    this.panel.addEventListener('pointerdown', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-g="tools"] [data-tool]');
      if (!b || this.layout !== 'grouped') return;
      window.clearTimeout(this.hold);
      this.hold = window.setTimeout(() => this.openFly(b), 420);
    });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave'] as const) this.panel.addEventListener(ev, () => window.clearTimeout(this.hold));
    // the grip: a drag floats the panel and moves it; a drop against the left edge, Dock or a double-click docks it
    q(this.grip, '.fm-vec-tools-dock').addEventListener('click', (e) => { e.stopPropagation(); this.setFloat(false); });
    this.grip.addEventListener('dblclick', () => this.setFloat(!this.place.float));
    this.grip.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || (e.target as HTMLElement).closest('.fm-vec-tools-dock')) return;
      e.preventDefault();
      const wr = this.wrap.getBoundingClientRect(), pr = this.panel.getBoundingClientRect();
      this.drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: pr.left - wr.left, oy: pr.top - wr.top, moved: false };
    });
    window.addEventListener('pointermove', (e) => this.dragMove(e));
    window.addEventListener('pointerup', (e) => this.dragEnd(e));
    window.addEventListener('pointercancel', () => this.dragEnd(null));
    window.addEventListener('resize', () => { if (this.place.float && this.shown) this.position(); });
    this.more.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = this.morePop.hidden;
      setHidden(this.morePop, !open);
      this.more.setAttribute('aria-expanded', String(open));
    });
    window.addEventListener('pointerdown', (e) => {
      const tgt = e.target as Node;
      if (!this.morePop.hidden && !this.morePop.contains(tgt) && !this.more.contains(tgt)) { setHidden(this.morePop, true); this.more.setAttribute('aria-expanded', 'false'); }
      if (!this.fly.hidden && !this.fly.contains(tgt)) this.closeFly();
    }, true);
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => this.fit()).observe(this.bar);
    onWorkflowPrefs(() => this.apply());
    setClass(this.panel, 'is-float', this.place.float);
    setClass(this.wrap, 'vec-tools-float', this.place.float);
    this.apply();
  }

  /** Shown while a drawing is open: the Stage area makes room for the panel and the bar. */
  show(on: boolean): void {
    this.shown = on;
    setClass(this.wrap, 'is-vec-docked', on);
    if (this.main) setClass(this.main, 'is-vec-docked', on);
    setHidden(this.panel, !on || this.layout === 'bar');
    if (!on) { this.closeFly(); setHidden(this.morePop, true); }
    else {
      if (this.place.float) this.setFloat(true);
      requestAnimationFrame(() => this.fit());
    }
  }

  /** The tool in use: the slots, the one Direct Selection tool and its mark follow it. */
  patch(tool: string): void {
    // another tool shows other options, so the control row is fitted again (its own size has not changed)
    if (tool !== this.tool && this.shown) requestAnimationFrame(() => this.fit());
    this.tool = tool;
    const merged = directMerged();
    const shown = merged && tool === 'points' ? 'direct' : tool;
    const buttons = Array.from(this.tools.querySelectorAll<HTMLElement>('[data-tool]'));
    const slotOf = (id: string): number => { const k = SLOTS.findIndex((s) => s.includes(id)); return k >= 0 ? k : 100 + buttons.findIndex((b) => b.dataset.tool === id); };
    const live = (id: string): boolean => !(merged && id === 'points') && buttons.some((b) => b.dataset.tool === id);
    if (live(shown)) this.current.set(slotOf(shown), shown);
    for (const b of buttons) {
      const id = b.dataset.tool ?? '';
      const slot = slotOf(id);
      const mates = (SLOTS[slot] ?? [id]).filter(live);
      const cur = this.current.get(slot) ?? mates[0];
      const hide = !live(id) || (this.layout === 'grouped' && cur !== id);
      if (b.hidden !== hide) setHidden(b, hide);
      setClass(b, 'has-more', this.layout === 'grouped' && mates.length > 1);
      if (merged && id === 'direct') setClass(b, 'is-on', tool === 'direct' || tool === 'points');
    }
  }

  private apply(): void {
    this.layout = vecLayout();
    for (const l of ['columns', 'grouped', 'bar'] as const) setClass(this.wrap, `vec-${l}`, this.layout === l);
    setClass(this.tools, 'is-grouped', this.layout === 'grouped');
    if (this.layout === 'bar') {
      if (this.tools.parentElement !== this.row1) this.row1.append(this.tools, this.swatches);
    } else if (this.tools.parentElement !== this.panel) {
      this.panel.insertBefore(this.tools, this.foot);
      this.foot.appendChild(this.swatches);
    }
    setHidden(this.row1, this.layout !== 'bar');
    setHidden(this.panel, !this.shown || this.layout === 'bar');
    this.closeFly();
    if (this.tool) this.patch(this.tool);
    this.fit();
  }

  /** The slot's other tools in a short list beside it. */
  private openFly(b: HTMLElement): void {
    const id = b.dataset.tool ?? '';
    const slot = SLOTS.find((s) => s.includes(id));
    if (!slot) return;
    const merged = directMerged();
    const items = slot.filter((x) => !(merged && x === 'points')).map((x) => this.tools.querySelector<HTMLElement>(`[data-tool="${x}"]`)).filter((x): x is HTMLElement => !!x);
    if (items.length < 2) return;
    this.fly.replaceChildren(...items.map((src) => {
      const c = el<HTMLButtonElement>(`<button class="fm-vec-flyitem" type="button" role="menuitem"><span class="fm-vec-flyic"></span><span class="fm-vec-flytx"></span></button>`);
      c.dataset.tool = src.dataset.tool ?? '';
      q(c, '.fm-vec-flyic').innerHTML = src.innerHTML;
      q(c, '.fm-vec-flytx').textContent = src.getAttribute('aria-label') ?? '';
      setClass(c, 'is-on', src.dataset.tool === this.tool);
      return c;
    }));
    const pr = this.panel.getBoundingClientRect(), br = b.getBoundingClientRect();
    this.fly.style.top = `${Math.round(br.top - pr.top + this.panel.scrollTop)}px`;
    setHidden(this.fly, false);
    (this.fly.firstElementChild as HTMLElement | null)?.focus();
  }

  private closeFly(): void { if (!this.fly.hidden) setHidden(this.fly, true); }

  /** Floating: the panel lies over the Stage at its kept place and the Stage takes back the left room; docked: flush left. */
  private setFloat(on: boolean): void {
    this.place.float = on;
    setClass(this.panel, 'is-float', on);
    setClass(this.wrap, 'vec-tools-float', on);
    if (on) this.position();
    else { this.panel.style.removeProperty('left'); this.panel.style.removeProperty('top'); }
    writePlace(this.place);
  }

  /** The floating panel kept inside the Stage area, under the control bar. */
  private position(): void {
    const ww = this.wrap.clientWidth, wh = this.wrap.clientHeight;
    if (ww <= 0 || wh <= 0) return;
    const top = this.bar.offsetHeight;
    const pw = this.panel.offsetWidth || 64, ph = this.panel.offsetHeight || 200;
    this.place.x = Math.max(0, Math.min(this.place.x, ww - pw));
    this.place.y = Math.max(top, Math.min(this.place.y, wh - ph));
    this.panel.style.left = `${Math.round(this.place.x)}px`;
    this.panel.style.top = `${Math.round(this.place.y)}px`;
  }

  private dragMove(e: PointerEvent): void {
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    if (!d.moved) {
      d.moved = true;
      setClass(this.panel, 'is-dragging', true);
      if (!this.place.float) { this.place.x = d.ox; this.place.y = d.oy; this.setFloat(true); }
    }
    this.place.x = d.ox + dx;
    this.place.y = d.oy + dy;
    this.position();
    // near the left edge the dock lights up: a drop there puts the panel back
    setClass(this.wrap, 'vec-dock-hint', this.place.x < 24);
  }

  private dragEnd(e: PointerEvent | null): void {
    const d = this.drag;
    if (!d || (e && d.id !== e.pointerId)) return;
    this.drag = null;
    setClass(this.panel, 'is-dragging', false);
    setClass(this.wrap, 'vec-dock-hint', false);
    if (d.moved) { if (this.place.x < 24) this.setFloat(false); else writePlace(this.place); }
  }

  /** One row, never wrapped or scrolled: the sections that do not fit wait in the More menu, last ones first. */
  private fit(): void {
    if (!this.shown) return;
    // back in the bar, in their own order, only when one of them is out
    if (this.secs.some((s) => s.parentElement !== this.row2)) for (const s of this.secs) this.row2.insertBefore(s, this.more);
    setHidden(this.more, true);
    const over = (): boolean => this.row2.scrollWidth > this.row2.clientWidth + 1;
    const out: HTMLElement[] = [];
    for (const id of GIVE_WAY) {
      if (!over()) break;
      const s = this.secs.find((x) => x.dataset.sec === id);
      if (!s) continue;
      if (this.more.hidden) setHidden(this.more, false);
      this.morePop.appendChild(s);
      out.push(s);
    }
    for (const s of this.secs) if (out.includes(s)) this.morePop.appendChild(s);
    if (!out.length) { setHidden(this.morePop, true); this.more.setAttribute('aria-expanded', 'false'); }
  }
}
