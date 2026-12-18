import type { VecGradient, VecStyle } from '../engine/vector-types';
import { colorChannels, colorKeyed, hexRgb, paletteAt, patchStyle, styleMap } from '../engine/vector-palette';
import { styleKind, styleKinds, type StyleGroup, type StyleKind, type StyleParam } from '../engine/vector-style-kinds';
import { defaultGrad } from '../engine/vector-style-fills';
import { setKeys } from '../engine/key-ops';
import { el, q, setClass, setHidden, setText, setValue } from './dom';
import { icon } from './icons';
import { t } from './i18n';
import { colorField } from './vector-color-field';
import { GradStops, type Stop } from './vector-grad-editor';
import { styleLabel, type PaletteHost } from './vector-palette-panel';
import { paintThumb } from './vector-style-thumb';

const GROUPS: Array<[StyleGroup, string]> = [['color', 'Color'], ['generated', 'Generated fills'], ['brush', 'Vector brushes'], ['custom', 'Custom styles']];
const TILE = { w: 34, h: 24 };
const CHIP = { w: 56, h: 28 };

/** What the Style panel needs beyond the palette host: the style it edits, and a stamp taken from a drawing. */
export interface StyleHost extends PaletteHost {
  focus(): number | null;
  /** Lists the drawings a stamp can be taken from, next to `anchor`; the pick becomes style `n`'s stamp. */
  pickArt(n: number, anchor: HTMLElement): void;
  /** Copies style `n`'s stamp again from the drawing it was taken from. */
  refreshArt(n: number): void;
}

/**
 * The Style panel: the picked palette style's name, color, opacity and key, its kind (a plain color, a generated
 * fill, a vector brush or a custom stamp, from the registry of style kinds, each shown as it paints), the kind's own
 * settings, and for a gradient its stops. Every change is one undo step (a drag or a moving color is one gesture) and
 * repaints everything linked to the style. Built once; a kind's settings are made the first time it shows.
 */
export class StylePanel {
  readonly root: HTMLElement;
  private readonly body: HTMLElement;
  private readonly note: HTMLElement;
  private readonly chip: HTMLCanvasElement;
  private readonly title: HTMLElement;
  private readonly name: HTMLInputElement;
  private readonly color: HTMLInputElement;
  private readonly alpha: HTMLInputElement;
  private readonly keyBtn: HTMLButtonElement;
  private readonly tiles = new Map<string, { b: HTMLButtonElement; cv: HTMLCanvasElement }>();
  private readonly params: HTMLElement;
  private readonly sets = new Map<string, { root: HTMLElement; inputs: Map<string, HTMLInputElement[]> }>();
  private readonly gradBox: HTMLElement;
  private readonly grad: GradStops;
  private readonly artBox: HTMLElement;
  private readonly artRefresh: HTMLButtonElement;
  private shown: VecStyle | null = null;
  private tileColor = '';
  private tileTimer = 0;
  private n: number | null = null;

