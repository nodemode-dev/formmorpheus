import type { Engine } from '../engine/engine';
import * as ops from '../engine/ops';
import { setTrackLocked } from '../engine/lock-ops';
import { kindSpec, laneFrames } from '../engine/keys';
import { moveKey } from '../engine/key-ops';
import type { Content, KeyKind, Mode, Movie, Track } from '../engine/types';
import { timecode } from '../engine/time';
import { isBlankFrame, vecStarts } from '../engine/vector';
import { findContent } from '../engine/transform';
import { groupCtx } from '../engine/group-ctx';
import { el, q, setClass, setHidden, setText, setTitle } from './dom';
import { promptName } from './dialogs';
import { formatKeys } from './commands';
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

const blockEnd = (c: Content): number => c.start + c.duration - 1;

/** One drawing on screen: movie frames `from` to `to` (inclusive), its number in the block (1 up) and whether it is empty. */
export interface Exposure { from: number; to: number; n: number; blank: boolean }

/** The drawings of a Vector drawing or a Flipbook (its first visible row, looping) in movie frames, each as its own exposure. */
export function exposures(c: Content, last: number): Exposure[] {
  const out: Exposure[] = [];
  const stop = Math.min(last, blockEnd(c));
  if (c.kind === 'vector' && c.vec && c.vec.frames.length) {
    const starts = vecStarts(c.vec);
    c.vec.frames.forEach((f, i) => {
      const from = Math.max(c.start, c.start + starts[i] - c.offset);
      const to = i === c.vec!.frames.length - 1 ? blockEnd(c) : c.start + starts[i + 1] - c.offset - 1;
      if (to >= c.start && from <= stop) out.push({ from, to: Math.min(to, blockEnd(c)), n: i + 1, blank: isBlankFrame(f) });
    });
  } else if (c.kind === 'flipbook') {
    const row = c.flip.find((r) => !r.hidden) ?? c.flip[0];
    if (!row?.frames.length) return out;
    for (let at = c.start, i = 0; at <= stop && i < 5000; i++) {
      const k = i % row.frames.length, f = row.frames[k];
      const to = Math.min(blockEnd(c), at + Math.max(1, f.hold) - 1);
      out.push({ from: at, to, n: k + 1, blank: !f.layers.some((l) => l.pixels) });
      at = to + 1;
    }
  }
  return out;
}

/** A row of the grid: a layer, or one of its key channels when the layer is opened. */
type Line = { kind: 'track'; track: Track } | { kind: 'lane'; track: Track; lane: KeyKind };

/** What the grid asks of the Frames interface: the right-click menus of a layer and of a key. */
export interface FrameGridHooks {
  layerMenu(trackId: string, x: number, y: number): void;
  keyMenu(key: { id: string; kind: KeyKind; frame: number }, x: number, y: number): void;
}

/** Half the width of a key diamond, in CSS pixels. */
const KEY_R = 4.5;

