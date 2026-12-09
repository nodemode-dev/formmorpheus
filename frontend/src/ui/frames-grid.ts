import type { Engine } from '../engine/engine';
import * as ops from '../engine/ops';
import { setTrackLocked } from '../engine/lock-ops';
import { laneFrames } from '../engine/keys';
import type { Content, Movie, Track } from '../engine/types';
import { timecode } from '../engine/time';
import { isBlankFrame, vecStarts } from '../engine/vector';
import { findContent } from '../engine/transform';
import { groupCtx } from '../engine/group-ctx';
import { el, q, setHidden, setText, setTitle } from './dom';
import { promptName } from './dialogs';
import { t } from './i18n';
import { icon } from './icons';

/** Width of one frame cell and height of one layer row, in CSS pixels (the canvas draws at the device ratio). */
const CELL = 12;
/** Edge scroll during a Playhead drag past the grid: pixels per animation frame, at the edge and at most, and how much
 *  each pixel past the edge adds (the Dream timeline uses the same). */
const EDGE_MIN = 4;
const EDGE_MAX = 48;
const EDGE_GAIN = 0.25;
const ROW = 26;
const HEAD = 22;

interface Mark { frame: number; blank: boolean }

/** Where a block's pictures change: its first frame, each key, and for a Flipbook each new drawing (an empty one is a blank keyframe). */
export function blockMarks(c: Content, last: number): Mark[] {
  const out = new Map<number, boolean>();
  out.set(c.start, false);
  for (const lane of c.keys) for (const f of laneFrames(lane)) { const at = c.start + f; if (at >= c.start && at <= last) out.set(at, false); }
  if (c.kind === 'vector' && c.vec) {
    const starts = vecStarts(c.vec);
    c.vec.frames.forEach((f, i) => { const at = c.start + starts[i] - c.offset; if (at >= c.start && at <= last) out.set(at, isBlankFrame(f)); });
  }
  if (c.kind === 'flipbook') {
    // the first visible row stands for the block; its drawings loop from the block's start (offset and speed are not shown)
    const row = c.flip.find((r) => !r.hidden) ?? c.flip[0];
    const empty = (i: number): boolean => !row.frames[i].layers.some((l) => l.pixels);
    if (row?.frames.length) {
      out.set(c.start, empty(0));
      if (row.frames.length > 1) {
        for (let at = c.start, i = 0; at <= last && i < 5000; i++) {
          out.set(at, empty(i % row.frames.length));
          at += Math.max(1, row.frames[i % row.frames.length].hold);
        }
      }
    }
  }
  return [...out].map(([frame, blank]) => ({ frame, blank })).sort((a, b) => a.frame - b.frame);
}

const blockEnd = (c: Content): number => c.start + c.duration - 1;

/**
 * The Frames interface's timeline: one row per track (layer), one column per frame. A block shows as a span of filled
 * cells with a dot where its pictures change (its start, a key, a Flipbook drawing; hollow for an empty drawing) and a
 * bar at its last frame. Clicking a cell moves the Playhead there and picks the block under it; dragging a picked
 * block moves it in time; the ruler scrubs. Rows read the same tracks as the Dream Timeline, top to bottom.
 */
export class FrameGrid {
  readonly root: HTMLElement;
  private readonly names: HTMLElement;
  private readonly scroller: HTMLElement;
  private readonly spacer: HTMLElement;
  private readonly head: HTMLCanvasElement;
  private readonly body: HTMLCanvasElement;
  private readonly readout: HTMLElement;
  private rows = new Map<string, HTMLElement>();
  private queued = 0;
  private drag: { id: string; from: number; moved: number; pointer: number } | null = null;
  private scrubbing = false;
  /** The group whose layers the grid shows while working inside it (a symbol edited in place); null: the movie's. */
  private scope: string | null = null;
  private readonly crumb: HTMLElement;
  /** Opens a block inside the open group (a double-click on it). */
  editInner: ((c: Content) => void) | null = null;