  constructor(private readonly host: StyleHost) {
    this.root = el(`<div class="fm-sty">
<p class="fm-pal-note" data-v="stynote"></p>
<div class="fm-sty-body">
<div class="fm-sty-head"><canvas class="fm-sty-chip" aria-hidden="true"></canvas><div class="fm-sty-id"><span class="fm-sty-title"></span><input class="fm-sty-name" type="text" maxlength="80" spellcheck="false"></div></div>
<div class="fm-sty-row"><span class="fm-sty-sw"></span><label class="fm-vec-num fm-sty-alpha" title="${t('Opacity of everything that uses this style')}"><span>${t('Opacity')}</span><input type="range" min="0" max="100" step="1" data-v="alpha"></label><button class="fm-vec-btn fm-sty-key" type="button" title="${t('Key this color at the Playhead, so it can change over time')}" aria-label="${t('Key Color at Playhead')}">${icon('genKey', 14)}</button></div>
<div class="fm-sty-params"></div>
<div class="fm-sty-grad"><p class="fm-sty-hint">${t('Drag the gradient handles on the Stage to set its direction, centre and focus.')}</p></div>
<div class="fm-sty-art"><button class="fm-vec-txt" type="button" data-act="artpick">${t('Take Shapes From a Drawing...')}</button><button class="fm-vec-txt" type="button" data-act="artrefresh" title="${t('Copy the shapes again from the drawing this stamp was taken from')}" hidden>${t('Refresh From Drawing')}</button></div>
<div class="fm-sty-kinds"></div>
</div>
</div>`);
    this.body = q(this.root, '.fm-sty-body');
    this.note = q(this.root, '[data-v="stynote"]');
    this.chip = q<HTMLCanvasElement>(this.root, '.fm-sty-chip');
    this.title = q(this.root, '.fm-sty-title');
    this.name = q<HTMLInputElement>(this.root, '.fm-sty-name');
    this.name.setAttribute('aria-label', t('Style name'));
    this.name.placeholder = t('Name');
    const cf = colorField('#000000', t('Style color'));
    q(this.root, '.fm-sty-sw').replaceWith(cf.root);
    this.color = cf.input;
    this.alpha = q<HTMLInputElement>(this.root, '[data-v="alpha"]');
    this.keyBtn = q<HTMLButtonElement>(this.root, '.fm-sty-key');
    this.params = q(this.root, '.fm-sty-params');
    this.gradBox = q(this.root, '.fm-sty-grad');
    this.artBox = q(this.root, '.fm-sty-art');
    this.grad = new GradStops((stops, live) => this.editGrad(stops, live), () => this.host.endGesture());
    this.gradBox.prepend(this.grad.root);
    const kinds = q(this.root, '.fm-sty-kinds');
    for (const [g, label] of GROUPS) {
      const list = styleKinds(g);
      if (!list.length) continue;
      kinds.appendChild(el(`<p class="fm-sty-grp">${t(label)}</p>`));
      const grid = el(`<div class="fm-sty-grid" role="group" aria-label="${t(label)}"></div>`);
      for (const k of list) {
        const b = el<HTMLButtonElement>(`<button class="fm-sty-tile" type="button" data-kind="${k.id}"><canvas aria-hidden="true"></canvas></button>`);
        b.title = t(k.label);
        b.setAttribute('aria-label', t(k.label));
        grid.appendChild(b);
        this.tiles.set(k.id, { b, cv: q<HTMLCanvasElement>(b, 'canvas') });
      }
      kinds.appendChild(grid);
    }
    kinds.addEventListener('click', (e) => {
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-kind]')?.dataset.kind;
      const n = this.n;
      if (!id || !n) return;
      this.host.run('Style Kind', (doc) => patchStyle(doc, n, { kind: id }));
    });
    this.name.addEventListener('change', () => { const n = this.n; if (n) this.host.run('Rename Style', (doc) => patchStyle(doc, n, { name: this.name.value.trim().slice(0, 80) })); });
    this.color.addEventListener('input', () => this.setColor(this.color.value));
    this.color.addEventListener('change', () => this.host.endGesture());
    this.alpha.addEventListener('input', () => { const n = this.n; if (n) this.host.run('Style Opacity', (doc) => patchStyle(doc, n, { alpha: Number(this.alpha.value) / 100 }), `sty-a-${n}`); });
    this.alpha.addEventListener('change', () => this.host.endGesture());
    this.keyBtn.addEventListener('click', () => { if (this.n) this.host.keyColor(this.n); });
    q(this.root, '[data-act="artpick"]').addEventListener('click', (e) => { if (this.n) this.host.pickArt(this.n, e.currentTarget as HTMLElement); });
    this.artRefresh = q<HTMLButtonElement>(this.root, '[data-act="artrefresh"]');
    this.artRefresh.addEventListener('click', () => { if (this.n) this.host.refreshArt(this.n); });
  }

  /** The style's color at the Playhead: a key there when its color is keyed, else its own color. */
  private setColor(hex: string): void {
    const n = this.n, c = this.host.content();
    if (!n || !c) return;
    if (colorKeyed(c, n)) {
      const [r, g, b] = hexRgb(hex), ids = colorChannels(n);
      this.host.runContent('Key Color', (cc) => setKeys(cc, 'palette', this.host.local(), { [ids[0]]: r, [ids[1]]: g, [ids[2]]: b }), `sty-c-${n}`);
      return;
    }
    this.host.run('Style Color', (doc) => patchStyle(doc, n, { color: hex }), `sty-c-${n}`);
  }

  private editGrad(stops: Stop[], live: boolean): void {
    const n = this.n, s = this.shown;
    if (!n || !s) return;
    const type = s.kind === 'radial' ? 'radial' : 'linear';
    const g: VecGradient = { ...(s.grad ?? defaultGrad(type, s.color, '#ffffff')), type, stops };
    this.host.run('Gradient Stops', (doc) => patchStyle(doc, n, { grad: g, color: stops[0].color }), live ? `sty-g-${n}` : null);
  }

  /** The settings rows of a kind, made once. */
  private setOf(k: StyleKind): { root: HTMLElement; inputs: Map<string, HTMLInputElement[]> } {
    let set = this.sets.get(k.id);
    if (set) return set;
    const root = el(`<div class="fm-sty-set" data-kind="${k.id}"></div>`);
    const inputs = new Map<string, HTMLInputElement[]>();
    for (const p of k.params) {
      if (p.type === 'color') {
        const f = colorField(String(p.def), t(p.label));
        const row = el(`<label class="fm-sty-prow"><span class="fm-sty-plabel"></span></label>`);
        q(row, '.fm-sty-plabel').textContent = t(p.label);
        row.appendChild(f.root);
        f.input.addEventListener('input', () => this.setParam(p, f.input.value));
        f.input.addEventListener('change', () => this.host.endGesture());
        inputs.set(p.id, [f.input]);
        root.appendChild(row);
        continue;
      }
      const row = el(`<div class="fm-sty-prow"><span class="fm-sty-plabel"></span><input type="range"><input class="fm-vec-numin" type="number"></div>`);
      q(row, '.fm-sty-plabel').textContent = t(p.label);
      const [range, num] = Array.from(row.querySelectorAll<HTMLInputElement>('input'));
      for (const inp of [range, num]) { inp.min = String(p.min ?? 0); inp.max = String(p.max ?? 100); inp.step = String(p.step ?? 1); inp.setAttribute('aria-label', t(p.label)); }
      range.addEventListener('input', () => { num.value = range.value; this.setParam(p, Number(range.value)); });
      range.addEventListener('change', () => this.host.endGesture());
      num.addEventListener('change', () => { const v = Math.max(p.min ?? -Infinity, Math.min(p.max ?? Infinity, Number(num.value))); if (Number.isFinite(v)) { this.setParam(p, v); this.host.endGesture(); } });
      inputs.set(p.id, [range, num]);
      root.appendChild(row);
    }
    this.params.appendChild(root);
    set = { root, inputs };
    this.sets.set(k.id, set);
    return set;
  }

  private setParam(p: StyleParam, v: number | string): void {
    const n = this.n, s = this.shown;
    if (!n || !s) return;
    this.host.run('Style Setting', (doc) => patchStyle(doc, n, { p: { ...(styleMap(doc)?.get(n)?.p ?? {}), [p.id]: v } }), `sty-p-${n}-${p.id}`);
  }

  /** Patches the panel to the focused style as it is at the Playhead. */
  patch(): void {
    const c = this.host.content();
    const n = this.host.focus();
    const s = c && n ? paletteAt(c, this.host.local())?.get(n) ?? null : null;
    this.n = s ? s.n : null;
    setHidden(this.body, !s);
    setHidden(this.note, !!s);
    if (!s) { setText(this.note, n === 0 ? t('None draws nothing: it has no settings.') : t('Pick a style in the Palette to edit it.')); this.shown = null; return; }
    if (s === this.shown) return;
    const was = this.shown;
    this.shown = s;
    paintThumb(this.chip, s, CHIP);
    setText(this.title, styleLabel(s));
    setValue(this.name, s.name);
    setValue(this.color, s.color);
    setValue(this.alpha, String(Math.round((s.alpha ?? 1) * 100)));
    const keyed = !!c && colorKeyed(c, s.n);
    setClass(this.keyBtn, 'is-on', keyed);
    if (this.keyBtn.getAttribute('aria-pressed') !== String(keyed)) this.keyBtn.setAttribute('aria-pressed', String(keyed));
    const k = styleKind(s);
    for (const [id, tile] of this.tiles) setClass(tile.b, 'is-on', id === k.id);
    const set = k.params.length ? this.setOf(k) : null;
    for (const [id, x] of this.sets) setHidden(x.root, id !== k.id);
    if (set) for (const p of k.params) {
      const v = s.p?.[p.id] ?? p.def;
      for (const inp of set.inputs.get(p.id) ?? []) setValue(inp, String(v));
    }
    const isGrad = k.id === 'linear' || k.id === 'radial';
    setHidden(this.gradBox, !isGrad);
    if (isGrad) {
      const g = k.paint?.(s);
      if (g && g.type === 'grad') this.grad.set(g.grad.stops);
    }
    setHidden(this.artBox, k.id !== 'stamp-art');
    setHidden(this.artRefresh, !s.artFrom);
    if (!was || was.color !== s.color || was.n !== s.n) this.queueTiles(s.color);
  }

  /** The kind tiles show the style's own color; drawn again a moment after it stops moving. */
  private queueTiles(color: string): void {
    if (color === this.tileColor) return;
    window.clearTimeout(this.tileTimer);
    this.tileTimer = window.setTimeout(() => {
      this.tileColor = color;
      for (const [id, tile] of this.tiles) {
        let s: VecStyle = { n: 1, name: '', color, kind: id };
        const k = styleKind(s);
        if (k.init) s = k.init(s);
        paintThumb(tile.cv, s, TILE);
      }
    }, this.tileColor ? 160 : 0);
  }
}