/**
 * The Frames interface's timeline: one row per track (layer), one column per frame. A block shows as a span of filled
 * cells with a diamond at each key and a bar at its last frame; a Vector drawing or a Flipbook shows each drawing as
 * its own exposure (numbered, hollow when empty). A layer with keys opens into one channel row per lane, whose key
 * diamonds can be dragged in time or right-clicked. Clicking a cell moves the Playhead there and picks the block
 * under it; clicking a layer's name picks its block at the Playhead; dragging a picked block moves it in time; the
 * ruler scrubs. Rows read the same tracks as the Dream Timeline, top to bottom.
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
  hooks: FrameGridHooks | null = null;
  /** Layers opened into their key channels. */
  private readonly open = new Set<string>();
  /** The key last pressed in a channel row (block id, lane, its frame in the block), drawn picked; Delete removes it. */
  private keySel: { id: string; kind: KeyKind; frame: number } | null = null;
  private keyDrag: { id: string; kind: KeyKind; from: number; cur: number; pointer: number } | null = null;
  /** The grid had the last press, so Delete means the picked key, not the picked block. */
  private armed = false;
  private readonly modes: HTMLElement;

  constructor(private readonly engine: Engine, private readonly run: (id: string) => void, private readonly can: (id: string) => boolean = () => true) {
    this.root = el(`<section class="fm-fr-grid" aria-label="${t('Frames')}">
<div class="fm-fr-bar">
<div class="fm-fr-transport">
<button class="fm-fr-btn" type="button" data-cmd="prev-frame" title="${t('Previous Frame')}">${icon('chevronLeft', 15)}</button>
<button class="fm-fr-btn fm-fr-play" type="button" data-cmd="play" title="${t('Play')}">${icon('play', 15)}</button>
<button class="fm-fr-btn" type="button" data-cmd="next-frame" title="${t('Next Frame')}">${icon('chevronRight', 15)}</button>
</div>
<div class="fm-fr-modes" role="tablist" aria-label="${t('Mode')}">
<button class="fm-fr-mode" type="button" role="tab" data-mode="compose" title="${t('Compose: drag blocks in time and arrange the Stage; nothing is keyed')} (${formatKeys('Mod+1')})">${icon('compose', 14)}<span>${t('Compose')}</span></button>
<button class="fm-fr-mode" type="button" role="tab" data-mode="perform" title="${t('Perform: what you drag on the Stage while playing is recorded as keys')} (${formatKeys('Mod+2')})">${icon('perform', 14)}<span>${t('Perform')}</span></button>
<button class="fm-fr-mode" type="button" role="tab" data-mode="keyframe" title="${t('Keyframe: what you change on the Stage sets a key at the Playhead')} (${formatKeys('Mod+3')})">${icon('keyframe', 14)}<span>${t('Keyframe')}</span></button>
</div>
<span class="fm-fr-readout"></span>
<span class="fm-fr-crumb" hidden><button class="fm-fr-txt" type="button" data-act="out">${icon('chevronLeft', 13)}${t('Movie')}</button><span class="fm-fr-scope"></span></span>
<span class="fm-fr-gap"></span>
<button class="fm-fr-txt" type="button" data-run="frames-key" title="${t('Sets a key at the Playhead for the picked block (place, size, turn and its other lanes); a Vector drawing gets a new drawing copied from the one showing.')} (F6)">${t('Insert Keyframe')}</button>
<button class="fm-fr-txt" type="button" data-run="frames-blank" title="${t('Starts an empty drawing at the Playhead in the picked Vector drawing or Flipbook.')} (F7)">${t('Blank Keyframe')}</button>
<button class="fm-fr-txt" type="button" data-run="frames-insert" title="${t('Adds a frame at the Playhead: the drawing there holds one frame longer, and the keys and blocks after it move one frame later.')} (F5)">${t('Insert Frame')}</button>
<button class="fm-fr-txt" type="button" data-run="frames-remove" title="${t('Takes the frame at the Playhead out: the keys and blocks after it move one frame earlier.')} (${formatKeys('Shift+F5')})">${t('Remove Frame')}</button>
<button class="fm-fr-btn" type="button" data-cmd="add-track" title="${t('New Layer')}">${icon('plus', 15)}</button>
<button class="fm-fr-btn" type="button" data-run="frames-delete-layer" title="${t('Delete Layer')}">${icon('delete', 15)}</button>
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
    this.modes = q(this.root, '.fm-fr-modes');
    q(this.root, '.fm-fr-bar').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-mode],[data-run]');
      if (!b || b.disabled) return;
      if (b.dataset.mode) this.engine.setMode(b.dataset.mode as Mode);
      else if (b.dataset.run) this.run(b.dataset.run);
    });
    for (const ev of ['movie', 'selection', 'time', 'projects', 'mode'] as const) engine.on(ev, () => this.schedule());
    this.body.addEventListener('contextmenu', (e) => this.cellMenu(e));
    this.names.addEventListener('contextmenu', (e) => {
      const id = (e.target as HTMLElement).closest<HTMLElement>('.fm-fr-row')?.dataset.track;
      if (!id || this.scope || !this.hooks) return;
      e.preventDefault();
      this.hooks.layerMenu(id, e.clientX, e.clientY);
    });
    // Delete after a press in the grid takes out the picked key; the window's own Delete would take the picked block
    window.addEventListener('pointerdown', (e) => { this.armed = this.root.contains(e.target as Node); }, true);
    window.addEventListener('keydown', (e) => {
      if (!this.armed || !this.keySel || (e.key !== 'Delete' && e.key !== 'Backspace') || this.root.offsetParent === null) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      e.stopPropagation();
      this.run('frames-delete-key');
    }, true);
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

  /** The lanes the blocks of a layer have, in the order of their first block that has each. */
  private laneKinds(track: Track): KeyKind[] {
    const out: KeyKind[] = [];
    for (const c of track.content) for (const l of c.keys) if (!out.includes(l.kind) && laneFrames(l).length) out.push(l.kind);
    return out;
  }

  /** The grid's rows: each layer, and under an opened one its key channels (the movie's layers only). */
  private lines(): Line[] {
    const out: Line[] = [];
    for (const track of this.tracks()) {
      out.push({ kind: 'track', track });
      if (!this.scope && this.open.has(track.id)) for (const lane of this.laneKinds(track)) out.push({ kind: 'lane', track, lane });
    }
    return out;
  }

  /** The key the grid has picked, or null. */
  get pickedKey(): { id: string; kind: KeyKind; frame: number } | null { return this.keySel; }

  clearKey(): void { this.keySel = null; this.schedule(); }

  isOpen(trackId: string): boolean { return this.open.has(trackId); }

  /** Opens or closes a layer's key channels. */
  toggleOpen(trackId: string): void {
    if (this.open.has(trackId)) this.open.delete(trackId); else this.open.add(trackId);
    this.schedule();
  }

  private blockAt(clientX: number, clientY: number): Content | null {
    const f = this.frameAt(clientX) - this.base();
    const track = this.lines()[this.rowAt(clientY)]?.track;
    return track?.content.find((x) => f >= x.start && f <= blockEnd(x)) ?? null;
  }

  /** The key diamond of a channel row under the pointer: its block, lane and frame in the block. */
  private keyAt(line: Line | undefined, clientX: number): { c: Content; kind: KeyKind; frame: number } | null {
    if (!line || line.kind !== 'lane') return null;
    const r = this.body.getBoundingClientRect();
    const x = clientX - r.left + this.scroller.scrollLeft;
    let best: { c: Content; kind: KeyKind; frame: number } | null = null, bestD = KEY_R + 3;
    for (const c of line.track.content) {
      const lane = c.keys.find((l) => l.kind === line.lane);
      if (!lane) continue;
      for (const f of laneFrames(lane)) {
        const d = Math.abs((c.start + f) * CELL + CELL / 2 - x);
        if (d < bestD) { bestD = d; best = { c, kind: line.lane, frame: f }; }
      }
    }
    return best;
  }

  private cellMenu(e: MouseEvent): void {
    if (this.scope || !this.hooks) return;
    e.preventDefault();
    const line = this.lines()[this.rowAt(e.clientY)];
    if (!line) return;
    const key = this.keyAt(line, e.clientX);
    if (key) {
      this.keySel = { id: key.c.id, kind: key.kind, frame: key.frame };
      this.engine.select([key.c.id], line.track.id);
      this.engine.seek(key.c.start + key.frame);
      this.schedule();
      this.hooks.keyMenu(this.keySel, e.clientX, e.clientY);
      return;
    }
    const f = this.frameAt(e.clientX);
    const c = line.track.content.find((x) => f >= x.start && f <= blockEnd(x));
    if (c) this.engine.select([c.id], line.track.id);
    else this.engine.select([], line.track.id);
    this.hooks.layerMenu(line.track.id, e.clientX, e.clientY);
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
    if (e.button !== 0) return;
    const f = this.frameAt(e.clientX);
    const line = this.lines()[this.rowAt(e.clientY)];
    const track = line?.track;
    this.engine.stop();
    this.keySel = null;
    const key = this.scope ? null : this.keyAt(line, e.clientX);
    if (key && track) {
      // a key in a channel row: pick it and its block, go to it, and drag it along its block in time
      this.keySel = { id: key.c.id, kind: key.kind, frame: key.frame };
      this.engine.select([key.c.id], track.id);
      this.engine.seek(key.c.start + key.frame);
      if (!track.locked) this.keyDrag = { id: key.c.id, kind: key.kind, from: key.frame, cur: key.frame, pointer: e.pointerId };
      this.schedule();
      return;
    }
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
    const k = this.keyDrag;
    if (k && e.pointerId === k.pointer) {
      const c = this.engine.movie?.tracks.flatMap((x) => x.content).find((x) => x.id === k.id);
      if (!c) return;
      const to = Math.max(0, Math.min(c.duration - 1, this.frameAt(e.clientX) - c.start));
      // a key does not pass over another key of its lane (it would replace it)
      const lane = c.keys.find((l) => l.kind === k.kind);
      if (to === k.cur || (lane && laneFrames(lane).includes(to))) return;
      const from = k.cur;
      if (this.engine.run('Move Key', (mv) => ops.updateContent(mv, k.id, (cc) => moveKey(cc, k.kind, from, to)), `frames-key-${k.id}`)) {
        k.cur = to;
        this.keySel = { id: k.id, kind: k.kind, frame: to };
        this.engine.seek(c.start + to);
      }
      return;
    }
    const d = this.drag;
    if (!d || e.pointerId !== d.pointer) return;
    const delta = this.frameAt(e.clientX) - d.from - d.moved;
    if (!delta) return;
    const ids = this.engine.selected.map((c) => c.id);
    if (this.engine.run('Move in Time', (mv) => ops.moveContent(mv, ids, delta, 0), `frames-move-${d.id}`)) d.moved += delta;
  }

  private up(): void {
    if (this.drag?.moved) this.engine.endGesture();
    if (this.keyDrag && this.keyDrag.cur !== this.keyDrag.from) this.engine.endGesture();
    this.keyDrag = null;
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
    else if (what === 'fold') this.toggleOpen(track.id);
    else {
      // the layer and what is on it are one choice: its block at the Playhead (else its first) is picked with it
      const f = this.engine.frame;
      const c = track.content.find((x) => f >= x.start && f <= blockEnd(x)) ?? track.content[0];
      this.keySel = null;
      this.engine.select(c ? [c.id] : [], track.id);
    }
  }

  private rename(e: MouseEvent): void {
    const id = (e.target as HTMLElement).closest<HTMLElement>('.fm-fr-row')?.dataset.track;
    const track = this.tracks().find((x) => x.id === id);
    if (!track || this.scope || (e.target as HTMLElement).closest('[data-act]')) return;
    void promptName(t('Rename Layer'), track.name).then((name) => { if (name) this.engine.run('Rename Layer', (m) => ops.renameTrack(m, track.id, name)); });
  }

  /** One name row per layer and per opened key channel, reused by id; only what changed is written. */
  private patchNames(m: Movie, lines: Line[]): void {
    const seen = new Set<string>();
    const current = this.engine.selection.track;
    let prev: HTMLElement | null = null;
    for (const line of lines) {
      const track = line.track;
      const key = line.kind === 'lane' ? `${track.id}:${line.lane}` : track.id;
      seen.add(key);
      let row = this.rows.get(key);
      if (!row) {
        row = line.kind === 'lane'
          ? el(`<div class="fm-fr-row is-lane" data-track="${track.id}"><span class="fm-fr-diamond" aria-hidden="true"></span><span class="fm-fr-name"></span></div>`)
          : el(`<div class="fm-fr-row" data-track="${track.id}"><button class="fm-fr-ic fm-fr-fold" type="button" data-act="fold"></button><button class="fm-fr-ic" type="button" data-act="eye"></button><button class="fm-fr-ic" type="button" data-act="lock"></button><span class="fm-fr-name"></span></div>`);
        this.rows.set(key, row);
      }
      const want: ChildNode | null = prev ? prev.nextSibling : this.names.firstChild;
      if (want !== row) this.names.insertBefore(row, want);
      prev = row;
      if (line.kind === 'lane') {
        setText(q(row, '.fm-fr-name'), t(kindSpec(line.lane).label));
        row.classList.toggle('is-current', track.id === current);
        continue;
      }
      const fold = q<HTMLButtonElement>(row, '[data-act="fold"]');
      const keyed = !this.scope && this.laneKinds(track).length > 0;
      const foldState = !keyed ? 'none' : this.open.has(track.id) ? 'open' : 'shut';
      if (fold.dataset.state !== foldState) {
        fold.dataset.state = foldState;
        fold.innerHTML = foldState === 'none' ? '' : icon(foldState === 'open' ? 'chevronDown' : 'chevronRight', 12);
        fold.disabled = foldState === 'none';
      }
      setTitle(fold, keyed ? t(this.open.has(track.id) ? 'Hide key channels' : 'Show key channels') : '');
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

  /** The mode tabs follow the engine's mode; the frame buttons are on only while their command can run. */
  private patchBar(): void {
    for (const b of Array.from(this.modes.querySelectorAll<HTMLButtonElement>('[data-mode]'))) {
      const on = b.dataset.mode === this.engine.mode;
      setClass(b, 'is-on', on);
      if (b.getAttribute('aria-selected') !== String(on)) b.setAttribute('aria-selected', String(on));
    }
    for (const b of Array.from(this.root.querySelectorAll<HTMLButtonElement>('.fm-fr-bar [data-run]'))) {
      const off = !this.can(b.dataset.run ?? '');
      if (b.disabled !== off) b.disabled = off;
    }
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
    const open = this.scoped();
    const rows = this.lines(), off = open?.start ?? 0;
    this.patchNames(m, rows);
    this.patchBar();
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
    const diamond = (cx: number, cy: number, r: number, fill: string, hollow = false): void => {
      b.beginPath(); b.moveTo(cx, cy - r); b.lineTo(cx + r, cy); b.lineTo(cx, cy + r); b.lineTo(cx - r, cy); b.closePath();
      if (hollow) { b.strokeStyle = fill; b.lineWidth = 1.2; b.stroke(); } else { b.fillStyle = fill; b.fill(); }
    };
    b.font = `10px ${cs.fontFamily}`; b.textBaseline = 'middle';
    for (let r = firstRow; r <= lastRow; r++) {
      const row = rows[r], track = row.track;
      const y = r * ROW - y0;
      b.globalAlpha = track.hidden ? 0.45 : 1;
      for (let f = first; f <= lastVis; f++) {
        const x = f * CELL - x0;
        b.fillStyle = row.kind === 'lane' ? lane : (f + 1) % step === 0 ? lane : alt;
        b.fillRect(x, y, CELL - 1, ROW - 1);
      }
      if (row.kind === 'lane') {
        // a channel row: each block's keys of this lane, joined by a line where the value moves between them
        for (const c of track.content) {
          const kl = c.keys.find((l) => l.kind === row.lane);
          if (!kl) continue;
          const frames = laneFrames(kl).filter((f) => f >= 0 && f < c.duration);
          if (!frames.length) continue;
          const cy = y + ROW / 2;
          const xs = frames.map((f) => (c.start + f) * CELL - x0 + CELL / 2);
          b.fillStyle = picked.has(c.id) ? accent : muted;
          b.globalAlpha = (track.hidden ? 0.45 : 1) * 0.6;
          if (xs.length > 1) b.fillRect(xs[0], cy - 0.5, xs[xs.length - 1] - xs[0], 1);
          b.globalAlpha = track.hidden ? 0.45 : 1;
          frames.forEach((f, i) => {
            if (c.start + f < first - 1 || c.start + f > lastVis + 1) return;
            const on = this.keySel?.id === c.id && this.keySel.kind === row.lane && this.keySel.frame === f;
            diamond(xs[i], cy, on ? KEY_R + 1 : KEY_R, on ? accent : picked.has(c.id) ? ink : muted);
          });
        }
        continue;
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
        const base = track.hidden ? 0.45 : 1;
        b.globalAlpha = base;
        const cy = y + ROW / 2;
        const keyFrames = [...new Set(c.keys.flatMap((l) => laneFrames(l)).map((f) => c.start + f))].filter((f) => f >= c.start && f <= last).sort((a, b2) => a - b2);
        const ex2 = exposures(c, lastVis);
        let nextMark = last;
        if (ex2.length) {
          // frame by frame: each drawing is its own exposure, edged, shaded every other one, numbered when it has room
          for (const xp of ex2) {
            if (xp.to < first || xp.from > lastVis) continue;
            const x1 = xp.from * CELL - x0, x2 = (xp.to + 1) * CELL - x0;
            if (xp.n % 2 === 0) { b.fillStyle = ink; b.globalAlpha = base * 0.08; b.fillRect(x1, y + 1, x2 - x1 - 1, ROW - 3); b.globalAlpha = base; }
            b.fillStyle = ink; b.globalAlpha = base * 0.55; b.fillRect(x1, y + 1, 1, ROW - 3); b.globalAlpha = base;
            b.beginPath(); b.arc(x1 + CELL / 2, cy, 3.2, 0, Math.PI * 2);
            if (xp.blank) { b.strokeStyle = ink; b.lineWidth = 1.2; b.stroke(); } else { b.fillStyle = ink; b.fill(); }
            if (x2 - x1 >= CELL * 3) { b.fillStyle = muted; b.fillText(String(xp.n), x1 + CELL + 2, cy); }
          }
          nextMark = c.start;
          // keys of a drawing block sit under its exposures
          for (const f of keyFrames) if (f >= first && f <= lastVis) diamond(f * CELL - x0 + CELL / 2, y + ROW - 6, 3, accent);
        } else {
          if (!keyFrames.includes(c.start) && c.start >= first) { b.beginPath(); b.arc(c.start * CELL - x0 + CELL / 2, cy, 3.2, 0, Math.PI * 2); b.fillStyle = ink; b.fill(); }
          for (const f of keyFrames) if (f >= first - 1 && f <= lastVis + 1) diamond(f * CELL - x0 + CELL / 2, cy, KEY_R, ink);
          nextMark = keyFrames.find((f) => f > c.start) ?? last;
        }
        b.fillStyle = ink;
        b.fillRect(ex - 1 - CELL / 2 - 2, cy - 4, 4, 8);
        // the name sits in the first stretch without a mark, as a label does, when it has room
        const room = (nextMark - c.start) * CELL - CELL;
        if (room > 56) {
          b.fillStyle = ink;
          b.save(); b.beginPath(); b.rect(sx + CELL, y, room, ROW); b.clip();
          b.fillText(c.name, Math.max(sx, 0) + CELL + 4, cy);
          b.restore();
        }
      }
    }
    b.globalAlpha = 1;
    b.fillStyle = red; b.fillRect(px + CELL / 2 - 0.5, 0, 1, vh);
    if (this.engine.playing && (px < 0 || px > vw - CELL)) this.scroller.scrollLeft = Math.max(0, this.engine.frame * CELL - vw / 3);
  }
}
