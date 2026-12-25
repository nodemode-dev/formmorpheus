// The shared colour picker, ported from FormVis's Color Picker and Color panel: a wheel (hue ring and triangle), the
// HSB, RGB and Lab field with its strip along any of nine components, slider sets, hex, alpha, an eyedropper, recent
// colours and saved swatches. One card for the whole app, built on first use and patched in place after that.

import '../../styles/colour-picker.css';
import { el, patchList, q, setClass, setHidden, setStyleVar, setText } from '../dom';
import { t } from '../i18n';
import { toast } from '../toast';
import { typingIn } from '../typing';
import { clamp, cssOf, fromHsv, hexaOf, parseHex, toHsv, type HSV, type RGB } from './maths';
import { loadState, RECENT_MAX, savedFull, saveState } from './store';
import {
  AXES, AXIS_LETTER, AXIS_NAME, CHANNELS, LAYOUT, SLIDER_SETS, VIEWS, axisValue, colourFrom, paintAxisField, paintAxisStrip,
  paintRing, paintTriangle, pickWheel, readChannels, trackOf, wheelMarks, wheelPart, writeChannels, type Axis, type SliderSet, type View,
} from './views';

export interface PickerOptions {
  /** Keep an alpha: the value is '#rrggbbaa' when it is below one. */
  alpha?: boolean;
  /** The field's name, shown at the top of the card. */
  label?: string;
  /** Every change while it is made (a drag, a key): a live preview. */
  onInput?: (value: string) => void;
  /** A settled change (a release, a typed value, a swatch): one undo step. */
  onChange?: (value: string) => void;
  onClose?: () => void;
}

export interface PickerHandle { close(cancel?: boolean): void }

const WHEEL = 200, FIELD_PX = 150, STRIP_PX = 150, LONG_PRESS = 550;
const dpr = (): number => Math.max(1, Math.min(3, window.devicePixelRatio || 1));

const svg = (body: string, size = 14): string => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const I_EYE = svg('<path d="M19.4 4.6a2.1 2.1 0 0 0-3 0L14 7l-1-1-1.4 1.4 5 5L18 11l-1-1 2.4-2.4a2.1 2.1 0 0 0 0-3z"/><path d="M12.6 8.4 5 16v3h3l7.6-7.6"/>');
const I_X = svg('<path d="M6 6l12 12M18 6 6 18"/>', 12);
const I_PLUS = svg('<path d="M12 5v14M5 12h14"/>', 12);
const I_GRIP = '<svg viewBox="0 0 16 6" width="16" height="6" fill="currentColor" aria-hidden="true"><circle cx="2" cy="1.5" r="1"/><circle cx="6" cy="1.5" r="1"/><circle cx="10" cy="1.5" r="1"/><circle cx="14" cy="1.5" r="1"/><circle cx="2" cy="4.5" r="1"/><circle cx="6" cy="4.5" r="1"/><circle cx="10" cy="4.5" r="1"/><circle cx="14" cy="4.5" r="1"/></svg>';

const TEMPLATE = `
<div class="fm-cp" hidden role="dialog" aria-label="Color picker">
  <div class="fm-cp-head" title="Drag to move the picker">
    <span class="fm-cp-grip">${I_GRIP}</span>
    <span class="fm-cp-title"></span>
    <button type="button" class="fm-cp-ib fm-cp-eye" title="Pick a color from the screen" aria-label="Pick a color from the screen" aria-pressed="false">${I_EYE}</button>
    <button type="button" class="fm-cp-ib fm-cp-x" title="Close" aria-label="Close">${I_X}</button>
  </div>
  <p class="fm-cp-hint" hidden>Click a picture to pick its color. Escape stops.</p>
  <div class="fm-cp-seg fm-cp-tabs" role="tablist"></div>
  <div class="fm-cp-panes">
    <section class="fm-cp-pane" data-pane="wheel">
      <div class="fm-cp-wheel"><canvas class="fm-cp-ring" aria-label="Hue ring"></canvas><canvas class="fm-cp-tri" aria-label="Saturation and brightness"></canvas><i class="fm-cp-mk is-ring"></i><i class="fm-cp-mk is-tri"></i></div>
    </section>
    <section class="fm-cp-pane" data-pane="field" hidden>
      <div class="fm-cp-fieldrow">
        <div class="fm-cp-field"><canvas width="${FIELD_PX}" height="${FIELD_PX}" aria-label="Color field"></canvas><i class="fm-cp-mk"></i></div>
        <div class="fm-cp-strip"><canvas width="1" height="${STRIP_PX}" aria-label="Color strip"></canvas><i class="fm-cp-smk"></i></div>
      </div>
      <div class="fm-cp-axes" role="radiogroup" aria-label="The strip runs along"></div>
    </section>
    <section class="fm-cp-pane" data-pane="sliders" hidden>
      <div class="fm-cp-seg fm-cp-sets" role="tablist" aria-label="Sliders"></div>
      <div class="fm-cp-rows"></div>
    </section>
  </div>
  <div class="fm-cp-row fm-cp-alpha" hidden><span class="fm-cp-rl" title="Alpha">A</span><div class="fm-cp-track is-alpha" role="slider" tabindex="0" aria-label="Alpha" aria-valuemin="0" aria-valuemax="100"><i class="fm-cp-thumb"></i></div><input class="fm-cp-num" type="text" inputmode="decimal" spellcheck="false" aria-label="Alpha value"></div>
  <div class="fm-cp-foot">
    <div class="fm-cp-pair"><button type="button" class="fm-cp-old" title="Original color: click to go back" aria-label="Original color: click to go back"></button><i class="fm-cp-new" title="New color"></i></div>
    <label class="fm-cp-hexrow"><span>Hex</span><input class="fm-cp-hex" type="text" maxlength="9" spellcheck="false" autocomplete="off" aria-label="Hex"></label>
  </div>
  <div class="fm-cp-lab"><span>Recent colors</span></div>
  <div class="fm-cp-recent"></div>
  <div class="fm-cp-lab"><span>Saved colors</span><button type="button" class="fm-cp-ib fm-cp-save" title="Save this color" aria-label="Save this color">${I_PLUS}</button></div>
  <div class="fm-cp-saved" title="Right-click or long-press a saved color to remove it"></div>
</div>`;

