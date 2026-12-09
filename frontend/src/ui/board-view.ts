// The Board interface (#44 part 4): the movie's story panels as cards, and the picked panel's sketch pad, note,
// dialogue and length. Cards are kept by panel id and only what changed is written; a thumbnail is redrawn only when
// its panel changed.
import type { Engine } from '../engine/engine';
import { addSketchStroke, boardOf, panelStarts, patchPanel } from '../engine/board';
import { uid } from '../engine/model';
import type { BoardPanel, Movie } from '../engine/types';
import type { VecStroke } from '../engine/vector-types';
import { drawVectorFrame } from '../engine/vector-draw';
import { el, q, setHidden, setText } from './dom';
import { t } from './i18n';
import { icon } from './icons';

const seconds = (frames: number, fps: number): string => `${Math.round((frames / Math.max(1, fps)) * 10) / 10} s`;

/** One panel's sketch over the movie's background, fitted to a canvas `w` wide. */
export function drawPanel(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, p: BoardPanel, m: Movie, x: number, y: number, w: number): void {
  const h = (w * m.height) / m.width;
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = m.transparent ? '#ffffff' : m.background;
  ctx.fillRect(x, y, w, h);
  ctx.translate(x, y);
  ctx.scale(w / m.width, w / m.width);
  drawVectorFrame(ctx as CanvasRenderingContext2D, p.sketch);
  ctx.restore();
}

export class BoardView {
  readonly root: HTMLElement;
  private readonly cards: HTMLElement;
  private readonly edit: HTMLElement;
  private readonly pad: HTMLCanvasElement;
  private readonly note: HTMLTextAreaElement;
  private readonly dialogue: HTMLTextAreaElement;
  private readonly length: HTMLInputElement;
  private readonly color: HTMLInputElement;
  private readonly size: HTMLInputElement;
  private readonly byId = new Map<string, HTMLElement>();
  private readonly drawn = new WeakMap<HTMLCanvasElement, BoardPanel>();
  current: string | null = null;
  private live: number[] | null = null;
  private queued = 0;

  constructor(private readonly engine: Engine) {
    this.root = el(`<section class="fm-bd" aria-label="${t('Board')}">
<div class="fm-bd-bar">
<span class="fm-bd-title">${t('Board')}</span>
<span class="fm-bd-sum"></span>
<span class="fm-fr-gap"></span>
<button class="fm-fr-txt" type="button" data-cmd="board-add">${icon('plus', 13)}${t('Add Panel')}</button>
<button class="fm-fr-txt" type="button" data-cmd="board-sheet">${t('Contact Sheet')}</button>
<button class="cv-btn cv-btn-primary fm-bd-go" type="button" data-cmd="board-scenes">${t('Make Scenes')}</button>
</div>
<div class="fm-bd-body">
<div class="fm-bd-cards"></div>
<aside class="fm-bd-edit">
<p class="fm-fr-note fm-bd-pick">${t('Pick a panel to sketch on it.')}</p>
<div class="fm-bd-form">
<p class="fm-fr-k" data-v="title"></p>
<canvas class="fm-bd-pad"></canvas>
<div class="fm-bd-tools">
<label class="fm-bd-swatch" title="${t('Color')}"><input type="color" value="#1b1b1f" aria-label="${t('Color')}"></label>
<label class="fm-bd-size"><span>${t('Pen size')}</span><input type="range" min="1" max="10" step="1" value="3"></label>
<button class="fm-fr-txt" type="button" data-act="undo">${t('Undo Stroke')}</button>
<button class="fm-fr-txt" type="button" data-act="clear">${t('Clear Sketch')}</button>
</div>
<label class="fm-fr-field fm-fr-full"><span>${t('Length (seconds)')}</span><input class="fm-fr-in" data-f="len" type="number" min="0.1" step="0.1"></label>
<label class="fm-fr-field fm-fr-full"><span>${t('Note')}</span><textarea class="fm-fr-in fm-bd-text" data-f="note" rows="3" maxlength="600"></textarea></label>
<label class="fm-fr-field fm-fr-full"><span>${t('Dialogue')}</span><textarea class="fm-fr-in fm-bd-text" data-f="dialogue" rows="3" maxlength="600"></textarea></label>
</div>
</aside>
</div>
</section>`);
    this.cards = q(this.root, '.fm-bd-cards');
    this.edit = q(this.root, '.fm-bd-edit');
    this.pad = q<HTMLCanvasElement>(this.root, '.fm-bd-pad');
    this.note = q<HTMLTextAreaElement>(this.root, '[data-f="note"]');
    this.dialogue = q<HTMLTextAreaElement>(this.root, '[data-f="dialogue"]');
    this.length = q<HTMLInputElement>(this.root, '[data-f="len"]');
    this.color = q<HTMLInputElement>(this.root, '.fm-bd-swatch input');
    this.size = q<HTMLInputElement>(this.root, '.fm-bd-size input');
    for (const ev of ['movie', 'projects'] as const) engine.on(ev, () => this.schedule());
    new ResizeObserver(() => this.paintPad()).observe(this.pad);

    this.cards.addEventListener('click', (e) => {
      const card = (e.target as HTMLElement).closest<HTMLElement>('[data-panel]');
      if (!card?.dataset.panel) return;
      const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
      const id = card.dataset.panel;
      if (act === 'earlier' || act === 'later' || act === 'delete') { this.current = id; this.onAct?.(act); return; }
      this.pick(id);
    });
    const text = (input: HTMLTextAreaElement, key: 'note' | 'dialogue', label: string): void => {
      input.addEventListener('change', () => { const id = this.current; if (id) this.engine.run(label, (m) => patchPanel(m, id, (p) => ({ ...p, [key]: input.value }))); });
    };
    text(this.note, 'note', 'Panel Note');
    text(this.dialogue, 'dialogue', 'Panel Dialogue');
    this.length.addEventListener('change', () => {
      const id = this.current, m = this.engine.movie, v = Number(this.length.value);
      if (id && m && Number.isFinite(v) && v > 0) this.engine.run('Panel Length', (mm) => patchPanel(mm, id, (p) => ({ ...p, frames: Math.max(1, Math.round(v * m.fps)) })));
    });
    q(this.root, '.fm-bd-tools').addEventListener('click', (e) => {
      const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
      if (act) this.onAct?.(act);
    });
    this.pad.addEventListener('pointerdown', (e) => this.down(e));
    this.pad.addEventListener('pointermove', (e) => this.moveTo(e));
    this.pad.addEventListener('pointerup', () => this.up());
    this.pad.addEventListener('pointercancel', () => { this.live = null; this.paintPad(); });
  }