  constructor(private readonly engine: Engine, private readonly run: (id: string) => void) {
    this.root = el(`<section class="fm-fr-grid" aria-label="${t('Frames')}">
<div class="fm-fr-bar">
<div class="fm-fr-transport">
<button class="fm-fr-btn" type="button" data-cmd="prev-frame" title="${t('Previous Frame')}">${icon('chevronLeft', 15)}</button>
<button class="fm-fr-btn fm-fr-play" type="button" data-cmd="play" title="${t('Play')}">${icon('play', 15)}</button>
<button class="fm-fr-btn" type="button" data-cmd="next-frame" title="${t('Next Frame')}">${icon('chevronRight', 15)}</button>
</div>
<span class="fm-fr-readout"></span>
<span class="fm-fr-crumb" hidden><button class="fm-fr-txt" type="button" data-act="out">${icon('chevronLeft', 13)}${t('Movie')}</button><span class="fm-fr-scope"></span></span>
<span class="fm-fr-gap"></span>
<button class="fm-fr-txt" type="button" data-cmd="frames-key">${t('Insert Keyframe')}</button>
<button class="fm-fr-txt" type="button" data-cmd="frames-insert">${t('Insert Frame')}</button>
<button class="fm-fr-txt" type="button" data-cmd="frames-remove">${t('Remove Frame')}</button>
<button class="fm-fr-btn" type="button" data-cmd="add-track" title="${t('New Layer')}">${icon('plus', 15)}</button>
</div>
<div class="fm-fr-body">
<div class="fm-fr-names"><div class="fm-fr-names-head">${t('Layers')}</div><div class="fm-fr-rows"></div></div>
<div class="fm-fr-scroll"><div class="fm-fr-spacer"></div><canvas class="fm-fr-head"></canvas><canvas class="fm-fr-cells"></canvas></div>
</div>
</section>`);
    this.names = q(this.root, '.fm-fr-rows');
    this.scroller = q(this.root, '.fm-fr-scroll');
    this.spacer = q(this.root, '.fm-fr-spacer');
    this.head = q<HTMLCanvasElement>(this.root, '.fm-fr-head');
    this.body = q<HTMLCanvasElement>(this.root, '.fm-fr-cells');
    this.readout = q(this.root, '.fm-fr-readout');
    this.crumb = q(this.root, '.fm-fr-crumb');
    q(this.crumb, '[data-act="out"]').addEventListener('click', () => this.setScope(null));
    for (const ev of ['movie', 'selection', 'time', 'projects'] as const) engine.on(ev, () => this.schedule());
    this.scroller.addEventListener('scroll', () => { this.names.scrollTop = this.scroller.scrollTop; this.schedule(); }, { passive: true });
    this.names.addEventListener('wheel', (e) => { this.scroller.scrollTop += e.deltaY; e.preventDefault(); }, { passive: false });
    new ResizeObserver(() => this.schedule()).observe(this.scroller);
    this.head.addEventListener('pointerdown', (e) => this.scrubStart(e));
    this.body.addEventListener('pointerdown', (e) => this.cellDown(e));
    this.body.addEventListener('dblclick', (e) => {
      const inner = this.scope ? this.blockAt(e.clientX, e.clientY) : null;
      if (inner) { this.editInner?.(inner); return; }
      if (this.engine.selected.length) this.run('enter-content');
    });
    window.addEventListener('pointermove', (e) => this.move(e));
    window.addEventListener('pointerup', () => this.up());
    this.names.addEventListener('click', (e) => this.nameClick(e));
    this.names.addEventListener('dblclick', (e) => this.rename(e));
  }

  schedule(): void {
    if (this.queued || this.root.offsetParent === null) return;
    this.queued = requestAnimationFrame(() => { this.queued = 0; this.draw(); });
  }

  /** Shows the layers of group `id` (null: the movie's); the group's blocks are drawn at the movie frames they play at. */
  setScope(id: string | null): void {
    this.scope = id;
    this.engine.pick(null);
    this.schedule();
  }

  private scoped(): Content | null {
    const m = this.engine.movie;
    if (!m || !this.scope) return null;
    const c = findContent(m, this.scope);
    if (!c || c.kind !== 'group') { this.scope = null; return null; }
    return c;
  }

  /** Where the open group's own frame 0 sits in the movie. */
  private base(): number {
    return this.scoped()?.start ?? 0;
  }

  private tracks(): Track[] {
    return this.scoped()?.tracks ?? this.engine.movie?.tracks ?? [];
  }

  private blockAt(clientX: number, clientY: number): Content | null {
    const f = this.frameAt(clientX) - this.base();
    const track = this.tracks()[this.rowAt(clientY)];
    return track?.content.find((x) => f >= x.start && f <= blockEnd(x)) ?? null;
  }

