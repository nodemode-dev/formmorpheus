import type { Content } from '../engine/types';
import type { VecStyle, VectorDoc } from '../engine/vector-types';
import { addStyle, defaultPalette, ensurePalette, moveStyle, paletteOf, paletteAt, styleUse } from '../engine/vector-palette';
import { el, q, setClass, setHidden, setText, setTitle } from './dom';
import { icon } from './icons';
import { t, tn } from './i18n';
import { tf } from './i18n-fill';
import { Popover, popRow, popSep, type PopRow } from './popover';
import { paintThumb } from './vector-style-thumb';

/** What the Palette and Style panels ask of the Vector editor. */
export interface PaletteHost {
  /** The open Vector block. */
  content(): Content | null;
  /** The block's own frame at the Playhead. */
  local(): number;
  /** The styles new lines and new fills paint with; null: the plain Fill and Stroke colors. */
  current(): { line: number | null; fill: number | null };
  /** Makes style `n` the one new lines, fills or both paint with; the picked items take it too, in one step. */
  use(n: number, role: 'both' | 'line' | 'fill'): void;
  /** One undo step on the open block's drawings (`merge` joins a gesture's steps into one). */
  run(label: string, fn: (doc: VectorDoc) => VectorDoc, merge?: string | null): boolean;
  /** One undo step on the open block itself (its Palette lane keys). */
  runContent(label: string, fn: (c: Content) => Content, merge?: string | null): boolean;
  endGesture(): void;
  /** Picks every item of the drawing at the Playhead that uses style `n`. */
  selectUsing(n: number): void;
  /** Sets or takes out the key of style `n`'s color at the Playhead. */
  keyColor(n: number): void;
  rename(n: number): void;
  duplicate(n: number): void;
  remove(n: number, to: number | 'unlink'): void;
  /** The Fill and Stroke colors, for the palette a drawing starts with. */
  colors(): { ink: string; paint: string };
}

const SW = { w: 30, h: 22 };

/** A style's label: its number, then its name when it has one. */
export function styleLabel(s: VecStyle): string {
  return s.n === 0 ? t('None') : s.name ? `${s.n} · ${s.name}` : tf('Style {n}', { n: String(s.n) });
}

/**
 * The Palette panel: the open drawing's numbered styles as swatches, the + that adds one, and the marks of the style
 * new lines (ring) and new fills (corner) paint with. A click picks a style for both, and gives it to the picked items;
 * the right-click menu picks it for lines or fills only, renames, duplicates, deletes, selects what uses it or keys its
 * color. Swatches drag to reorder. Swatches are made once per style number and patched in place after.
 */
export class PalettePanel {
  readonly root: HTMLElement;
  private readonly grid: HTMLElement;
  private readonly add: HTMLButtonElement;
  private readonly note: HTMLElement;
  private readonly cells = new Map<number, { b: HTMLButtonElement; cv: HTMLCanvasElement; s: VecStyle | null; label: string }>();
  private readonly menu = new Popover('fm-pal-menu', 230);
  private readonly delMenu = new Popover('fm-pal-menu', 260);
  private readonly rows: Record<string, PopRow> = {};
  private menuFor = 0;
  private drag: { id: number; n: number; x: number; y: number; on: boolean } | null = null;
  /** The style the Style panel edits: the last one clicked. */
  focus: number | null = null;
  onFocus: (() => void) | null = null;