type Phase = 'live' | 'commit';

/** Pointer drags for mouse, pen and touch alike: the pointer is captured, and the release settles the change. */
function drag(node: HTMLElement, fn: (e: PointerEvent, phase: 'start' | 'move' | 'end') => void): void {
  let on = -1;
  node.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || on !== -1) return;
    on = e.pointerId;
    try { node.setPointerCapture(e.pointerId); } catch { /* already released */ }
    e.preventDefault();
    fn(e, 'start');
  });
  node.addEventListener('pointermove', (e) => { if (e.pointerId === on) fn(e, 'move'); });
  const end = (e: PointerEvent): void => { if (e.pointerId !== on) return; on = -1; fn(e, 'end'); };
  node.addEventListener('pointerup', end);
  node.addEventListener('pointercancel', end);
}

interface Track { root: HTMLElement; set(p: number, gradient: string, label: string): void }

class Picker {
  readonly root: HTMLElement;
  private st = loadState();
  private hsv: HSV = [0, 0, 0];
  private rgb: RGB = { r: 0, g: 0, b: 0 };
  private alpha = 1;
  private orig = { c: { r: 0, g: 0, b: 0 } as RGB, a: 1 };
  private emitted = '';
  private committed = '';
  private opts: PickerOptions | null = null;
  private anchor: HTMLElement | null = null;
  private moved = false;
  private sampling: { down: (e: PointerEvent) => void } | null = null;
  private ringPx = 0;
  private triKey = '';
  private fieldKey = '';
  private stripKey = '';
  /** The strip's value held while the field is dragged, so the field is not redrawn for rounding. */
  private lockSv: number | null = null;
  /** Canvas work waiting for the next frame: at most one paint of each canvas a frame, however fast the pointer. */
  private raf = 0;
  private readonly due = new Map<string, () => void>();
  private readonly seen = new IntersectionObserver((es) => { if (es.some((x) => !x.isIntersecting && x.target === this.anchor) && !typingIn(this.root)) this.close(false); });
  private readonly n: {
    title: HTMLElement; eye: HTMLButtonElement; hint: HTMLElement; tabs: HTMLButtonElement[]; panes: HTMLElement[];
    ring: HTMLCanvasElement; tri: HTMLCanvasElement; ringMk: HTMLElement; triMk: HTMLElement;
    field: HTMLCanvasElement; fieldMk: HTMLElement; strip: HTMLCanvasElement; stripMk: HTMLElement; axes: HTMLButtonElement[];
    sets: HTMLButtonElement[]; rows: Array<{ set: SliderSet; i: number; row: HTMLElement; track: Track; num: HTMLInputElement }>;
    alphaRow: HTMLElement; alphaTrack: Track; alphaNum: HTMLInputElement;
    old: HTMLElement; now: HTMLElement; hex: HTMLInputElement; recent: HTMLButtonElement[]; saved: HTMLElement; save: HTMLButtonElement;
  };