  private frameAt(clientX: number): number {
    const r = this.body.getBoundingClientRect();
    const m = this.engine.movie;
    const f = Math.floor((clientX - r.left + this.scroller.scrollLeft) / CELL);
    return Math.max(0, Math.min((m?.duration ?? 1) - 1, f));
  }

  private rowAt(clientY: number): number {
    const r = this.body.getBoundingClientRect();
    return Math.floor((clientY - r.top + this.scroller.scrollTop) / ROW);
  }

  private scrubStart(e: PointerEvent): void {
    if (!this.engine.movie) return;
    this.scrubbing = true;
    this.engine.stop();
    this.engine.seek(this.scrubFrame(e.clientX));
  }

  private scrubFrame(clientX: number): number {
    const lo = Math.ceil(this.scroller.scrollLeft / CELL);
    const hi = Math.max(lo, Math.floor((this.scroller.scrollLeft + this.scroller.clientWidth) / CELL) - 1);
    return Math.max(lo, Math.min(hi, this.frameAt(clientX)));
  }

  private cellDown(e: PointerEvent): void {
    const m = this.engine.movie;
    if (!m) return;
    const f = this.frameAt(e.clientX);
    const track = this.tracks()[this.rowAt(e.clientY)];
    this.engine.stop();
    this.engine.seek(f);
    if (this.scope) { this.engine.pick(this.blockAt(e.clientX, e.clientY)?.id ?? null); return; }
    if (!track) { this.engine.select([]); return; }
    const c = track.content.find((x) => f >= x.start && f <= blockEnd(x));
    if (!c) { this.engine.select([], track.id); return; }
    if (e.shiftKey) this.engine.toggleSelect(c.id);
    else if (!this.engine.selected.some((s) => s.id === c.id)) this.engine.select([c.id], track.id);
    if (!track.locked) this.drag = { id: c.id, from: f, moved: 0, pointer: e.pointerId };
  }

  private move(e: PointerEvent): void {
    if (this.scrubbing) { this.scrubAt(e.clientX); return; }
    const d = this.drag;
    if (!d || e.pointerId !== d.pointer) return;
    const delta = this.frameAt(e.clientX) - d.from - d.moved;
    if (!delta) return;
    const ids = this.engine.selected.map((c) => c.id);
    if (this.engine.run('Move in Time', (mv) => ops.moveContent(mv, ids, delta, 0), `frames-move-${d.id}`)) d.moved += delta;
  }

  private up(): void {
    if (this.drag?.moved) this.engine.endGesture();
    this.drag = null;
    this.scrubbing = false;
    if (this.edgeLoop) cancelAnimationFrame(this.edgeLoop);
    this.edgeLoop = 0;
  }

  /** A Playhead drag on the frame numbers: held to the visible cells, and past either side of the grid it scrolls
   *  that way, faster the further out, until the first or last frame shows. */
  private scrubAt(clientX: number): void {
    this.edgeX = clientX;
    this.engine.seek(this.scrubFrame(clientX));
    const r = this.scroller.getBoundingClientRect();
    if (!this.edgeLoop && (clientX < r.left || clientX > r.left + this.scroller.clientWidth)) this.edgeLoop = requestAnimationFrame(this.edgeStep);
  }

  private edgeX = 0;
  private edgeLoop = 0;
  private readonly edgeStep = (): void => {
    this.edgeLoop = 0;
    if (!this.scrubbing) return;
    const r = this.scroller.getBoundingClientRect(), right = r.left + this.scroller.clientWidth;
    const over = this.edgeX < r.left ? this.edgeX - r.left : this.edgeX > right ? this.edgeX - right : 0;
    if (!over) return;
    const before = this.scroller.scrollLeft;
    this.scroller.scrollLeft = before + Math.sign(over) * Math.min(EDGE_MAX, EDGE_MIN + Math.abs(over) * EDGE_GAIN);
    if (this.scroller.scrollLeft === before) return;
    this.engine.seek(this.scrubFrame(this.edgeX));
    this.edgeLoop = requestAnimationFrame(this.edgeStep);
  };