  /** Runs the card and pad buttons (move, delete, undo stroke, clear) on the current panel. */
  onAct: ((act: string) => void) | null = null;

  pick(id: string | null): void {
    this.current = id;
    this.schedule();
  }

  schedule(): void {
    if (this.queued || this.root.offsetParent === null) return;
    this.queued = requestAnimationFrame(() => { this.queued = 0; this.patch(); });
  }

  private panel(): BoardPanel | null {
    const m = this.engine.movie;
    return m && this.current ? boardOf(m).panels.find((p) => p.id === this.current) ?? null : null;
  }

  private toMovie(e: PointerEvent): [number, number] {
    const m = this.engine.movie as Movie;
    const r = this.pad.getBoundingClientRect();
    const s = m.width / Math.max(1, r.width);
    return [Math.round((e.clientX - r.left) * s * 10) / 10, Math.round((e.clientY - r.top) * s * 10) / 10];
  }

  private down(e: PointerEvent): void {
    if (!this.panel() || e.button !== 0) return;
    try { this.pad.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer has no capture */ }
    const [x, y] = this.toMovie(e);
    this.live = [x, y, e.pointerType === 'pen' ? e.pressure || 0.5 : 1];
    e.preventDefault();
  }

  private moveTo(e: PointerEvent): void {
    if (!this.live) return;
    const [x, y] = this.toMovie(e);
    this.live.push(x, y, e.pointerType === 'pen' ? e.pressure || 0.5 : 1);
    this.paintPad();
  }

  private up(): void {
    const pts = this.live, id = this.current, m = this.engine.movie;
    this.live = null;
    if (!pts || !id || !m || pts.length < 6) { this.paintPad(); return; }
    const stroke: VecStroke = { id: uid('vs'), pts, color: this.color.value, size: (Math.max(m.width, m.height) / 640) * Number(this.size.value) };
    this.engine.run('Sketch', (mm) => addSketchStroke(mm, id, stroke));
  }