  constructor() {
    this.root = el(TEMPLATE);
    const r = this.root;
    this.n = {
      title: q(r, '.fm-cp-title'), eye: q(r, '.fm-cp-eye'), hint: q(r, '.fm-cp-hint'), tabs: [], panes: Array.from(r.querySelectorAll<HTMLElement>('.fm-cp-pane')),
      ring: q(r, '.fm-cp-ring'), tri: q(r, '.fm-cp-tri'), ringMk: q(r, '.fm-cp-wheel .is-ring'), triMk: q(r, '.fm-cp-wheel .is-tri'),
      field: q(r, '.fm-cp-field canvas'), fieldMk: q(r, '.fm-cp-field .fm-cp-mk'), strip: q(r, '.fm-cp-strip canvas'), stripMk: q(r, '.fm-cp-smk'), axes: [],
      sets: [], rows: [], alphaRow: q(r, '.fm-cp-alpha'), alphaTrack: this.track(q(r, '.fm-cp-alpha .fm-cp-track'), (p, ph) => { this.alpha = p; this.change(ph); }, 0.01),
      alphaNum: q(r, '.fm-cp-alpha .fm-cp-num'),
      old: q(r, '.fm-cp-old'), now: q(r, '.fm-cp-new'), hex: q(r, '.fm-cp-hex'), recent: [], saved: q(r, '.fm-cp-saved'), save: q(r, '.fm-cp-save'),
    };
    this.build();
    document.body.appendChild(r);
  }

  isOpen(): boolean { return this.opts !== null; }
  isFor(anchor: HTMLElement): boolean { return this.opts !== null && this.anchor === anchor; }

  open(anchor: HTMLElement, value: string, opts: PickerOptions): void {
    if (this.opts) this.close(false);
    const p = parseHex(value) ?? { c: { r: 0, g: 0, b: 0 }, a: 1 };
    this.opts = opts;
    this.anchor = anchor;
    this.rgb = { ...p.c };
    this.alpha = opts.alpha ? p.a : 1;
    this.hsv = toHsv(this.rgb, this.hsv[0]);
    this.orig = { c: { ...this.rgb }, a: this.alpha };
    this.emitted = this.committed = this.value();
    this.moved = false;
    setText(this.n.title, opts.label ?? t('Color'));
    setHidden(this.n.alphaRow, !opts.alpha);
    this.root.setAttribute('aria-label', opts.label ?? 'Color picker');
    this.root.hidden = false;
    this.applyView();
    this.renderSaved();
    this.render();
    this.place();
    document.addEventListener('pointerdown', this.outside, true);
    window.addEventListener('resize', this.onResize);
    this.seen.observe(anchor);
  }

  /** `cancel` (Escape) puts back the colour the card opened with. */
  close(cancel: boolean): void {
    const o = this.opts;
    if (!o) return;
    this.stopSampling();
    if (cancel) {
      this.rgb = { ...this.orig.c }; this.alpha = this.orig.a; this.hsv = toHsv(this.rgb, this.hsv[0]);
      this.change('commit');
    } else {
      this.change('commit');
      const v = this.value(), was = hexaOf(this.orig.c, this.orig.a, !!o.alpha);
      if (v !== was) { this.st.recent = [v, ...this.st.recent.filter((x) => x !== v)].slice(0, RECENT_MAX); saveState(this.st); }
    }
    this.opts = null;
    this.seen.disconnect();
    this.anchor = null;
    this.root.hidden = true;
    document.removeEventListener('pointerdown', this.outside, true);
    window.removeEventListener('resize', this.onResize);
    o.onClose?.();
  }

  /** Escape: the eyedropper first, then the card. */
  escape(): void { if (this.sampling) this.stopSampling(); else this.close(true); }

  private value(): string { return hexaOf(this.rgb, this.alpha, !!this.opts?.alpha); }

  private change(phase: Phase): void {
    this.render();
    const o = this.opts, v = this.value();
    if (!o) return;
    if (v !== this.emitted) { this.emitted = v; o.onInput?.(v); }
    if (phase === 'commit' && v !== this.committed) { this.committed = v; o.onChange?.(v); }
  }