  constructor(private readonly host: PaletteHost) {
    this.root = el(`<div class="fm-pal"><div class="fm-pal-grid" role="listbox" aria-label="${t('Palette styles')}"></div><p class="fm-pal-note"></p><div class="fm-pal-foot"><button class="fm-vec-txt" type="button" data-act="plainline" title="${t('New lines take the Stroke color again')}">${t('Plain Lines')}</button><button class="fm-vec-txt" type="button" data-act="plainfill" title="${t('New fills take the Fill color again')}">${t('Plain Fills')}</button></div></div>`);
    this.grid = q(this.root, '.fm-pal-grid');
    this.note = q(this.root, '.fm-pal-note');
    this.add = el<HTMLButtonElement>(`<button class="fm-pal-add" type="button" title="${t('New Style: a copy of the current one')}" aria-label="${t('New Style')}">${icon('add', 14)}</button>`);
    this.grid.appendChild(this.add);
    this.add.addEventListener('click', () => this.addStyle());
    this.grid.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-n]');
      if (!b || this.drag?.on) return;
      const n = Number(b.dataset.n);
      this.focus = n;
      this.host.use(n, 'both');
      this.onFocus?.();
    });
    this.grid.addEventListener('contextmenu', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-n]');
      if (!b) return;
      e.preventDefault();
      this.openMenu(Number(b.dataset.n), e.clientX, e.clientY);
    });
    this.grid.addEventListener('keydown', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-n]');
      if (!b) return;
      if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { e.preventDefault(); const r = b.getBoundingClientRect(); this.openMenu(Number(b.dataset.n), r.left, r.bottom); }
      if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); this.shift(Number(b.dataset.n), e.key === 'ArrowLeft' ? -1 : 1); }
    });
    this.grid.addEventListener('pointerdown', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-n]');
      if (!b || e.button !== 0 || Number(b.dataset.n) === 0) return;
      this.drag = { id: e.pointerId, n: Number(b.dataset.n), x: e.clientX, y: e.clientY, on: false };
    });
    window.addEventListener('pointermove', (e) => {
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) { d.on = true; setClass(this.grid, 'is-dragging', true); }
      if (!d.on) return;
      const over = this.cellAt(e.clientX, e.clientY);
      for (const c of this.cells.values()) setClass(c.b, 'is-drop', c.b === over);
    });
    const end = (e: PointerEvent): void => {
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      if (d.on) {
        const over = this.cellAt(e.clientX, e.clientY);
        for (const c of this.cells.values()) setClass(c.b, 'is-drop', false);
        setClass(this.grid, 'is-dragging', false);
        const to = over ? paletteOf(this.host.content()?.vec).findIndex((s) => s.n === Number(over.dataset.n)) : -1;
        if (to > 0) this.host.run('Reorder Style', (doc) => movePal(doc, d.n, to));
        // the click that ends a drag is not a pick
        window.setTimeout(() => { this.drag = null; }, 0);
        return;
      }
      this.drag = null;
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    this.buildMenu();
  }

  private cellAt(x: number, y: number): HTMLButtonElement | null {
    const hit = document.elementFromPoint(x, y)?.closest<HTMLButtonElement>('.fm-pal-sw');
    return hit && this.grid.contains(hit) && hit.dataset.n !== '0' ? hit : null;
  }

  private shift(n: number, dir: -1 | 1): void {
    const list = paletteOf(this.host.content()?.vec);
    const at = list.findIndex((s) => s.n === n);
    if (at > 0) this.host.run('Reorder Style', (doc) => movePal(doc, n, at + dir));
  }

  private addStyle(): void {
    const c = this.host.content();
    if (!c?.vec) return;
    const cur = this.host.current();
    const from = this.focus ?? cur.line ?? cur.fill;
    let made = 0;
    this.host.run('New Style', (doc) => {
      const r = addPal(doc, this.host.colors(), from);
      made = r.n;
      return r.doc;
    });
    if (made) { this.focus = made; this.host.use(made, 'both'); this.onFocus?.(); }
  }

  private buildMenu(): void {
    const add = (id: string, ic: string | null, label: string, fn: () => void, danger = false): void => {
      const r = popRow(ic, t(label), { danger });
      r.el.addEventListener('click', () => { this.menu.hide(); fn(); });
      this.menu.body.appendChild(r.el);
      this.rows[id] = r;
    };
    add('line', 'brush', 'Paint Lines With This', () => this.host.use(this.menuFor, 'line'));
    add('fill', 'tBucket', 'Paint Fills With This', () => this.host.use(this.menuFor, 'fill'));
    this.menu.body.appendChild(popSep());
    add('rename', 'tType', 'Rename Style...', () => this.host.rename(this.menuFor));
    add('dup', 'duplicate', 'Duplicate Style', () => this.host.duplicate(this.menuFor));
    add('select', 'selectStrokes', 'Select All Using This Style', () => this.host.selectUsing(this.menuFor));
    add('key', 'genKey', 'Key Color at Playhead', () => this.host.keyColor(this.menuFor));
    this.menu.body.appendChild(popSep());
    add('del', 'delete', 'Delete Style...', () => this.openDelete(), true);
  }

  private openMenu(n: number, x: number, y: number): void {
    const c = this.host.content();
    if (!c?.vec?.palette?.some((s) => s.n === n) && n !== 0) return;
    this.menuFor = n;
    const none = n === 0;
    for (const id of ['rename', 'dup', 'key', 'del']) this.rows[id].setDisabled(none);
    this.menu.showAt(x, y);
    this.delAt = { x, y };
  }

  private delAt = { x: 0, y: 0 };

  /** Delete: what the items linked to the style become. The list is made while the menu is closed. */
  private openDelete(): void {
    const c = this.host.content();
    const n = this.menuFor;
    if (!c?.vec || !n) return;
    const used = styleUse(c.vec).get(n) ?? 0;
    const body = this.delMenu.body;
    const head = el(`<p class="fm-pal-menuhead"></p>`);
    head.textContent = used ? tn(used, 'Delete style {s}: 1 item uses it.', 'Delete style {s}: {n} items use it.').replace('{s}', String(n)) : tf('Delete style {s}: nothing uses it.', { s: String(n) });
    const rows: HTMLElement[] = [head];
    const choice = (label: string, to: number | 'unlink', danger = false): void => {
      const r = popRow(null, label, { danger });
      r.el.addEventListener('click', () => { this.delMenu.hide(); this.host.remove(n, to); });
      rows.push(r.el);
    };
    choice(t('They keep its color as their own'), 'unlink');
    choice(t('They become None (hidden)'), 0, true);
    for (const s of paletteOf(c.vec)) if (s.n !== n && s.n !== 0) choice(tf('They move to {style}', { style: styleLabel(s) }), s.n);
    body.replaceChildren(...rows.slice(0, 40));
    this.delMenu.showAt(this.delAt.x, this.delAt.y);
  }

  /** Patches the swatches to the open drawing's palette (or the one it would start with). */
  patch(): void {
    const c = this.host.content();
    const doc = c?.vec;
    const real = !!doc?.palette?.length;
    const list = real ? (paletteAt(c as Content, this.host.local()) ?? new Map<number, VecStyle>()) : null;
    const order = real ? paletteOf(doc) : defaultPalette(this.host.colors().ink, this.host.colors().paint);
    const cur = this.host.current();
    const seen = new Set<number>();
    let prev: Element | null = null;
    for (const base of order) {
      const s = list?.get(base.n) ?? base;
      seen.add(s.n);
      let cell = this.cells.get(s.n);
      if (!cell) {
        const b = el<HTMLButtonElement>(`<button class="fm-pal-sw" type="button" role="option" data-n="${s.n}"><canvas class="fm-pal-chip" aria-hidden="true"></canvas><span class="fm-pal-no"></span></button>`);
        cell = { b, cv: q<HTMLCanvasElement>(b, 'canvas'), s: null, label: '' };
        this.cells.set(s.n, cell);
      }
      if ((prev ? prev.nextElementSibling : this.grid.firstElementChild) !== cell.b) this.grid.insertBefore(cell.b, prev ? prev.nextElementSibling : this.grid.firstElementChild);
      prev = cell.b;
      if (cell.s !== s) { cell.s = s; paintThumb(cell.cv, s, SW); }
      const label = styleLabel(s);
      if (cell.label !== label) { cell.label = label; setTitle(cell.b, label); cell.b.setAttribute('aria-label', label); setText(q(cell.b, '.fm-pal-no'), s.n ? String(s.n) : ''); }
      setClass(cell.b, 'is-line', cur.line === s.n);
      setClass(cell.b, 'is-fill', cur.fill === s.n);
      setClass(cell.b, 'is-focus', this.focus === s.n);
      const sel = String(cur.line === s.n || cur.fill === s.n);
      if (cell.b.getAttribute('aria-selected') !== sel) cell.b.setAttribute('aria-selected', sel);
    }
    for (const [n, cell] of this.cells) if (!seen.has(n)) { cell.b.remove(); this.cells.delete(n); }
    if (this.grid.lastElementChild !== this.add) this.grid.appendChild(this.add);
    setHidden(this.add, !c);
    const line = cur.line, fill = cur.fill;
    setHidden(q(this.root, '[data-act="plainline"]'), line === null);
    setHidden(q(this.root, '[data-act="plainfill"]'), fill === null);
    setText(this.note, !c ? t('Open a Vector drawing to use its palette.') : line === null && fill === null ? t('Click a style to paint with it. Editing a style repaints everything that uses it.') : tf('Lines: {line} · Fills: {fill}', { line: line === null ? t('plain color') : String(line), fill: fill === null ? t('plain color') : String(fill) }));
  }
}

const movePal = moveStyle;

/** A new style after `from` and a copy of it (its name left for the new one), or the Fill color at the end. */
function addPal(doc: VectorDoc, colors: { ink: string; paint: string }, from: number | null): { doc: VectorDoc; n: number } {
  const base = ensurePalette(doc, colors.ink, colors.paint);
  const src = from !== null && from !== 0 ? base.palette!.find((s) => s.n === from) : undefined;
  if (!src) return addStyle(base, { color: colors.paint });
  const { n: _n, ...rest } = structuredClone(src);
  return addStyle(base, { ...rest, name: '' }, src.n);
}