  private paintPad(): void {
    const m = this.engine.movie, p = this.panel();
    if (!m || !p) return;
    const r = this.pad.getBoundingClientRect();
    if (r.width < 2) return;
    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(r.width * dpr), h = Math.round(((r.width * m.height) / m.width) * dpr);
    if (this.pad.width !== w || this.pad.height !== h) { this.pad.width = w; this.pad.height = h; }
    const ctx = this.pad.getContext('2d') as CanvasRenderingContext2D;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    drawPanel(ctx, p, m, 0, 0, w);
    if (this.live && this.live.length >= 6) {
      const s = w / m.width;
      ctx.strokeStyle = this.color.value;
      ctx.lineWidth = Math.max(1, (Math.max(m.width, m.height) / 640) * Number(this.size.value) * s);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < this.live.length; i += 3) { const x = this.live[i] * s, y = this.live[i + 1] * s; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.stroke();
    }
  }

  private patch(): void {
    const m = this.engine.movie;
    if (!m) return;
    const b = boardOf(m);
    const { starts, total } = panelStarts(b);
    setText(q(this.root, '.fm-bd-sum'), b.panels.length ? `${b.panels.length === 1 ? t('1 panel') : t('{n} panels').replace('{n}', String(b.panels.length))} · ${seconds(total, m.fps)}` : '');
    if (this.current && !b.panels.some((p) => p.id === this.current)) this.current = null;
    // cards, kept by panel id
    const seen = new Set<string>();
    let prev: HTMLElement | null = null;
    b.panels.forEach((p, i) => {
      seen.add(p.id);
      let card = this.byId.get(p.id);
      if (!card) {
        card = el(`<div class="fm-bd-card" data-panel="${p.id}" role="button" tabindex="0">
<canvas class="fm-bd-thumb"></canvas>
<div class="fm-bd-meta"><span class="fm-bd-n"></span><span class="fm-bd-len"></span>
<span class="fm-bd-acts"><button class="fm-fr-ic" type="button" data-act="earlier" title="${t('Move Earlier')}">${icon('chevronLeft', 13)}</button><button class="fm-fr-ic" type="button" data-act="later" title="${t('Move Later')}">${icon('chevronRight', 13)}</button><button class="fm-fr-ic" type="button" data-act="delete" title="${t('Delete Panel')}">${icon('delete', 13)}</button></span></div>
<p class="fm-bd-cap"></p>
</div>`);
        this.byId.set(p.id, card);
      }
      const want: ChildNode | null = prev ? prev.nextSibling : this.cards.firstChild;
      if (want !== card) this.cards.insertBefore(card, want);
      prev = card;
      setText(q(card, '.fm-bd-n'), String(i + 1));
      setText(q(card, '.fm-bd-len'), `${seconds(p.frames, m.fps)} · ${starts[i] + 1}`);
      setText(q(card, '.fm-bd-cap'), p.note.split('\n')[0] || p.dialogue.split('\n')[0] || '');
      card.classList.toggle('is-on', p.id === this.current);
      const cv = q<HTMLCanvasElement>(card, '.fm-bd-thumb');
      if (this.drawn.get(cv) !== p) {
        const w = 320, h = Math.round((w * m.height) / m.width);
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
        drawPanel(cv.getContext('2d') as CanvasRenderingContext2D, p, m, 0, 0, w);
        this.drawn.set(cv, p);
      }
    });
    for (const [id, card] of this.byId) if (!seen.has(id)) { card.remove(); this.byId.delete(id); }
    if (!b.panels.length) {
      if (!this.cards.querySelector('.fm-bd-empty')) this.cards.appendChild(el(`<p class="fm-fr-note fm-bd-empty">${t('No panels yet. Add a panel to start the board.')}</p>`));
    } else this.cards.querySelector('.fm-bd-empty')?.remove();
    // the picked panel's editor
    const p = this.panel();
    setHidden(q(this.edit, '.fm-bd-pick'), !!p);
    setHidden(q(this.edit, '.fm-bd-form'), !p);
    if (p) {
      const n = b.panels.indexOf(p) + 1;
      setText(q(this.edit, '[data-v="title"]'), t('Panel {n}').replace('{n}', String(n)));
      const put = (input: HTMLInputElement | HTMLTextAreaElement, v: string): void => { if (document.activeElement !== input && input.value !== v) input.value = v; };
      put(this.note, p.note);
      put(this.dialogue, p.dialogue);
      put(this.length, String(Math.round((p.frames / m.fps) * 10) / 10));
      this.paintPad();
    }
  }
}