  private setHsv(h: HSV, phase: Phase): void { this.hsv = [((h[0] % 360) + 360) % 360, clamp(h[1], 0, 1), clamp(h[2], 0, 1)]; this.rgb = fromHsv(Math.min(359.99, this.hsv[0]), this.hsv[1], this.hsv[2]); this.change(phase); }
  private setRgb(c: RGB, phase: Phase): void { this.rgb = { ...c }; this.hsv = toHsv(c, this.hsv[0]); this.change(phase); }
  private setHex(text: string, phase: Phase): boolean {
    const p = parseHex(text);
    if (!p) return false;
    if (this.opts?.alpha && /^#?([0-9a-f]{4}|[0-9a-f]{8})$/i.test(text.trim())) this.alpha = p.a;
    this.setRgb(p.c, phase);
    return true;
  }

  // ---- build ----

  private track(root: HTMLElement, onP: (p: number, phase: Phase) => void, step: number): Track {
    let rect: DOMRect | null = null;
    drag(root, (e, ph) => {
      if (ph === 'start') rect = root.getBoundingClientRect();
      const b = rect as DOMRect;
      onP(clamp((e.clientX - b.left - 6) / Math.max(1, b.width - 12), 0, 1), ph === 'end' ? 'commit' : 'live');
    });
    root.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      onP(clamp(Number(root.dataset.p ?? 0) + d * step * (e.shiftKey ? 10 : 1), 0, 1), 'commit');
    });
    return {
      root,
      set(p, gradient, label) {
        const v = String(Math.round(p * 10000) / 10000);
        if (root.dataset.p !== v) { root.dataset.p = v; setStyleVar(root, '--p', v); }
        setStyleVar(root, '--track', gradient);
        if (root.getAttribute('aria-valuetext') !== label) root.setAttribute('aria-valuetext', label);
      },
    };
  }

  private build(): void {
    const r = this.root, n = this.n;
    // view tabs
    const tabs = q(r, '.fm-cp-tabs');
    for (const [v, label] of VIEWS) {
      const b = el<HTMLButtonElement>(`<button type="button" role="tab" data-view="${v}">${label}</button>`);
      b.addEventListener('click', () => { this.st.view = v; saveState(this.st); this.applyView(); this.render(); });
      tabs.append(b); n.tabs.push(b);
    }
    // wheel
    const wheel = q(r, '.fm-cp-wheel');
    let part: 'ring' | 'area' = 'area', wrect: DOMRect;
    drag(wheel, (e, ph) => {
      if (ph === 'start') wrect = wheel.getBoundingClientRect();
      const x = ((e.clientX - wrect.left) / wrect.width) * WHEEL, y = ((e.clientY - wrect.top) / wrect.height) * WHEEL;
      if (ph === 'start') part = wheelPart(x, y, WHEEL, WHEEL);
      this.setHsv(pickWheel(part, x, y, WHEEL, WHEEL, this.hsv), ph === 'end' ? 'commit' : 'live');
    });
    // field and strip
    const field = q(r, '.fm-cp-field'), strip = q(r, '.fm-cp-strip');
    let frect: DOMRect, srect: DOMRect;
    drag(field, (e, ph) => {
      if (ph === 'start') { frect = field.getBoundingClientRect(); this.lockSv = axisValue(this.st.axis, this.rgb, this.hsv[0]); }
      const xv = clamp((e.clientX - frect.left) / frect.width, 0, 1), yv = clamp(1 - (e.clientY - frect.top) / frect.height, 0, 1);
      this.place2(this.lockSv ?? axisValue(this.st.axis, this.rgb, this.hsv[0]), xv, yv, ph === 'end' ? 'commit' : 'live');
      if (ph === 'end') this.lockSv = null;
    });
    drag(strip, (e, ph) => {
      if (ph === 'start') srect = strip.getBoundingClientRect();
      const fy = clamp((e.clientY - srect.top) / srect.height, 0, 1), ax = this.st.axis, L = LAYOUT[ax];
      this.place2(ax === 'h' ? fy : 1 - fy, axisValue(L.x, this.rgb, this.hsv[0]), axisValue(L.y, this.rgb, this.hsv[0]), ph === 'end' ? 'commit' : 'live');
    });
    const axes = q(r, '.fm-cp-axes');
    AXES.forEach((a, i) => {
      if (i && i % 3 === 0) axes.append(el('<i class="fm-cp-axgap"></i>'));
      const b = el<HTMLButtonElement>(`<button type="button" role="radio" data-axis="${a}" title="${AXIS_NAME[a]}" aria-label="${AXIS_NAME[a]}">${AXIS_LETTER[a]}</button>`);
      b.addEventListener('click', () => { this.st.axis = a; saveState(this.st); this.render(); });
      axes.append(b); n.axes.push(b);
    });
    // slider sets, every row built once and only shown or hidden
    const sets = q(r, '.fm-cp-sets'), rows = q(r, '.fm-cp-rows');
    for (const [s, label] of SLIDER_SETS) {
      const b = el<HTMLButtonElement>(`<button type="button" role="tab" data-set="${s}">${label}</button>`);
      b.addEventListener('click', () => { this.st.set = s; saveState(this.st); this.applyView(); this.render(); });
      sets.append(b); n.sets.push(b);
      CHANNELS[s].forEach((ch, i) => {
        const row = el(`<div class="fm-cp-row" data-set="${s}"><span class="fm-cp-rl" title="${ch.name}">${ch.label}</span><div class="fm-cp-track" role="slider" tabindex="0" aria-label="${ch.name}" aria-valuemin="${ch.min}" aria-valuemax="${ch.max}"><i class="fm-cp-thumb"></i></div><input class="fm-cp-num" type="text" inputmode="decimal" spellcheck="false" aria-label="${ch.name} value"></div>`);
        const set = (v: number, ph: Phase): void => {
          const vals = readChannels(s, this.rgb, this.hsv);
          vals[i] = clamp(v, ch.min, ch.max);
          if (s === 'hsb') this.setHsv([vals[0], vals[1] / 100, vals[2] / 100], ph); else this.setRgb(writeChannels(s, vals), ph);
        };
        const track = this.track(q(row, '.fm-cp-track'), (p, ph) => set(ch.min + p * (ch.max - ch.min), ph), 1 / (ch.max - ch.min));
        const num = q<HTMLInputElement>(row, '.fm-cp-num');
        this.numberField(num, (v) => set(v, 'commit'));
        rows.append(row);
        n.rows.push({ set: s, i, row, track, num });
      });
    }
    this.numberField(n.alphaNum, (v) => { this.alpha = clamp(v / 100, 0, 1); this.change('commit'); });
    // hex
    const hexApply = (): void => { if (!this.setHex(n.hex.value, 'commit')) n.hex.value = this.value(); };
    n.hex.addEventListener('change', hexApply);
    n.hex.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); hexApply(); n.hex.select(); } });
    n.old.addEventListener('click', () => { this.alpha = this.orig.a; this.setRgb(this.orig.c, 'commit'); });
    // recent colours: a fixed row of slots
    const recent = q(r, '.fm-cp-recent');
    for (let i = 0; i < RECENT_MAX; i++) {
      const b = el<HTMLButtonElement>(`<button type="button" class="fm-cp-sw" data-i="${i}" hidden></button>`);
      b.addEventListener('click', () => { const v = this.st.recent[i]; if (v) this.setHex(v, 'commit'); });
      recent.append(b); n.recent.push(b);
    }
    // saved swatches
    n.save.addEventListener('click', () => {
      const v = this.value();
      if (this.st.saved.includes(v)) return;
      if (savedFull(this.st)) { toast(t('The saved colors are full: remove one first')); return; }
      this.st.saved = [...this.st.saved, v]; saveState(this.st); this.renderSaved();
    });
    let lp: { timer: number; fired: boolean; x: number; y: number } = { timer: 0, fired: false, x: 0, y: 0 };
    const remove = (sw: HTMLElement): void => { const k = sw.dataset.key; this.st.saved = this.st.saved.filter((x) => x !== k); saveState(this.st); this.renderSaved(); };
    n.saved.addEventListener('click', (e) => {
      const sw = (e.target as HTMLElement).closest<HTMLElement>('.fm-cp-sw');
      if (!sw?.dataset.key) return;
      if (lp.fired) { lp.fired = false; return; }
      this.setHex(sw.dataset.key, 'commit');
    });
    n.saved.addEventListener('contextmenu', (e) => { const sw = (e.target as HTMLElement).closest<HTMLElement>('.fm-cp-sw'); if (!sw) return; e.preventDefault(); remove(sw); });
    n.saved.addEventListener('pointerdown', (e) => {
      const sw = (e.target as HTMLElement).closest<HTMLElement>('.fm-cp-sw');
      lp.fired = false;
      if (!sw || e.pointerType === 'mouse') return;
      lp = { timer: window.setTimeout(() => { lp.fired = true; remove(sw); }, LONG_PRESS), fired: false, x: e.clientX, y: e.clientY };
    });
    const cancelLp = (): void => window.clearTimeout(lp.timer);
    n.saved.addEventListener('pointerup', cancelLp);
    n.saved.addEventListener('pointercancel', cancelLp);
    n.saved.addEventListener('pointermove', (e) => { if (Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 6) cancelLp(); });
    // eyedropper, close, move
    n.eye.addEventListener('click', () => { if (this.sampling) this.stopSampling(); else void this.eyedropper(); });
    q(r, '.fm-cp-x').addEventListener('click', () => this.close(false));
    const head = q(r, '.fm-cp-head');
    let mv: { id: number; x: number; y: number; left: number; top: number } | null = null;
    head.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
      const b = r.getBoundingClientRect();
      mv = { id: e.pointerId, x: e.clientX, y: e.clientY, left: b.left, top: b.top };
      head.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    head.addEventListener('pointermove', (e) => {
      if (!mv || mv.id !== e.pointerId) return;
      this.moved = true;
      this.at(mv.left + e.clientX - mv.x, mv.top + e.clientY - mv.y);
    });
    const endMv = (e: PointerEvent): void => { if (mv && mv.id === e.pointerId) mv = null; };
    head.addEventListener('pointerup', endMv);
    head.addEventListener('pointercancel', endMv);
    // keys typed in the card stay in the card (Escape is handled before anything else sees it)
    r.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
  }

  private numberField(num: HTMLInputElement, apply: (v: number) => void): void {
    const go = (): void => { const v = Number(num.value.replace(/[^\d.+-]/g, '')); if (num.value.trim() && Number.isFinite(v)) apply(v); this.render(true); };
    num.addEventListener('change', go);
    num.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); go(); num.select(); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const v = Number(num.value.replace(/[^\d.+-]/g, '')) || 0;
        apply(v + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1));
        this.render(true);
      }
    });
  }

  /** The field or strip moved: the strip's component is `sv`, the field's two are `xv` and `yv`. HSB keeps its hue. */
  private place2(sv: number, xv: number, yv: number, phase: Phase): void {
    const ax = this.st.axis, L = LAYOUT[ax];
    if (L.family === 'hsb') {
      const v: Partial<Record<Axis, number>> = { [ax]: sv, [L.x]: xv, [L.y]: yv };
      this.setHsv([Math.min(359.99, (v.h ?? 0) * 360), v.s ?? 0, v.v ?? 0], phase);
      return;
    }
    this.setRgb(colourFrom(ax, sv, xv, yv), phase);
  }

  private applyView(): void {
    const v: View = this.st.view;
    for (const p of this.n.panes) setHidden(p, p.dataset.pane !== v);
    for (const b of this.n.tabs) { const on = b.dataset.view === v; setClass(b, 'is-on', on); b.setAttribute('aria-selected', String(on)); }
    for (const b of this.n.sets) { const on = b.dataset.set === this.st.set; setClass(b, 'is-on', on); b.setAttribute('aria-selected', String(on)); }
    for (const x of this.n.rows) setHidden(x.row, x.set !== this.st.set);
  }

  // ---- patching ----

  /** `typed`: a number field was just applied, so it shows the settled value even while it has focus. */
  private render(typed = false): void {
    const n = this.n, c = this.rgb, [h, s, v] = this.hsv, a = this.alpha;
    const me = cssOf(c, a);
    setStyleVar(n.now, '--c', me);
    setStyleVar(n.old, '--c', cssOf(this.orig.c, this.orig.a));
    if (document.activeElement !== n.hex || typed) { const hx = this.value(); if (n.hex.value !== hx) n.hex.value = hx; }
    const view = this.st.view;
    if (view === 'wheel') {
      const k = dpr(), px = Math.round(WHEEL * k);
      if (this.ringPx !== px) {
        for (const cv of [n.ring, n.tri]) { cv.width = px; cv.height = px; }
        paintRing(n.ring.getContext('2d') as CanvasRenderingContext2D, px, px);
        this.ringPx = px; this.triKey = '';
      }
      const tk = h.toFixed(1);
      if (this.triKey !== tk) { this.triKey = tk; this.later('tri', () => paintTriangle(n.tri.getContext('2d') as CanvasRenderingContext2D, px, px, h)); }
      const m = wheelMarks(WHEEL, WHEEL, this.hsv);
      setStyleVar(n.triMk, '--x', `${m.tri[0].toFixed(1)}px`); setStyleVar(n.triMk, '--y', `${m.tri[1].toFixed(1)}px`);
      setStyleVar(n.triMk, '--c', cssOf(c));
      setClass(n.triMk, 'is-light', v > 0.6 && s < 0.5);
      setStyleVar(n.ringMk, '--x', `${m.ring[0].toFixed(1)}px`); setStyleVar(n.ringMk, '--y', `${m.ring[1].toFixed(1)}px`);
      setStyleVar(n.ringMk, '--c', cssOf(fromHsv(Math.min(359.99, h), 1, 1)));
    } else if (view === 'field') {
      const ax = this.st.axis, L = LAYOUT[ax], sv = this.lockSv ?? axisValue(ax, c, h), xv = axisValue(L.x, c, h), yv = axisValue(L.y, c, h);
      const fk = `${ax}:${Math.round(sv * 1000)}`;
      if (this.fieldKey !== fk) { this.fieldKey = fk; this.later('field', () => paintAxisField(n.field.getContext('2d') as CanvasRenderingContext2D, FIELD_PX, FIELD_PX, ax, sv)); }
      const sk = ax === 'h' ? 'h' : `${ax}:${Math.round(xv * 500)}:${Math.round(yv * 500)}`;
      if (this.stripKey !== sk) { this.stripKey = sk; this.later('strip', () => paintAxisStrip(n.strip.getContext('2d') as CanvasRenderingContext2D, 1, STRIP_PX, ax, xv, yv)); }
      setStyleVar(n.fieldMk, '--x', `${(xv * 100).toFixed(2)}%`); setStyleVar(n.fieldMk, '--y', `${((1 - yv) * 100).toFixed(2)}%`);
      setStyleVar(n.fieldMk, '--c', cssOf(c));
      setClass(n.fieldMk, 'is-light', (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) / 255 > 0.6);
      setStyleVar(n.stripMk, '--y', `${((ax === 'h' ? sv : 1 - sv) * 100).toFixed(2)}%`);
      for (const b of n.axes) { const on = b.dataset.axis === ax; setClass(b, 'is-on', on); if (b.getAttribute('aria-checked') !== String(on)) b.setAttribute('aria-checked', String(on)); }
    } else {
      const set = this.st.set, vals = readChannels(set, c, this.hsv);
      for (const x of n.rows) {
        if (x.set !== set) continue;
        const ch = CHANNELS[set][x.i], val = vals[x.i], shown = String(Math.round(val));
        x.track.set((val - ch.min) / (ch.max - ch.min), trackOf(set, vals, x.i), `${shown}${ch.unit}`);
        if ((document.activeElement !== x.num || typed) && x.num.value !== shown) x.num.value = shown;
      }
    }
    if (this.opts?.alpha) {
      n.alphaTrack.set(a, `linear-gradient(to right, ${cssOf(c, 0)}, ${cssOf(c)})`, `${Math.round(a * 100)}%`);
      const shown = String(Math.round(a * 100));
      if ((document.activeElement !== n.alphaNum || typed) && n.alphaNum.value !== shown) n.alphaNum.value = shown;
    }
    this.st.recent.forEach((x, i) => { const b = n.recent[i]; if (!b) return; setHidden(b, false); setStyleVar(b, '--c', this.swatchCss(x)); b.title = x; b.setAttribute('aria-label', x); });
    for (let i = this.st.recent.length; i < RECENT_MAX; i++) setHidden(n.recent[i], true);
  }

  /** Paints `key`'s canvas before the next frame is drawn; a later call in the same frame replaces an earlier one. */
  private later(key: string, fn: () => void): void {
    this.due.set(key, fn);
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      const jobs = [...this.due.values()];
      this.due.clear();
      for (const j of jobs) j();
    });
  }

  private swatchCss(hex: string): string { const p = parseHex(hex); return p ? cssOf(p.c, p.a) : 'transparent'; }

  private renderSaved(): void {
    patchList(this.n.saved, this.st.saved, {
      key: (x) => x,
      create: (x) => { const b = el<HTMLButtonElement>(`<button type="button" class="fm-cp-sw" title="${x}" aria-label="${x}"></button>`); setStyleVar(b, '--c', this.swatchCss(x)); return b; },
      update: () => undefined,
    });
    setClass(this.n.save, 'is-off', savedFull(this.st));
  }

  // ---- place ----

  private at(x: number, y: number): void {
    const w = this.root.offsetWidth, h = this.root.offsetHeight;
    const nx = Math.round(clamp(x, 8, Math.max(8, window.innerWidth - w - 8)));
    let ny = Math.round(clamp(y, 8, Math.max(8, window.innerHeight - h - 8)));
    // a card taller than what the keyboard leaves: the field being typed in stays in view
    const f = typingIn(this.root);
    if (f) ny = Math.min(ny, Math.round(window.innerHeight - 8 - (f.getBoundingClientRect().bottom - this.root.getBoundingClientRect().top)));
    this.root.style.transform = `translate(${nx}px, ${ny}px)`;
  }

  /** Below the swatch, or above it when there is no room below; beside the window's edge when neither fits. */
  private place(): void {
    const a = this.anchor;
    if (!a || this.moved) return;
    const r = a.getBoundingClientRect(), h = this.root.offsetHeight, below = r.bottom + 6;
    const y = below + h <= window.innerHeight - 8 ? below : r.top - h - 6 >= 8 ? r.top - h - 6 : below;
    this.at(r.left, y);
  }

  private readonly onResize = (): void => { if (this.moved) { const b = this.root.getBoundingClientRect(); this.at(b.left, b.top); } else this.place(); };

  private readonly outside = (e: PointerEvent): void => {
    const tg = e.target as Node | null;
    if (this.sampling || !tg || this.root.contains(tg) || this.anchor?.contains(tg)) return;
    this.close(false);
  };

  // ---- the eyedropper ----

  /** The browser's own eyedropper where there is one (it reaches the whole screen); otherwise the pictures in the window. */
  private async eyedropper(): Promise<void> {
    const Eye = (window as unknown as { EyeDropper?: new () => { open(): Promise<{ sRGBHex: string }> } }).EyeDropper;
    if (!Eye) { this.startSampling(); return; }
    try { const res = await new Eye().open(); if (this.opts) this.setHex(res.sRGBHex, 'commit'); } catch { /* cancelled */ }
  }

  private startSampling(): void {
    if (this.sampling) return;
    const swallow = (e: Event): void => { e.preventDefault(); e.stopPropagation(); };
    const down = (e: PointerEvent): void => {
      if (this.root.contains(e.target as Node)) return;
      swallow(e);
      if (e.button !== 0) return;
      const id = e.pointerId;
      let got = this.sampleAt(e.clientX, e.clientY, 'live');
      const move = (ev: PointerEvent): void => { if (ev.pointerId !== id) return; swallow(ev); if (this.sampleAt(ev.clientX, ev.clientY, 'live')) got = true; };
      const up = (ev: PointerEvent): void => {
        if (ev.pointerId !== id) return;
        swallow(ev);
        window.removeEventListener('pointermove', move, true);
        window.removeEventListener('pointerup', up, true);
        window.removeEventListener('pointercancel', up, true);
        // the click that follows the release belongs to the eyedropper too
        window.addEventListener('click', swallow, true);
        window.setTimeout(() => window.removeEventListener('click', swallow, true), 0);
        if (!got) { toast(t('There is no picture under the pointer to pick from')); return; }
        this.change('commit');
        this.stopSampling();
      };
      window.addEventListener('pointermove', move, true);
      window.addEventListener('pointerup', up, true);
      window.addEventListener('pointercancel', up, true);
    };
    this.sampling = { down };
    window.addEventListener('pointerdown', down, true);
    setClass(this.root, 'is-sampling', true);
    setClass(document.documentElement, 'fm-cp-sampling', true);
    setHidden(this.n.hint, false);
    this.n.eye.setAttribute('aria-pressed', 'true');
  }

  private stopSampling(): void {
    const s = this.sampling;
    if (!s) return;
    this.sampling = null;
    window.removeEventListener('pointerdown', s.down, true);
    setClass(this.root, 'is-sampling', false);
    setClass(document.documentElement, 'fm-cp-sampling', false);
    setHidden(this.n.hint, true);
    this.n.eye.setAttribute('aria-pressed', 'false');
  }

  /** The colour of the topmost picture (a 2D canvas, the Stage first among them) with something drawn at the point. */
  private sampleAt(x: number, y: number, phase: Phase): boolean {
    for (const node of document.elementsFromPoint(x, y)) {
      if (this.root.contains(node)) continue;
      // a card or dialog drawn over the picture hides it: nothing is picked through it
      if (!(node instanceof HTMLCanvasElement)) { if (opaque(node)) break; continue; }
      if (!node.width || !node.height) continue;
      const b = node.getBoundingClientRect();
      if (!b.width || !b.height) continue;
      const px = clamp(Math.floor(((x - b.left) * node.width) / b.width), 0, node.width - 1), py = clamp(Math.floor(((y - b.top) * node.height) / b.height), 0, node.height - 1);
      try {
        const g = node.getContext('2d');
        if (!g) continue;
        const d = g.getImageData(px, py, 1, 1).data;
        if (d[3] === 0) continue;
        this.setRgb({ r: d[0], g: d[1], b: d[2] }, phase);
        return true;
      } catch { /* a picture from elsewhere cannot be read */ }
    }
    return false;
  }
}