  private nameClick(e: MouseEvent): void {
    const row = (e.target as HTMLElement).closest<HTMLElement>('.fm-fr-row');
    const id = row?.dataset.track;
    const track = this.tracks().find((x) => x.id === id);
    if (!track || this.scope) return;
    const what =(e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (what === 'eye') this.engine.run(track.hidden ? 'Show Layer' : 'Hide Layer', (m) => ops.setTrackHidden(m, track.id, !track.hidden));
    else if (what === 'lock') this.engine.run(track.locked ? 'Unlock Layer' : 'Lock Layer', (m) => setTrackLocked(m, track.id, !track.locked));
    else this.engine.select([], track.id);
  }

  private rename(e: MouseEvent): void {
    const id = (e.target as HTMLElement).closest<HTMLElement>('.fm-fr-row')?.dataset.track;
    const track = this.tracks().find((x) => x.id === id);
    if (!track || this.scope || (e.target as HTMLElement).closest('[data-act]')) return;
    void promptName(t('Rename Layer'), track.name).then((name) => { if (name) this.engine.run('Rename Layer', (m) => ops.renameTrack(m, track.id, name)); });
  }

  /** One name row per track, reused by id; only what changed is written. */
  private patchNames(m: Movie): void {
    const seen = new Set<string>();
    const current = this.engine.selection.track;
    let prev: HTMLElement | null = null;
    for (const track of this.tracks()) {
      seen.add(track.id);
      let row = this.rows.get(track.id);
      if (!row) {
        row = el(`<div class="fm-fr-row" data-track="${track.id}"><button class="fm-fr-ic" type="button" data-act="eye"></button><button class="fm-fr-ic" type="button" data-act="lock"></button><span class="fm-fr-name"></span></div>`);
        this.rows.set(track.id, row);
      }
      const want: ChildNode | null = prev ? prev.nextSibling : this.names.firstChild;
      if (want !== row) this.names.insertBefore(row, want);
      prev = row;
      setText(q(row, '.fm-fr-name'), track.name);
      const eye = q<HTMLButtonElement>(row, '[data-act="eye"]');
      const lock = q<HTMLButtonElement>(row, '[data-act="lock"]');
      const eyeState = track.hidden ? 'off' : 'on';
      if (eye.dataset.state !== eyeState) { eye.dataset.state = eyeState; eye.innerHTML = icon(track.hidden ? 'eyeOff' : 'eye', 13); }
      const lockState = track.locked ? 'on' : 'off';
      if (lock.dataset.state !== lockState) { lock.dataset.state = lockState; lock.innerHTML = icon(track.locked ? 'lock' : 'unlock', 13); }
      setTitle(eye, t(track.hidden ? 'Show Layer' : 'Hide Layer'));
      setTitle(lock, t(track.locked ? 'Unlock Layer' : 'Lock Layer'));
      row.classList.toggle('is-current', track.id === current);
      row.classList.toggle('is-hidden', !!track.hidden);
    }
    for (const [id, row] of this.rows) if (!seen.has(id)) { row.remove(); this.rows.delete(id); }
  }

  private size(canvas: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D {
    const dpr = window.devicePixelRatio || 1;
    const pw = Math.max(1, Math.round(w * dpr)), ph = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; canvas.style.width = `${w}px`; canvas.style.height = `${h}px`; }
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  private draw(): void {
    const m = this.engine.movie;
    if (!m) return;
    this.patchNames(m);
    const open = this.scoped();
    const rows = this.tracks(), off = open?.start ?? 0;
    setHidden(this.crumb, !open);
    if (open) setText(q(this.crumb, '.fm-fr-scope'), open.name);
    this.root.classList.toggle('is-scoped', !!open);
    setText(this.readout, `${timecode(this.engine.frame, m.fps)} · ${this.engine.frame + 1} / ${m.duration} · ${m.fps} ${t('fps')}`);
    const cs = getComputedStyle(this.root);
    const col = (name: string): string => cs.getPropertyValue(name).trim() || '#888';
    const ink = col('--text-primary'), muted = col('--text-muted'), line = col('--border-color'), accent = col('--accent-color'), lane = col('--bg-tertiary'), alt = col('--bg-secondary'), red = col('--danger');
    const width = m.duration * CELL;
    const height = Math.max(rows.length * ROW, 1);
    const sw = `${width}px`, sh = `${height + HEAD}px`;
    if (this.spacer.style.width !== sw) this.spacer.style.width = sw;
    if (this.spacer.style.height !== sh) this.spacer.style.height = sh;
    const vw = this.scroller.clientWidth, vh = Math.max(0, this.scroller.clientHeight - HEAD);
    const x0 = this.scroller.scrollLeft, y0 = this.scroller.scrollTop;
    const first = Math.floor(x0 / CELL), lastVis = Math.min(m.duration - 1, Math.ceil((x0 + vw) / CELL));
    const step = m.fps >= 20 ? 5 : 4;

    const h = this.size(this.head, vw, HEAD);
    h.clearRect(0, 0, vw, HEAD);
    h.fillStyle = alt; h.fillRect(0, 0, vw, HEAD);
    h.font = `10px ${cs.fontFamily}`; h.textBaseline = 'middle';
    for (let f = first; f <= lastVis; f++) {
      const x = f * CELL - x0;
      const major = (f + 1) % step === 0 || f === 0;
      h.fillStyle = major ? muted : line;
      h.fillRect(Math.round(x + CELL - 1), major ? 14 : 17, 1, major ? HEAD - 14 : HEAD - 17);
      if (major) { h.fillStyle = muted; h.textAlign = 'center'; h.fillText(String(f + 1), x + CELL / 2, 8); h.textAlign = 'start'; }
    }
    const px = this.engine.frame * CELL - x0;
    h.fillStyle = red; h.globalAlpha = 0.35; h.fillRect(px, 0, CELL, HEAD); h.globalAlpha = 1;
    h.fillStyle = red; h.fillRect(px + CELL / 2 - 0.5, 0, 1, HEAD);

    const b = this.size(this.body, vw, vh);
    b.clearRect(0, 0, vw, vh);
    const firstRow = Math.floor(y0 / ROW), lastRow = Math.min(rows.length - 1, Math.ceil((y0 + vh) / ROW));
    const picked = new Set(open ? (groupCtx.picked ? [groupCtx.picked] : []) : this.engine.selection.content);
    for (let r = firstRow; r <= lastRow; r++) {
      const track = rows[r];
      const y = r * ROW - y0;
      b.globalAlpha = track.hidden ? 0.45 : 1;
      for (let f = first; f <= lastVis; f++) {
        const x = f * CELL - x0;
        b.fillStyle = (f + 1) % step === 0 ? lane : alt;
        b.fillRect(x, y, CELL - 1, ROW - 1);
      }
      for (const raw of track.content) {
        const c = off ? { ...raw, start: raw.start + off } : raw;
        const last = blockEnd(c);
        if (last < first || c.start > lastVis) continue;
        const sx = c.start * CELL - x0, ex = (last + 1) * CELL - x0;
        const sel = picked.has(c.id);
        const keyed = c.keys.length > 0;
        b.fillStyle = sel ? accent : keyed ? accent : ink;
        b.globalAlpha = (track.hidden ? 0.45 : 1) * (sel ? 0.55 : keyed ? 0.22 : 0.14);
        b.fillRect(sx, y + 1, ex - sx - 1, ROW - 3);
        b.globalAlpha = track.hidden ? 0.45 : 1;
        b.fillStyle = ink;
        b.fillRect(ex - 1 - CELL / 2 - 2, y + ROW / 2 - 4, 4, 8);
        const marks = blockMarks(c, last);
        for (const mk of marks) {
          if (mk.frame < first || mk.frame > lastVis) continue;
          const cx = mk.frame * CELL - x0 + CELL / 2, cy = y + ROW / 2;
          b.beginPath(); b.arc(cx, cy, 3.2, 0, Math.PI * 2);
          if (mk.blank) { b.strokeStyle = ink; b.lineWidth = 1.2; b.stroke(); } else { b.fillStyle = ink; b.fill(); }
        }
        // the name sits in the first stretch without a mark, as a label does, when it has room
        const nextMark = marks.find((mk) => mk.frame > c.start)?.frame ?? last;
        const room = (nextMark - c.start) * CELL - CELL;
        if (room > 56) {
          b.fillStyle = ink; b.font = `10px ${cs.fontFamily}`; b.textBaseline = 'middle';
          b.save(); b.beginPath(); b.rect(sx + CELL, y, room, ROW); b.clip();
          b.fillText(c.name, Math.max(sx, 0) + CELL + 4, y + ROW / 2);
          b.restore();
        }
      }
    }
    b.globalAlpha = 1;
    b.fillStyle = red; b.fillRect(px + CELL / 2 - 0.5, 0, 1, vh);
    if (this.engine.playing && (px < 0 || px > vw - CELL)) this.scroller.scrollLeft = Math.max(0, this.engine.frame * CELL - vw / 3);
  }
}