/** Whether `node` paints a solid background (the page's own root and body do not count). */
function opaque(node: Element): boolean {
  if (node === document.documentElement || node === document.body) return false;
  const m = /rgba?\(([^)]+)\)/.exec(getComputedStyle(node).backgroundColor);
  if (!m) return false;
  const p = m[1].split(/[\s,/]+/).filter(Boolean);
  return p.length < 4 || Number(p[3]) > 0.9;
}

let picker: Picker | null = null;

// Escape belongs to the open picker before any card, dialog or studio under it: this listener is added when the module
// loads, so it runs ahead of the window listeners those add when they are built.
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !picker?.isOpen()) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  picker.escape();
}, true);

/** Opens the picker by `anchor` at `value` ('#rrggbb', or '#rrggbbaa' with `alpha`). One picker is open at a time. */
export function openColourPicker(anchor: HTMLElement, value: string, opts: PickerOptions = {}): PickerHandle {
  picker ??= new Picker();
  const p = picker;
  p.open(anchor, value, opts);
  return { close: (cancel = false) => { if (p.isFor(anchor)) p.close(cancel); } };
}

/** Whether the picker is open, for `anchor` when one is given. */
export function colourPickerOpen(anchor?: HTMLElement): boolean { return !!picker && (anchor ? picker.isFor(anchor) : picker.isOpen()); }

/** Closes the picker, keeping what was picked. */
export function closeColourPicker(): void { picker?.close(false); }
