import type { Engine } from '../engine/engine';
import * as ops from '../engine/ops';
import { setTrackLocked } from '../engine/lock-ops';
import { channelSpec, easeCurve, evalLane, isBoilLane, isBoilStop, kindSpec, laneChannels, laneFrames, laneRank, shownOf } from '../engine/keys';
import { fitBase, isScaleChannel } from '../engine/fit-base';
import { layerPick } from './layer-pick';
import { kindOf } from '../engine/layer-ops';
import { KIND_LABEL } from './layers-tree';
import { followPick } from './follow-pick';
import { blockOfLayer } from '../engine/span';
import { holdsKey, keyEase, keyZero, liveKeys, moveKeysBy, tidyRefs, withoutKey, type KeyRef } from '../engine/key-select-ops';
import { KeyStretch } from './key-stretch';
import { openKeyField } from './key-inline';
import type { Content, KeyKind, LayerFolder, Mode, Movie, Track } from '../engine/types';
import { renameFolder } from '../engine/folder-ops';
import { folderFold, folderInk } from './folder-fold';
import { timecode } from '../engine/time';
import { isBlankDrawing, vecStarts } from '../engine/vector-doc';
import { findContent } from '../engine/transform';
import { layerName } from '../engine/character-ops';
import { groupCtx } from '../engine/group-ctx';
import { innerBase, moveInner, ownerGroup, trimInner } from '../engine/group-inner-ops';
import { retimeBlock } from '../engine/frame-ops';
import { el, isMac, q, setClass, setHidden, setText, setTitle } from './dom';
import { promptName } from './dialogs';
import { formatKeys } from './commands';
import { onLanguage, t } from './i18n';
import { icon } from './icons';
import { loopSpans } from '../engine/key-loops';
import { loopStart } from '@formai/vector/motion/keys';
import { drawLoop, FINGER_HIT, keyReach } from './key-lanes';
import { wheelAlong, wheelPixels } from './wheel-delta';
import { livePoints, movePointKeysBy, pointRows, samePoint, type PointKeyRef, type PointRow } from './frames-points';
import { tf } from './i18n-fill';
import { vectorHooks } from '../engine/vector-hooks';
import { channelsView, type ZoomAct } from './channels-view';
import { fitScale, framesInView, markStep, scaleFloor, zoomScroll } from '@formai/vector/motion/timescale';

/** Width of one frame cell, in CSS pixels (the canvas draws at the device ratio). Ctrl or Cmd and the wheel change it
 *  up to CELL_MAX and down to CELL_MIN, or further until the whole movie is in view; one Frames grid shows at a time,
 *  so the width is the module's. Below CELL_MIN a row is one strip with marks at the numbers, not a cell a frame. */
let CELL = 12;
const CELL_MIN = 4;
const CELL_MAX = 48;
/** Edge scroll during a Playhead drag past the grid: pixels per animation frame, at the edge and at most, and how much
 *  each pixel past the edge adds (the Dream timeline uses the same). */
const EDGE_MIN = 4;
const EDGE_MAX = 48;
const EDGE_GAIN = 0.25;
/** Height of one row, in CSS pixels: Alt and the wheel change it between ROW_MIN and ROW_MAX, as Ctrl changes CELL. */
let ROW = 26;
const ROW_MIN = 20;
const ROW_MAX = 64;
const HEAD = 22;

const blockEnd = (c: Content): number => c.start + c.duration - 1;

/** The group, at any depth, whose own layers include layer `id`. */
function groupOfTrack(tracks: Track[], id: string): Content | null {
  for (const t of tracks) for (const c of t.content) {
    if (c.kind !== 'group') continue;
    if (c.tracks.some((x) => x.id === id)) return c;
    const d = groupOfTrack(c.tracks, id);
    if (d) return d;
  }
  return null;
}

/** Channels hidden from the Timeline (they still animate), kept for the next start. */
const HIDDEN_STORE = 'formmorpheus.timeline.hiddenChannels';
export const hiddenLanes = new Set<KeyKind>(((): KeyKind[] => {
  try { const v = JSON.parse(localStorage.getItem(HIDDEN_STORE) ?? '[]') as unknown; return Array.isArray(v) ? v.filter((x): x is KeyKind => typeof x === 'string') : []; } catch { return []; }
})());
export function setLaneHidden(kind: KeyKind | null, hidden: boolean): void {
  if (kind === null) hiddenLanes.clear(); else if (hidden) hiddenLanes.add(kind); else hiddenLanes.delete(kind);
  try { localStorage.setItem(HIDDEN_STORE, JSON.stringify([...hiddenLanes])); } catch { /* not kept */ }
}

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
      if (to >= c.start && from <= stop) out.push({ from, to: Math.min(to, blockEnd(c)), n: i + 1, blank: isBlankDrawing(f) });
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

/**
 * A row of the grid: a layer's header, a block on a layer (a group, a character or a drawing with keys), or one key
 * channel of that block. The header is inert: it holds its blocks and takes drops, and keys never sit on it. A layer
 * inside a group sits under its group's row, indented by `depth`; `base` is the movie frame of its tracks' frame 0 and
 * `inner` says it is inside a group (its blocks are edited through the group).
 */
type Where = { depth: number; base: number; inner: boolean; fold?: LayerFolder };
type Line =
  | ({ kind: 'track'; track: Track } & Where)
  /** A layer folder's own row, above its layers; `track` is its first layer shown, so the code that reads a row's layer still has one. */
  | ({ kind: 'folder'; track: Track; folder: LayerFolder } & Where)
  | ({ kind: 'group'; track: Track; group: Content } & Where)
  /** A key channel. Where it has several values, `open` says whether each has its own row under it; such a row names its
   *  value in `channel` and `label`, and the blocks keyed in it are its `owners`. */
  | ({ kind: 'lane'; track: Track; lane: KeyKind; owner: Content; owners: Content[]; channel?: string; label?: string; open?: boolean } & Where)
  | ({ kind: 'points'; track: Track; owner: Content; row: PointRow } & Where);

type LaneLine = Extract<Line, { kind: 'lane' }>;

/** The frames of the keys a channel's row shows of one block: the whole keys, or on a value's own row that value's. */
const rowFrames = (c: Content, line: LaneLine): number[] => {
  const lane = c.keys.find((l) => l.kind === line.lane);
  return lane ? laneFrames(lane, line.channel) : [];
};

/** One key on a channel's row, as the pick names it. */
const rowKey = (c: Content, line: LaneLine, frame: number): KeyRef => ({ id: c.id, kind: line.lane, frame, ...(line.channel === undefined ? {} : { channel: line.channel }) });

/** The key that names a channel's row, and with it whether the row is open. */
const laneKey = (line: LaneLine): string => (line.owners.length > 1 || line.depth === 1 ? `c:${line.track.id}:${line.lane}` : `l:${line.owner.id}:${line.lane}`);

/** The icon of a block row in the layer tree, by what the block is. */
const BLOCK_ICON: Partial<Record<Content['kind'], string>> = { vector: 'penTool', flipbook: 'flipbook', image: 'image', video: 'film', shape: 'shape', text: 'typeTool' };

/** What the grid asks of the Frames interface: the right-click menus of a layer (with `inner` for one inside a group) and of a key. */
export interface FrameGridHooks {
  layerMenu(trackId: string, x: number, y: number, inner?: boolean): void;
  /** The menu of a layer's name: the layer's options first, as in the Layers panel. */
  nameMenu?(trackId: string, x: number, y: number, inner: boolean): void;
  keyMenu(key: { id: string; kind: KeyKind; frame: number }, x: number, y: number): void;
  /** A Library row dropped on a layer (null: on a new layer at the bottom) at frame `frame` of that layer, with the
   *  block under it (and its own frame) if any. */
  dropItem(drop: { item: string; track: string | null; frame: number; block: string | null; local: number; inner: boolean }): void;
  /** How many frames a dragged Library row would run once dropped, for its outline; null when not known. */
  dropLength?(raw: string): number | null;
  /** The right-click menu of a channel's name, or of one of its values (`channel`). */
  channelMenu?(kind: KeyKind, x: number, y: number, trackId?: string, channel?: string): void;
  /** The right-click menu of a point key on a Points row. */
  pointMenu?(key: PointKeyRef, x: number, y: number): void;
  /** A block dragged out of the grid onto the Library: saved there as a clip. */
  toLibrary(id: string): void;
}

/** The drag type of a Library row (its item id), dropped on the frame grid. */
export const LIB_DRAG = 'application/x-formmorpheus-lib';
/** The Library row being dragged right now: a drag's data can not be read until the drop, and the outline needs its length. */
export const libDrag: { raw: string | null } = { raw: null };

/** The easing buttons of the bar: the stored ease, its label, and the curve it draws (rising left to right). */
const EASE_BUTTONS: Array<[string, string, string]> = [
  ['linear', 'Linear', 'M2 12 L14 2'],
  ['out', 'Ease in', 'M2 12 C10 12 12 8 14 2'],
  ['in', 'Ease out', 'M2 12 C4 6 6 2 14 2'],
  ['inout', 'Ease in & out', 'M2 12 C9 12 7 2 14 2'],
  ['hold', 'Hold', 'M2 12 H12 V2 H14'],
];

/** Glyphs of the frame buttons, shown alone when the bar is too narrow for their words. */
const GLYPH = (body: string): string => `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const FRAME_GLYPH = {
  key: GLYPH('<path d="M6 2.5 9.5 6 6 9.5 2.5 6Z" fill="currentColor"/><path d="M12 9v5M9.5 11.5h5"/>'),
  unkey: GLYPH('<path d="M6 2.5 9.5 6 6 9.5 2.5 6Z" fill="currentColor"/><path d="M9.5 11.5h5"/>'),
  blank: GLYPH('<path d="M8 2.5 13.5 8 8 13.5 2.5 8Z"/>'),
  insert: GLYPH('<rect x="2" y="3" width="6" height="10" rx="1"/><path d="M12 5v6M9 8h6"/>'),
  remove: GLYPH('<rect x="2" y="3" width="6" height="10" rx="1"/><path d="M9 8h6"/>'),
};

/** Half the width of a key diamond, in CSS pixels. */
const KEY_R = 4.5;
/** How far inside a block's right edge a press takes the edge (to trim or retime) rather than the block, in CSS pixels. */
const EDGE_GRIP = 5;
/**
 * The Frames interface's timeline: one row per track (layer), one column per frame. A block shows as a span of filled
 * cells with a diamond at each key and a bar at its last frame; a Vector drawing or a Flipbook shows each drawing as
 * its own cel, with a square where it starts (outlined when empty). A layer's header is inert: it opens into a row per
 * group, character or keyed block on it, and a block's row opens into one channel row per lane, whose key diamonds can
 * be dragged in time or right-clicked, and for a group into its own layers, indented, as a tree. Clicking a cell moves the Playhead there and picks the block under it (a
 * block inside a group is picked through it, as on the Stage); clicking a layer's name picks its block at the
 * Playhead; dragging a picked block moves it in time; the ruler scrubs. Rows read the same tracks as the Dream
 * Timeline, top to bottom.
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
  private drag: { id: string; from: number; moved: number; pointer: number; inner: boolean } | null = null;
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
  private keys: KeyRef[] = [];
  /** A drag of the picked keys: where it started (a movie frame) and how far they have moved. */
  private keyDrag: { from: number; moved: number; pointer: number } | null = null;
  /** A drag of a block's right edge: its span (trim) or, with Alt, its timing (retime), from the block as it was. */
  private span: { id: string; from: number; orig: Content; retime: boolean; inner: boolean; pointer: number; done: boolean } | null = null;
  /** A lasso over the key channels: where it started and where the pointer is, in grid pixels. */
  private lasso: { x0: number; y0: number; x1: number; y1: number; pointer: number; add: KeyRef[]; addPts: PointKeyRef[]; flip: boolean; click: { frame: number; line: Line | null; shift: boolean } } | null = null;
  /** The key a Shift-click picks a range from: the last key clicked without Shift. */
  private keyAnchor: KeyRef | null = null;
  /** An Alt-drag of the first or last picked key, and the pointer doing it. */
  private stretch: { s: KeyStretch; pointer: number } | null = null;
  /** The grid had the last press, so Delete means the picked key, not the picked block. */
  private armed = false;
  /** The point keys picked on the Points rows; they are picked, moved and stretched with the lane keys. */
  private points: PointKeyRef[] = [];
  /** The point key a Shift-click picks a range from, when the last key clicked was a point key. */
  private pointAnchor: PointKeyRef | null = null;
  private readonly modes: HTMLElement;

  constructor(private readonly engine: Engine, private readonly run: (id: string) => void, private readonly can: (id: string) => boolean = () => true, private readonly isOn: (id: string) => boolean = () => false) {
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
<div class="fm-fr-ease" role="group" aria-label="${t('Easing')}">${EASE_BUTTONS.map(([ease, label, d]) => `<button class="fm-fr-btn" type="button" data-run="frames-key-${ease}" title="${t(label)}: ${t('the easing of the picked keys')}"><svg viewBox="0 0 16 14" width="16" height="14" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`).join('')}</div>
<span class="fm-fr-readout"></span>
<button class="fm-fr-btn" type="button" data-run="frames-all-layers" title="${t('All Layers: show every layer here, not only the active and pinned ones')}">${icon('layers', 15)}</button>
<span class="fm-fr-crumb" hidden><button class="fm-fr-txt" type="button" data-act="out">${icon('chevronLeft', 13)}${t('Movie')}</button><span class="fm-fr-scope"></span></span>
<span class="fm-fr-gap"></span>
<button class="fm-fr-btn" type="button" data-run="timeline-out" title="${t('Zoom Timeline Out')}">${icon('zoomOut', 15)}</button>
<button class="fm-fr-btn" type="button" data-run="timeline-in" title="${t('Zoom Timeline In')}">${icon('zoomIn', 15)}</button>
<button class="fm-fr-btn" type="button" data-run="timeline-fit" title="${t('Fit Timeline')}">${icon('fitView', 15)}</button>
<button class="fm-fr-btn" type="button" data-run="split" title="${t('Split at the Playhead: the picked block becomes two')} (${formatKeys('Mod+B')})">${icon('split', 15)}</button>
<span class="fm-fr-frameops">
<button class="fm-fr-txt" type="button" data-run="frames-key" aria-label="${t('Insert Keyframe')}" title="${t('Sets a key at the Playhead for the picked block (place, size, turn and its other lanes); a Vector drawing gets a new drawing copied from the one showing.')} (F6)">${FRAME_GLYPH.key}<span>${t('Insert Keyframe')}</span></button>
<button class="fm-fr-txt" type="button" data-run="frames-unkey" aria-label="${t('Remove Keyframe')}" title="${t('Takes out the picked key, or the keys and the drawing that start at the Playhead on the picked block; the block keeps its span.')} (${formatKeys('Shift+F6')})">${FRAME_GLYPH.unkey}<span>${t('Remove Keyframe')}</span></button>
<button class="fm-fr-txt" type="button" data-run="frames-blank" aria-label="${t('Blank Keyframe')}" title="${t('Starts an empty drawing at the Playhead in the picked Vector drawing or Flipbook.')} (F7)">${FRAME_GLYPH.blank}<span>${t('Blank Keyframe')}</span></button>
<button class="fm-fr-txt" type="button" data-run="frames-insert" aria-label="${t('Insert Frame')}" title="${t('Adds a frame at the Playhead: the drawing there holds one frame longer, and the keys and blocks after it move one frame later.')} (F5)">${FRAME_GLYPH.insert}<span>${t('Insert Frame')}</span></button>
<button class="fm-fr-txt" type="button" data-run="frames-remove" aria-label="${t('Remove Frame')}" title="${t('Takes the frame at the Playhead out: the keys and blocks after it move one frame earlier.')} (${formatKeys('Shift+F5')})">${FRAME_GLYPH.remove}<span>${t('Remove Frame')}</span></button>
</span>
</div>
<div class="fm-fr-body">
<div class="fm-fr-names"><div class="fm-fr-names-head">${t('Channels')}</div><div class="fm-fr-rows"></div></div>
<div class="fm-fr-scroll"><div class="fm-fr-spacer"></div><canvas class="fm-fr-head"></canvas><canvas class="fm-fr-cells"></canvas></div>
</div>
</section>`);
    this.names = q(this.root, '.fm-fr-rows');
    onLanguage(() => {
      for (const [ease, label] of EASE_BUTTONS) {
        const b = this.root.querySelector<HTMLElement>(`[data-run="frames-key-${ease}"]`);
        if (b) b.title = `${t(label)}: ${t('the easing of the picked keys')}`;
      }
    });
    this.scroller = q(this.root, '.fm-fr-scroll');
    this.spacer = q(this.root, '.fm-fr-spacer');
    this.head = q<HTMLCanvasElement>(this.root, '.fm-fr-head');
    this.body = q<HTMLCanvasElement>(this.root, '.fm-fr-cells');
    this.readout = q(this.root, '.fm-fr-readout');
    this.crumb = q(this.root, '.fm-fr-crumb');
    q(this.crumb, '[data-act="out"]').addEventListener('click', () => this.setScope(null));
    this.modes = q(this.root, '.fm-fr-modes');
    if (ROW !== 26) this.root.style.setProperty('--fm-fr-row', `${ROW}px`);
    q(this.root, '.fm-fr-bar').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-mode],[data-run]');
      if (!b || b.disabled) return;
      if (b.dataset.mode) this.engine.setMode(b.dataset.mode as Mode);
      else if (b.dataset.run) this.run(b.dataset.run);
    });
    channelsView.range = () => this.range();
    channelsView.zoom = (act) => this.zoomAct(act);
    for (const ev of ['movie', 'selection', 'time', 'projects', 'mode'] as const) engine.on(ev, () => this.schedule());
    layerPick.on(() => this.schedule());
    folderFold.on(() => this.schedule());
    // the cells are drawn in the theme's colors: a theme change draws them again
    document.addEventListener('nm:ui-settings-changed', () => this.schedule());
    // the play button shows what a press does now: pause while playing, play while stopped
    const play = q<HTMLButtonElement>(this.root, '.fm-fr-play');
    engine.on('playing', (on) => {
      const state = on ? 'pause' : 'play';
      if (play.dataset.state === state) return;
      play.dataset.state = state;
      play.innerHTML = icon(on ? 'pause' : 'play', 15);
      setTitle(play, t(on ? 'Pause' : 'Play'));
      play.setAttribute('aria-pressed', String(on));
    });
    this.body.addEventListener('contextmenu', (e) => this.cellMenu(e));
    this.names.addEventListener('contextmenu', (e) => {
      const line = this.lineOfRow(e.target);
      if (!line || this.scope || !this.hooks) return;
      e.preventDefault();
      if (line.kind === 'folder') { folderFold.menu?.(line.folder.id, e.clientX, e.clientY); return; }
      if (line.kind === 'lane') { this.pickBlock(line, line.owner); this.hooks.channelMenu?.(line.lane, e.clientX, e.clientY, line.track.id, line.channel); return; }
      if (line.kind === 'points') { this.pickBlock(line, line.owner); return; }
      const m = this.engine.movie, id = line.track.id;
      // a right-click on one of several picked layers keeps the pick; on another layer it is that layer alone
      const inPick = layerPick.size > 0 && !!m && (id === this.activeLayer(m) || layerPick.has(id));
      if (!inPick) layerPick.clear();
      if (line.kind === 'group') this.pickBlock(line, line.group);
      else if (!inPick || !line.track.content.some((x) => this.engine.selection.content.includes(x.id))) {
        const c = this.blockOn({ ...line, kind: 'track' } as Line, this.engine.frame) ?? (line.inner && m ? blockOfLayer(m, id, this.engine.frame) : null);
        if (c) this.pickBlock(line, c);
        else if (!inPick && !line.inner) this.engine.select([], id);
      }
      (this.hooks.nameMenu ?? this.hooks.layerMenu)(id, e.clientX, e.clientY, line.inner);
    });
    // Delete after a press in the grid takes out the picked key; the window's own Delete would take the picked block
    window.addEventListener('pointerdown', (e) => { this.armed = this.root.contains(e.target as Node); }, true);
    window.addEventListener('keydown', (e) => {
      if (!this.armed || (!this.keys.length && !this.points.length) || (e.key !== 'Delete' && e.key !== 'Backspace') || this.root.offsetParent === null) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      e.stopPropagation();
      this.run('frames-delete-key');
    }, true);
    this.scroller.addEventListener('scroll', () => { this.names.scrollTop = this.scroller.scrollTop; this.schedule(); }, { passive: true });
    this.names.addEventListener('wheel', (e) => this.wheel(e, true), { passive: false });
    this.scroller.addEventListener('wheel', (e) => this.wheel(e, false), { passive: false });
    new ResizeObserver(() => this.schedule()).observe(this.scroller);
    this.head.addEventListener('pointerdown', (e) => this.scrubStart(e));
    this.body.addEventListener('pointerdown', (e) => this.cellDown(e));
    this.body.addEventListener('dblclick', (e) => {
      const inner = this.scope ? this.blockAt(e.clientX, e.clientY) : null;
      if (inner) { this.editInner?.(inner); return; }
      // a value's own key opens its number, as in the Sequencer
      const line = this.scope ? undefined : this.lines()[this.rowAt(e.clientY)], key = this.keyAt(line, e.clientX);
      if (key?.ref.channel !== undefined && openKeyField(this.engine, key.c.id, key.ref.kind, key.ref.channel, key.frame, e.clientX, e.clientY)) return;
      if (this.engine.selected.length) this.run('enter-content');
    });
    window.addEventListener('pointermove', (e) => this.move(e));
    window.addEventListener('pointerup', (e) => this.up(e));
    window.addEventListener('pointercancel', () => this.letGo());
    // a finger that took a key or an edge drags it; anywhere else it scrolls the grid
    this.body.addEventListener('touchmove', (e) => { if (e.cancelable && (this.keyDrag || this.stretch || this.span)) e.preventDefault(); }, { passive: false });
    // a Library row over the cells or the layer names: the row and the frames it would take light up as it moves
    for (const target of [this.body, this.names]) {
      target.addEventListener('dragover', (e) => this.dragOver(e, target === this.names));
      target.addEventListener('dragleave', (e) => { if (!this.root.contains(e.relatedTarget as Node)) this.setHint(null); });
      target.addEventListener('drop', (e) => this.dropLib(e, target === this.names));
    }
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

  private tracks(): Track[] {
    return this.scoped()?.tracks ?? this.engine.movie?.tracks ?? [];
  }

  /** The keyed lanes of one block, in its own lane order. */
  private blockLanes(c: Content): KeyKind[] {
    return c.keys.filter((l) => laneFrames(l).length).map((l) => l.kind);
  }

  /** The blocks that get a row under a layer's header: groups and characters, and any block with keys, in time order. */
  private blocksUnder(track: Track): Content[] {
    return [...track.content].filter((c) => c.kind === 'group' || this.blockLanes(c).length > 0 || pointRows(c).length > 0).sort((a, b) => a.start - b.start);
  }

  /** Lets go of picked keys that an Undo or an edit elsewhere took away (not while a drag of them is on its way). */
  private prune(): void {
    const m = this.engine.movie;
    if (!m || m === this.pruned || this.keyDrag || this.stretch) return;
    this.pruned = m;
    this.keys = liveKeys(m, this.keys);
    this.points = livePoints(m, this.points);
  }
  private pruned: Movie | null = null;

  /** The point key picked on a Points row, or null. */
  get pickedPoint(): PointKeyRef | null { return this.pickedPoints[0] ?? null; }
  /** Every point key picked (a click, Shift or Ctrl-clicks, a lasso, or a Points row's name). */
  get pickedPoints(): PointKeyRef[] { this.prune(); return this.points; }

  clearPoint(): void { this.points = []; this.schedule(); }
  setPickedPoints(refs: PointKeyRef[]): void { this.points = refs; this.schedule(); }

  private isPointPicked(r: PointKeyRef): boolean { return this.points.some((p) => samePoint(p, r)); }

  /** Every key of a Points row, as refs. */
  private rowPoints(line: Extract<Line, { kind: 'points' }>): PointKeyRef[] {
    return line.row.keys.map((k) => ({ block: line.owner.id, drawing: line.row.drawing, path: line.row.path, frame: k.frame }));
  }

  /** The point keys whose marks sit inside a lasso, on the Points rows it crosses (grid pixels). */
  private pointsIn(x0: number, y0: number, x1: number, y1: number): PointKeyRef[] {
    const out: PointKeyRef[] = [];
    const lines = this.lines();
    const r0 = Math.max(0, Math.floor(Math.min(y0, y1) / ROW)), r1 = Math.min(lines.length - 1, Math.floor(Math.max(y0, y1) / ROW));
    const lo = Math.min(x0, x1), hi = Math.max(x0, x1);
    for (let r = r0; r <= r1; r++) {
      const line = lines[r];
      if (line.kind !== 'points') continue;
      for (const k of line.row.keys) {
        const cx = (line.base + line.owner.start + k.at) * CELL + CELL / 2;
        if (cx >= lo - KEY_R && cx <= hi + KEY_R) out.push({ block: line.owner.id, drawing: line.row.drawing, path: line.row.path, frame: k.frame });
      }
    }
    return out;
  }

  /** Where a point key's mark sits, in grid pixels. */
  private pointSpot(ref: PointKeyRef): { x: number; y: number } | null {
    const lines = this.lines();
    for (let r = 0; r < lines.length; r++) {
      const line = lines[r];
      if (line.kind !== 'points' || line.owner.id !== ref.block || line.row.path !== ref.path || line.row.drawing !== ref.drawing) continue;
      const k = line.row.keys.find((x) => x.frame === ref.frame);
      if (k) return { x: (line.base + line.owner.start + k.at) * CELL + CELL / 2, y: r * ROW + ROW / 2 };
    }
    return null;
  }

  /** The point key on a Points row under the pointer. */
  private pointAt(line: Line | undefined, clientX: number, reach = KEY_R + 3): PointKeyRef | null {
    if (!line || line.kind !== 'points') return null;
    const r = this.body.getBoundingClientRect();
    const x = clientX - r.left + this.scroller.scrollLeft;
    let best: PointKeyRef | null = null, bestD = reach;
    for (const k of line.row.keys) {
      const d = Math.abs((line.base + line.owner.start + k.at) * CELL + CELL / 2 - x);
      if (d < bestD) { bestD = d; best = { block: line.owner.id, drawing: line.row.drawing, path: line.row.path, frame: k.frame }; }
    }
    return best;
  }

  /** What opens under a layer: the groups, characters and keyed blocks on it. */
  private hasChildren(track: Track): boolean {
    // outside a group opened in place the rows under a layer are its channels only
    if (!this.scope) return track.content.some((c) => this.blockLanes(c).some((l) => !hiddenLanes.has(l)) || pointRows(c).length > 0);
    return this.blocksUnder(track).length > 0;
  }

  /**
   * The grid's rows, as a tree: each layer's header; under an opened one a row per group, character or keyed block on
   * it; under an opened block its key channels, and under an opened group its own layers, indented, at the frames they
   * play at. Keys belong to blocks, never to a header. Inside a group opened in place the tree starts at its layers.
   */
  private lines(): Line[] {
    const out: Line[] = [];
    const walk = (tracks: Track[], depth: number, base: number, inner: boolean, deep: boolean): void => {
      for (const track of tracks) {
        const at: Where = { depth, base, inner };
        out.push({ kind: 'track', track, ...at });
        if (!this.layerOpen(track.id) || out.length > 4000) continue;
        for (const c of this.blocksUnder(track)) {
          out.push({ kind: 'group', track, group: c, depth: depth + 1, base, inner });
          if (!this.blockOpen(c.id)) continue;
          for (const lane of this.blockLanes(c)) if (!hiddenLanes.has(lane)) this.laneRows(out, { kind: 'lane', track, lane, owner: c, owners: [c], depth: depth + 2, base, inner });
          for (const row of pointRows(c)) out.push({ kind: 'points', track, owner: c, row, depth: depth + 2, base, inner });
          if (c.kind === 'group' && deep) walk(c.tracks, depth + 2, base + c.start, true, deep);
        }
      }
    };
    const scope = this.scoped();
    const m = this.engine.movie;
    if (scope || !m) { walk(this.tracks(), 0, scope?.start ?? 0, !!scope, true); return out; }
    // as in Moho: the layers the Timeline shows (the active one, the ticked ones and those picked in the Layers panel,
    // or every layer with All Layers), in the Layers panel's order, each as its row of blocks followed by one flat row
    // per keyed channel, the keys of all its blocks together; no blocks or groups as a tree under it
    const active = this.activeLayer(m);
    // the layers whose groups hold the active one stay in the list above it, so its group can always be chosen again
    const around = new Set<string>();
    const find = (tracks: Track[], path: string[]): boolean => {
      for (const t of tracks) {
        if (t.id === active) { for (const p of path) around.add(p); return true; }
        for (const c of t.content) if (c.kind === 'group' && find(c.tracks, [...path, t.id])) return true;
      }
      return false;
    };
    if (active) find(m.tracks, []);
    const shows = (track: Track): boolean => this.all || track.id === active || !!track.pinned || layerPick.has(track.id) || around.has(track.id);
    const visit = (tracks: Track[], base: number, inner: boolean, asked = false): void => {
      // a folder's row comes before the first of its layers shown, and its layers sit under it with its color; a folded
      // folder keeps its row and hides its layers, as in the Layers panel
      let head: string | null = null;
      for (const track of tracks) {
        const f = !inner && track.folder ? m.folders?.find((x) => x.id === track.folder) ?? null : null;
        if (f && head !== f.id) {
          head = f.id;
          const first = tracks.find((x) => x.folder === f.id && shows(x));
          if (first) out.push({ kind: 'folder', track: first, folder: f, depth: 0, base, inner });
        } else if (!f) head = null;
        if (f && folderFold.isShut(f.id)) continue;
        if (asked || shows(track)) this.flatLayer(out, track, base, inner, f ?? undefined);
        for (const c of track.content) if (c.kind === 'group' && c.tracks.length) visit(c.tracks, base + c.start, true, this.inside.has(c.id));
      }
    };
    visit(m.tracks, 0, false);
    return out;
  }

  /** One layer as Moho shows it: its row, then (unless shut) a row per keyed channel across its blocks and a Points row per animated path. */
  private flatLayer(out: Line[], track: Track, base: number, inner: boolean, fold?: LayerFolder): void {
    const from = out.length;
    this.flatRows(out, track, base, inner);
    if (fold) for (let i = from; i < out.length; i++) out[i].fold = fold;
  }

  private flatRows(out: Line[], track: Track, base: number, inner: boolean): void {
    out.push({ kind: 'track', track, depth: 0, base, inner });
    if (!this.layerOpen(track.id) || out.length > 4000) return;
    const lanes = new Map<KeyKind, Content[]>();
    for (const c of [...track.content].sort((a, b) => a.start - b.start)) {
      for (const lane of this.blockLanes(c)) {
        if (hiddenLanes.has(lane)) continue;
        const list = lanes.get(lane);
        if (list) list.push(c); else lanes.set(lane, [c]);
      }
    }
    for (const lane of [...lanes.keys()].sort((a, b) => laneRank(a) - laneRank(b))) {
      const owners = lanes.get(lane) as Content[];
      this.laneRows(out, { kind: 'lane', track, lane, owner: owners[0], owners, depth: 1, base, inner });
    }
    for (const c of track.content) for (const row of pointRows(c)) out.push({ kind: 'points', track, owner: c, row, depth: 1, base, inner });
  }

  /** Channels opened into a row per value (Move and Scale into X, Y, the scales and Rotation), by their row's key. */
  private readonly wide = new Set<string>();

  /** A channel's row and, when it is opened, a row for each of its values that has keys. */
  private laneRows(out: Line[], line: LaneLine): void {
    const keyed = new Set<string>();
    for (const c of line.owners) {
      const lane = c.keys.find((l) => l.kind === line.lane);
      for (const ch in lane?.channels ?? {}) if (lane?.channels[ch].length) keyed.add(ch);
    }
    if (keyed.size < 2) { out.push(line); return; }
    const open = this.wide.has(laneKey(line));
    out.push({ ...line, open });
    if (!open) return;
    for (const first of line.owners) {
      const lane = first.keys.find((l) => l.kind === line.lane);
      if (!lane) continue;
      for (const spec of laneChannels(lane, first.rig)) {
        if (!keyed.delete(spec.id)) continue;
        const owners = line.owners.filter((c) => c.keys.some((l) => l.kind === line.lane && l.channels[spec.id]?.length));
        out.push({ ...line, owner: owners[0], owners, channel: spec.id, label: spec.label, depth: line.depth + 1 });
      }
    }
  }

  /** Whether a layer's channel shows a row for each of its values; null where it has only one. */
  laneOpen(trackId: string, kind: KeyKind): boolean | null {
    const line = this.lines().find((l) => l.kind === 'lane' && l.track.id === trackId && l.lane === kind && l.channel === undefined);
    return line?.kind === 'lane' ? line.open ?? null : null;
  }

  /** Opens or closes a layer's channel into a row for each of its values. */
  toggleLane(trackId: string, kind: KeyKind): void {
    const line = this.lines().find((l) => l.kind === 'lane' && l.track.id === trackId && l.lane === kind && l.channel === undefined);
    if (line?.kind === 'lane') this.flipLane(line);
  }

  private flipLane(line: LaneLine): void {
    if (line.open === undefined) return;
    const key = laneKey(line);
    if (!this.wide.delete(key)) this.wide.add(key);
    this.schedule();
  }

  /** The layer the Timeline follows: the one holding the part picked inside a group, else the current layer, else the top one. */
  private activeLayer(m: Movie): string | null {
    const p = groupCtx.picked;
    if (p) { const t = this.trackHolding(m.tracks, p); if (t) return t.id; }
    return this.engine.selection.track ?? m.tracks[0]?.id ?? null;
  }

  /** Every layer (the frame grid as it was) instead of the active and pinned ones. */
  private all = false;
  get showsAll(): boolean { return this.all; }
  setAll(on: boolean): void { if (this.all !== on) { this.all = on; this.schedule(); } }

  /** With every layer shown, a layer opens when asked; with the active and pinned ones, it is open unless shut. */
  private readonly shut = new Set<string>();
  /** Groups whose own layers are asked for (Show Its Layers) next to the active and pinned ones. */
  private readonly inside = new Set<string>();
  private layerOpen(id: string): boolean { return this.scope ? this.open.has(id) : !this.shut.has(id); }
  private blockOpen(id: string): boolean { return this.tree.has(id); }

  /** Groups opened in the layer tree. */
  private readonly tree = new Set<string>();

  /** Opens or closes a group's own layers in the tree (opening its layer too, so it shows). */
  toggleTree(groupId: string): void {
    if (!this.scope) {
      if (!this.inside.delete(groupId)) this.inside.add(groupId);
      this.schedule();
      return;
    }
    if (this.tree.has(groupId)) this.tree.delete(groupId);
    else {
      this.tree.add(groupId);
      const m = this.engine.movie;
      const t = m ? this.trackHolding(m.tracks, groupId) : null;
      if (t) this.open.add(t.id);
    }
    this.schedule();
  }

  isTreeOpen(groupId: string): boolean { return this.scope ? this.blockOpen(groupId) : this.all || this.inside.has(groupId); }

  /** The part last revealed, so a pick made on the Stage opens its place in the tree once. */
  private revealed: string | null = null;

  /** Opens the tree down to block `id`: every group around it and the layers that hold them. */
  private reveal(m: Movie, id: string): void {
    let g = ownerGroup(m.tracks, id);
    while (g) {
      this.tree.add(g.id);
      const t = this.trackHolding(m.tracks, g.id);
      if (t) this.open.add(t.id);
      g = ownerGroup(m.tracks, g.id);
    }
  }

  /** The pick last brought into view (block, part and layer). */
  private shownPick = '';

  /**
   * A new pick comes into view once: the grid scrolls to its layer's row when that row is above or below the rows in
   * view, and along the frames when its block lies wholly outside the frames in view.
   */
  private revealPicked(m: Movie, rows: Line[], vw: number, vh: number): void {
    const id = groupCtx.picked ?? this.engine.selection.content[0] ?? null;
    const sig = `${id ?? ''}|${this.engine.selection.track ?? ''}`;
    if (sig === this.shownPick || vw <= 0 || vh <= 0) return;
    this.shownPick = sig;
    const track = id ? this.trackHolding(m.tracks, id) : m.tracks.find((x) => x.id === this.engine.selection.track) ?? null;
    if (!track) return;
    const at = rows.findIndex((l) => l.kind === 'track' && l.track.id === track.id);
    if (at >= 0) {
      const top = at * ROW, y0 = this.scroller.scrollTop;
      if (top < y0 || top + ROW > y0 + vh) this.scroller.scrollTop = Math.max(0, top - Math.round(vh / 3));
    }
    const c = id ? track.content.find((x) => x.id === id) : null;
    if (c) {
      const s = innerBase(m.tracks, c.id) + c.start, e = s + c.duration;
      const x0 = this.scroller.scrollLeft;
      if (e * CELL <= x0 || s * CELL >= x0 + vw) this.scroller.scrollLeft = Math.max(0, s * CELL - Math.round(vw * 0.1));
    }
  }

  /** The layer, at any depth, whose blocks include `id`. */
  private trackHolding(tracks: Track[], id: string): Track | null {
    for (const t of tracks) {
      if (t.content.some((c) => c.id === id)) return t;
      for (const c of t.content) if (c.kind === 'group') { const d = this.trackHolding(c.tracks, id); if (d) return d; }
    }
    return null;
  }

  /** A block on a line's layer at movie frame `f` (a group row only answers for its group). */
  private blockOn(line: Line | undefined, f: number): Content | null {
    if (!line || line.kind === 'folder') return null;
    // a block's row and its channels are that block only; the header finds whichever block is at the frame
    if (line.kind === 'lane') return line.owners.find((o) => f >= line.base + o.start && f <= line.base + blockEnd(o)) ?? null;
    const own = line.kind === 'group' ? line.group : line.kind === 'points' ? line.owner : null;
    if (own) return f >= line.base + own.start && f <= line.base + blockEnd(own) ? own : null;
    return line.track.content.find((x) => f - line.base >= x.start && f - line.base <= blockEnd(x)) ?? null;
  }

  /** What is picked: the block picked inside a group when there is one, else the selection. */
  private pickedIds(): Set<string> {
    if (this.scope) return new Set(groupCtx.picked ? [groupCtx.picked] : []);
    return new Set(groupCtx.picked ? [groupCtx.picked] : this.engine.selection.content);
  }

  /** The key the grid has picked, or null. */
  get pickedKey(): KeyRef | null { return this.pickedKeys[0] ?? null; }

  /** Every key the grid has picked (a click, Shift-clicks, or a lasso over the key channels). */
  get pickedKeys(): KeyRef[] { this.prune(); return this.keys; }

  clearKey(): void { this.keys = []; this.schedule(); }

  /** Every key a channel's row shows, of all its blocks. */
  private rowKeys(line: LaneLine): KeyRef[] { return line.owners.flatMap((c) => rowFrames(c, line).map((f) => rowKey(c, line, f))); }

  /**
   * Picks every key a layer shows: of one channel (`kind`), of one of its values (`channel`), or of all its channels
   * (null). With `add` the keys join the pick. Returns how many keys were picked.
   */
  pickChannel(trackId: string, kind: KeyKind | null, add = false, channel?: string): number {
    const all: KeyRef[] = [];
    for (const line of this.lines()) {
      if (line.kind !== 'lane' || line.track.id !== trackId || (kind && line.lane !== kind) || line.channel !== channel) continue;
      all.push(...this.rowKeys(line));
    }
    this.keys = add ? tidyRefs([...this.keys, ...all]) : all;
    this.schedule();
    return all.length;
  }

  /** After an edit of the picked keys, the keys as they are now (their frames may have changed). */
  setPickedKeys(refs: KeyRef[]): void { this.keys = refs; this.schedule(); }

  private isPicked(ref: KeyRef): boolean { return holdsKey(this.keys, ref); }

  /** The pick with `ref` added to it, or taken out when it is there already. */
  private flipped(ref: KeyRef): KeyRef[] {
    const m = this.engine.movie;
    return !m || !this.isPicked(ref) ? tidyRefs([...this.keys, ref]) : withoutKey(m, this.keys, ref);
  }

  /** The keys whose diamonds sit inside a lasso, on the channel rows it crosses (grid pixels). */
  private keysIn(x0: number, y0: number, x1: number, y1: number): KeyRef[] {
    const out: KeyRef[] = [];
    const lines = this.lines();
    const r0 = Math.max(0, Math.floor(Math.min(y0, y1) / ROW)), r1 = Math.min(lines.length - 1, Math.floor(Math.max(y0, y1) / ROW));
    const lo = Math.min(x0, x1), hi = Math.max(x0, x1);
    for (let r = r0; r <= r1; r++) {
      const line = lines[r];
      if (line.kind === 'group') {
        // a block's own row shows its keys together: the lasso takes every lane's key under it
        const c = line.group;
        for (const lane of c.keys) {
          if (lane.kind === 'time') continue;
          for (const f of laneFrames(lane)) {
            const cx = (line.base + c.start + f) * CELL + CELL / 2;
            if (cx >= lo - KEY_R && cx <= hi + KEY_R) out.push({ id: c.id, kind: lane.kind, frame: f });
          }
        }
        continue;
      }
      if (line.kind !== 'lane') continue;
      for (const c of line.owners) {
        for (const f of rowFrames(c, line)) {
          const cx = (line.base + c.start + f) * CELL + CELL / 2;
          if (cx >= lo - KEY_R && cx <= hi + KEY_R) out.push(rowKey(c, line, f));
        }
      }
    }
    // a block's row, its channels and their values can all be under the lasso: each key once
    return tidyRefs(out);
  }

  /** Where a key's diamond sits on its channel row, in grid pixels (the middle of its cell and row). */
  private keySpot(ref: KeyRef): { x: number; y: number } | null {
    const lines = this.lines();
    for (let r = 0; r < lines.length; r++) {
      const line = lines[r];
      if (line.kind !== 'lane' || line.lane !== ref.kind || line.channel !== ref.channel) continue;
      const c = line.owners.find((o) => o.id === ref.id);
      if (c) return { x: (line.base + c.start + ref.frame) * CELL + CELL / 2, y: r * ROW + ROW / 2 };
    }
    return null;
  }

  /** Starts an Alt-drag on a picked key when it is the first or last of a pick that spans two frames or more; the other end stays. */
  private stretchStart(ref: KeyRef, pointer: number): boolean {
    const m = this.engine.movie, c = m ? findContent(m, ref.id) : null;
    return !!m && !!c && this.isPicked(ref) && this.stretchAt(keyZero(m, c) + ref.frame, pointer);
  }

  /** Starts an Alt-drag of the whole pick, lane keys and point keys together, grabbed at movie frame `at`. */
  private stretchAt(at: number, pointer: number): boolean {
    const s = KeyStretch.startAt(this.engine, this.keys, this.points, at);
    if (s) this.stretch = { s, pointer };
    return !!s;
  }

  /** Where the last key clicked without Shift sits: a lane key or a point key. */
  private anchorSpot(): { x: number; y: number } | null {
    return this.pointAnchor ? this.pointSpot(this.pointAnchor) : this.keyAnchor ? this.keySpot(this.keyAnchor) : null;
  }

  /** Shift from the anchor to `to`: every lane key and point key in the box between them joins the pick. */
  private pickRange(to: { x: number; y: number }): boolean {
    const from = this.anchorSpot();
    if (!from) return false;
    this.keys = this.keysIn(from.x, from.y, to.x, to.y);
    this.points = this.pointsIn(from.x, from.y, to.x, to.y);
    return true;
  }

  isOpen(trackId: string): boolean { return this.layerOpen(trackId); }

  /** Opens or closes a layer's blocks; opening shows the key channels of its drawings too (groups stay shut). */
  toggleOpen(trackId: string): void {
    if (!this.scope) {
      if (this.shut.has(trackId)) this.shut.delete(trackId); else this.shut.add(trackId);
      this.schedule();
      return;
    }
    if (this.open.has(trackId)) this.open.delete(trackId);
    else {
      this.open.add(trackId);
      const track = this.tracks().find((x) => x.id === trackId);
      if (track) for (const c of this.blocksUnder(track)) if (c.kind !== 'group') this.tree.add(c.id);
    }
    this.schedule();
  }

  private blockAt(clientX: number, clientY: number): Content | null {
    return this.blockOn(this.lines()[this.rowAt(clientY)], this.frameAt(clientX));
  }

  /** The key diamond of a channel row under the pointer: its block, lane and frame in the block. */
  private keyAt(line: Line | undefined, clientX: number, reach = KEY_R + 3): { c: Content; frame: number; ref: KeyRef } | null {
    if (!line || line.kind !== 'lane') return null;
    const r = this.body.getBoundingClientRect();
    const x = clientX - r.left + this.scroller.scrollLeft;
    let best: { c: Content; frame: number; ref: KeyRef } | null = null, bestD = reach;
    for (const c of line.owners) {
      for (const f of rowFrames(c, line)) {
        const d = Math.abs((line.base + c.start + f) * CELL + CELL / 2 - x);
        if (d < bestD) { bestD = d; best = { c, frame: f, ref: rowKey(c, line, f) }; }
      }
    }
    return best;
  }

  /** The block of a layer row whose right edge is under the pointer (within a few pixels of it). */
  private edgeAt(line: Line, clientX: number, finger = false): Content | null {
    if (line.kind !== 'track') return null;
    const r = this.body.getBoundingClientRect();
    const x = clientX - r.left + this.scroller.scrollLeft;
    for (const c of line.track.content) {
      const ex = (line.base + c.start + c.duration) * CELL;
      // a finger reaches further in, but at most a third of the block, so the block itself can still be taken
      const grip = finger ? Math.max(EDGE_GRIP, Math.min(FINGER_HIT, (c.duration * CELL) / 3)) : EDGE_GRIP;
      if (x >= ex - grip && x <= ex + 2) return c;
    }
    return null;
  }

  private cellMenu(e: MouseEvent): void {
    if (this.scope || !this.hooks) return;
    e.preventDefault();
    // a finger's long press began as a tap or a drag: that ends here, so lifting the finger moves nothing
    if (this.drag?.moved || this.keyDrag?.moved || this.span?.done) this.engine.endGesture();
    this.drag = this.keyDrag = this.span = this.lasso = this.tap = null;
    const line = this.lines()[this.rowAt(e.clientY)];
    // with keys picked (a lasso, say), a right-click on an empty spot offers what can be done with them
    if ((this.keys.length || this.points.length) && (!line || (!this.pointAt(line, e.clientX) && !this.keyAt(line, e.clientX) && (line.kind === 'points' || !this.blockOn(line, this.frameAt(e.clientX)))))) {
      if (this.keys.length) this.hooks.keyMenu(this.keys[0], e.clientX, e.clientY);
      else this.hooks.pointMenu?.(this.points[0], e.clientX, e.clientY);
      return;
    }
    if (!line) return;
    if (line.kind === 'folder') { folderFold.menu?.(line.folder.id, e.clientX, e.clientY); return; }
    const pk = this.pointAt(line, e.clientX);
    if (pk && line.kind === 'points') {
      // a right-click on a picked point key keeps the whole pick, so the menu works on all of them
      if (!this.isPointPicked(pk)) { this.points = [pk]; this.keys = []; }
      this.pickBlock(line, line.owner);
      this.engine.seek(line.base + line.owner.start + (line.row.keys.find((k) => k.frame === pk.frame)?.at ?? 0));
      this.schedule();
      if (this.keys.length) this.hooks.keyMenu(this.keys[0], e.clientX, e.clientY);
      else this.hooks.pointMenu?.(pk, e.clientX, e.clientY);
      return;
    }
    if (line.kind === 'points') return;
    const key = this.keyAt(line, e.clientX);
    if (key) {
      // a right-click on a picked key keeps the whole pick, so the menu's easing goes on all of them
      if (!this.isPicked(key.ref)) { this.keys = [key.ref]; this.points = []; }
      this.pickBlock(line, key.c);
      this.engine.seek(line.base + key.c.start + key.frame);
      this.schedule();
      this.hooks.keyMenu(this.keys[0], e.clientX, e.clientY);
      return;
    }
    const c = this.blockOn(line, this.frameAt(e.clientX));
    if (c) this.pickBlock(line, c, true);
    else if (!line.inner) this.engine.select([], line.track.id);
    this.hooks.layerMenu(line.track.id, e.clientX, e.clientY, line.inner);
  }

  /** Picks a block of a line: a top-level block with its layer, a block inside a group through that group. With `keep`,
   *  a block that is one of several picked keeps them all picked. */
  private pickBlock(line: Line, c: Content, keep = false): void {
    // with several layers picked, moving the active one inside the Timeline keeps the others (the old active one too) showing
    const m = this.engine.movie;
    const was = m ? this.activeLayer(m) : null;
    if (layerPick.size && was && was !== line.track.id && !layerPick.has(was)) layerPick.toggle(was);
    if (line.inner) this.engine.select([c.id]);
    else {
      const ids = this.engine.selection.content;
      this.engine.selectOwn(keep && !groupCtx.picked && ids.includes(c.id) ? ids : [c.id], line.track.id);
    }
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
    const pk = this.scope || line?.kind !== 'points' ? null : this.pointAt(line, e.clientX, keyReach(e, KEY_R + 3));
    if (pk && line?.kind === 'points') {
      // a point key: picked, moved, Shift- and Ctrl-picked and Alt-stretched as a lane key is, together with any lane keys picked
      const toggle = isMac ? e.metaKey : e.ctrlKey;
      const at = line.base + line.owner.start + (line.row.keys.find((k) => k.frame === pk.frame)?.at ?? 0);
      if (e.altKey && !toggle && !e.shiftKey && !line.track.locked && this.isPointPicked(pk) && this.stretchAt(at, e.pointerId)) { this.schedule(); return; }
      const to = e.shiftKey ? this.pointSpot(pk) : null;
      const ranged = !!to && this.pickRange(to);
      if (!ranged && (toggle || e.shiftKey)) this.points = this.isPointPicked(pk) ? this.points.filter((p) => !samePoint(p, pk)) : [...this.points, pk];
      else if (!ranged && !this.isPointPicked(pk)) { this.points = [pk]; this.keys = []; }
      if (!ranged) { this.pointAnchor = pk; this.keyAnchor = null; }
      this.pickBlock(line, line.owner);
      this.engine.seek(at);
      if (!line.track.locked && !e.shiftKey && !toggle) this.keyDrag = { from: f, moved: 0, pointer: e.pointerId };
      this.schedule();
      return;
    }
    const key = this.scope ? null : this.keyAt(line, e.clientX, keyReach(e, KEY_R + 3));
    if (key && track && line) {
      // a key in a channel row: a plain press picks it (or keeps the pick it belongs to), goes to it, and a drag moves
      // every picked key together; Ctrl (Cmd on a Mac) adds it to the pick or takes it out; Shift picks every key from
      // the last one clicked to this one, across the rows between; Alt on the first or last picked key stretches the pick
      const ref = key.ref;
      const toggle = isMac ? e.metaKey : e.ctrlKey;
      if (e.altKey && !toggle && !e.shiftKey && !track.locked && this.stretchStart(ref, e.pointerId)) { this.schedule(); return; }
      const to = e.shiftKey ? this.keySpot(ref) : null;
      const ranged = !!to && this.pickRange(to);
      if (!ranged && (toggle || e.shiftKey)) this.keys = this.flipped(ref);
      else if (!ranged && !this.isPicked(ref)) { this.keys = [ref]; this.points = []; }
      if (!ranged) { this.keyAnchor = ref; this.pointAnchor = null; }
      this.pickBlock(line, key.c);
      this.engine.seek(line.base + key.c.start + key.frame);
      if (!track.locked && !e.shiftKey && !toggle) this.keyDrag = { from: f, moved: 0, pointer: e.pointerId };
      this.schedule();
      return;
    }
    // a lasso: from an empty spot of a key channel, from any spot with no block under it (below the rows too), or
    // anywhere with Ctrl (Cmd on a Mac) held. It leaves the Playhead alone; a press that never moves is a click there
    const empty = !line || (line.kind !== 'lane' && !this.blockOn(line, f));
    if (!this.scope && (line?.kind === 'lane' || line?.kind === 'points' || empty || e.ctrlKey || e.metaKey)) {
      const r = this.body.getBoundingClientRect();
      const x = e.clientX - r.left + this.scroller.scrollLeft, y = e.clientY - r.top + this.scroller.scrollTop;
      // Shift adds what the lasso takes to the pick; Ctrl or Cmd flips each key it takes in or out of the pick
      const keep = e.shiftKey || e.ctrlKey || e.metaKey;
      this.lasso = { x0: x, y0: y, x1: x, y1: y, pointer: e.pointerId, add: keep ? this.keys : [], addPts: keep ? this.points : [], flip: !e.shiftKey && (e.ctrlKey || e.metaKey), click: { frame: f, line: line ?? null, shift: keep } };
      if (!keep) { this.keys = []; this.points = []; }
      this.schedule();
      return;
    }
    this.keys = [];
    this.points = [];
    // the right edge of a block: drag to lengthen or shorten its span; with Alt, to retime it (keys and drawings in proportion)
    const edge = !this.scope && line && line.kind === 'track' ? this.edgeAt(line, e.clientX, e.pointerType === 'touch') : null;
    if (edge && line && !line.track.locked) {
      this.pickBlock(line, edge, e.pointerType === 'touch');
      this.span = { id: edge.id, from: f, orig: edge, retime: e.altKey, inner: line.inner, pointer: e.pointerId, done: false };
      return;
    }
    // a finger on a block may be the start of a long press, which leaves the Playhead alone: a tap goes there on release
    if (e.pointerType === 'touch' && !this.scope && !!line) this.tap = { frame: f, pointer: e.pointerId };
    else this.engine.seek(f);
    if (this.scope) { this.engine.pick(this.blockAt(e.clientX, e.clientY)?.id ?? null); return; }
    if (!track || !line) { this.engine.select([]); return; }
    const c = this.blockOn(line, f);
    if (!c) { if (!line.inner) this.engine.select([], track.id); return; }
    if (line.inner) {
      // inside a group: the block is picked through its group, and a drag moves it within the group
      this.engine.select([c.id]);
      if (!track.locked) this.drag = { id: c.id, from: f, moved: 0, pointer: e.pointerId, inner: true };
      return;
    }
    if (e.shiftKey) this.engine.toggleSelect(c.id);
    else if (!this.engine.selected.some((s) => s.id === c.id) || groupCtx.picked) this.engine.selectOwn([c.id], track.id);
    if (!track.locked) this.drag = { id: c.id, from: f, moved: 0, pointer: e.pointerId, inner: false };
  }

  private move(e: PointerEvent): void {
    if (this.scrubbing) { this.scrubAt(e.clientX); return; }
    const sp = this.span;
    if (sp && e.pointerId === sp.pointer) {
      const m = this.engine.movie;
      if (!m) return;
      const r = this.body.getBoundingClientRect();
      // past the movie's end too: a span may grow the movie
      const at = Math.max(0, Math.floor((e.clientX - r.left + this.scroller.scrollLeft) / CELL));
      const dur = Math.max(1, sp.orig.duration + at - sp.from);
      const fit = (mv: Movie): Movie => {
        const c = findContent(mv, sp.id);
        const endAt = c && !sp.inner ? c.start + c.duration : 0;
        return endAt > mv.duration ? { ...mv, duration: endAt } : mv;
      };
      if (sp.retime) {
        // keys and drawings keep their places in proportion; the drag stops where two would meet or at the next block
        // a fast drag past a limit settles on the nearest length that still fits
        const now = findContent(m, sp.id)?.duration ?? sp.orig.duration;
        let res: Movie | null = null;
        for (let d = dur; !sp.inner && !res && d !== now; d += dur > now ? -1 : 1) res = retimeBlock(m, sp.orig, d);
        if (res && this.engine.run('Retime', () => res, `frames-span-${sp.pointer}`)) sp.done = true;
        return;
      }
      const cur = findContent(m, sp.id);
      const delta = cur ? dur - cur.duration : 0;
      if (!delta) return;
      if (this.engine.run('Trim', (mv) => fit(sp.inner ? trimInner(mv, sp.id, 'end', delta) : ops.trimContent(mv, sp.id, 'end', delta, false)), `frames-span-${sp.pointer}`)) sp.done = true;
      return;
    }
    if (!this.drag && !this.keyDrag && !this.lasso && !this.scrubbing && e.target === this.body) {
      // the right edge of a block shows it can be dragged (Alt: retime)
      const line = this.lines()[this.rowAt(e.clientY)];
      const want = line && !this.scope && this.edgeAt(line, e.clientX) ? 'ew-resize' : '';
      if (this.body.style.cursor !== want) this.body.style.cursor = want;
    }
    const st = this.stretch;
    if (st && e.pointerId === st.pointer) {
      const r = this.body.getBoundingClientRect();
      const refs = st.s.move(Math.max(0, Math.floor((e.clientX - r.left + this.scroller.scrollLeft) / CELL)), e.clientX, e.clientY);
      if (refs) { this.keys = refs; this.points = st.s.points; }
      this.schedule();
      return;
    }
    const lz = this.lasso;
    if (lz && e.pointerId === lz.pointer) {
      const r = this.body.getBoundingClientRect();
      lz.x1 =e.clientX - r.left + this.scroller.scrollLeft;
      lz.y1 = e.clientY - r.top + this.scroller.scrollTop;
      const inside = this.keysIn(lz.x0, lz.y0, lz.x1, lz.y1);
      const fresh = inside.filter((k) => !holdsKey(lz.add, k)), mv = this.engine.movie;
      this.keys = tidyRefs([...(lz.flip && mv ? inside.reduce((acc, k) => (holdsKey(lz.add, k) ? withoutKey(mv, acc, k) : acc), lz.add) : lz.add), ...fresh]);
      const inPts = this.pointsIn(lz.x0, lz.y0, lz.x1, lz.y1);
      const freshPts = inPts.filter((k) => !lz.addPts.some((a) => samePoint(a, k)));
      this.points = lz.flip ? [...lz.addPts.filter((a) => !inPts.some((k) => samePoint(a, k))), ...freshPts] : [...lz.addPts, ...freshPts];
      this.schedule();
      return;
    }
    const k = this.keyDrag;
    if (k && e.pointerId === k.pointer) {
      const m = this.engine.movie;
      const delta = this.frameAt(e.clientX) - k.from - k.moved;
      if (!m || !delta) return;
      // all picked keys move by the same amount, point keys with them; none leaves its block or lands on a key that is not picked
      const res = moveKeysBy(m, this.keys, delta);
      const pts = res ? movePointKeysBy(res.movie, this.points, delta) : null;
      if (!res || !pts) return;
      const n = this.keys.length + this.points.length;
      if (this.engine.run(n > 1 ? 'Move Keys' : this.points.length ? 'Move Point Key' : 'Move Key', () => pts.movie, `frames-keys-${k.pointer}`)) {
        k.moved += delta;
        this.keys = res.refs;
        this.points = pts.refs;
        this.engine.seek(k.from + k.moved);
      }
      return;
    }
    const d = this.drag;
    if (!d || e.pointerId !== d.pointer) return;
    // out of the grid toward the Library, the block goes back where it was at once (let go there, it is saved as a clip)
    const over = document.elementFromPoint(e.clientX, e.clientY);
    if (!this.root.contains(over)) {
      if (d.moved && !d.inner) {
        const back = this.engine.selected.map((c) => c.id);
        if (this.engine.run('Move in Time', (mv) => ops.moveContent(mv, back, -d.moved, 0), `frames-move-${d.id}`)) d.moved = 0;
      }
      const lib = over?.closest('[data-pane="lib"], .fm-fr-tab[data-tab="lib"]') ?? null;
      for (const x of Array.from(document.querySelectorAll('.fm-fr-tab[data-tab="lib"], [data-pane="lib"]'))) setClass(x, 'is-droptarget', !!lib);
      return;
    }
    for (const x of Array.from(document.querySelectorAll('.is-droptarget'))) setClass(x, 'is-droptarget', false);
    const delta = this.frameAt(e.clientX) - d.from - d.moved;
    if (!delta) return;
    this.tapGo(e);
    if (d.inner) {
      if (this.engine.run('Move in Time', (mv) => moveInner(mv, [d.id], delta), `frames-move-${d.id}`)) d.moved += delta;
      return;
    }
    const ids = this.engine.selected.map((c) => c.id);
    const m = this.engine.movie;
    if (!m) return;
    // a block that would run into another stops there quietly, as picked keys do
    let res: Movie;
    try { res = ops.moveContent(m, ids, delta, 0); } catch (err) { if (err instanceof ops.OpError) return; throw err; }
    if (this.engine.run('Move in Time', () => res, `frames-move-${d.id}`)) d.moved += delta;
  }

  /** Where a drop lands: the row under the pointer (none: a new layer under the last), the movie frame, and the block there.
   *  Over the layer names the frame is the Playhead's. */
  private dropTarget(e: DragEvent, overNames: boolean): { row: number; line: Line | undefined; frame: number } {
    const lines = this.lines();
    const ri = this.rowAt(e.clientY);
    const r = this.body.getBoundingClientRect();
    const frame = overNames ? this.engine.frame : Math.max(0, Math.floor((e.clientX - r.left + this.scroller.scrollLeft) / CELL));
    return { row: ri < lines.length && ri >= 0 ? ri : lines.length, line: ri >= 0 ? lines[ri] : undefined, frame };
  }

  private hint: { row: number; frame: number; len: number; block: boolean } | null = null;

  private setHint(h: FrameGrid['hint']): void {
    const was = this.hint;
    if (was === h || (was && h && was.row === h.row && was.frame === h.frame && was.len === h.len && was.block === h.block)) return;
    this.hint = h;
    this.schedule();
  }

  private dragOver(e: DragEvent, overNames: boolean): void {
    if (!e.dataTransfer?.types.includes(LIB_DRAG) || !this.hooks) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    const d = this.dropTarget(e, overNames);
    const raw = libDrag.raw;
    const len = raw ? this.hooks.dropLength?.(raw) ?? 1 : 1;
    // an action goes on the block under it; anything else takes its own span on the layer
    const action = !!raw && !raw.includes(':') && this.engine.movie?.library?.find((x) => x.id === raw)?.kind === 'action';
    this.setHint({ row: d.row, frame: d.frame, len: Math.max(1, len), block: action });
  }

  /** A Library row dropped on a layer: the interface puts it there (an action on the block under it); below the last
   *  layer it goes on a new layer. */
  private dropLib(e: DragEvent, overNames: boolean): void {
    this.setHint(null);
    const item = e.dataTransfer?.getData(LIB_DRAG);
    if (!item || !this.hooks) return;
    e.preventDefault();
    const { line, frame } = this.dropTarget(e, overNames);
    if (!line) { this.hooks.dropItem({ item, track: null, frame, block: null, local: 0, inner: false }); return; }
    const c = this.blockOn(line, frame);
    this.hooks.dropItem({ item, track: line.track.id, frame: frame - line.base, block: c?.id ?? null, local: c ? frame - line.base - c.start : 0, inner: line.inner });
  }

  /** A finger's press on a block whose Playhead move waits for its release or its drag. */
  private tap: { frame: number; pointer: number } | null = null;

  private tapGo(e?: PointerEvent): void {
    const p = this.tap;
    if (!p || !e || e.pointerId !== p.pointer) return;
    this.tap = null;
    this.engine.seek(p.frame);
  }

  /** The browser took the press over (a finger that scrolls): what it began ends where it is, and it is no tap. */
  private letGo(): void {
    if (this.drag?.moved || this.keyDrag?.moved || this.span?.done) this.engine.endGesture();
    this.stretch?.s.end();
    this.drag = this.keyDrag = this.span = this.lasso = this.tap = this.stretch = null;
    this.scrubbing = false;
    this.schedule();
  }

  private up(e?: PointerEvent): void {
    this.tapGo(e);
    const d0 = this.drag;
    // a block let go over the Library (its pane or its tab) goes back where it was and is saved there as a clip
    const over = e && d0 && !d0.inner && this.hooks ? document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-pane="lib"], .fm-fr-tab[data-tab="lib"]') : null;
    if (d0) for (const x of Array.from(document.querySelectorAll('.is-droptarget'))) setClass(x, 'is-droptarget', false);
    if (over && d0 && this.hooks) {
      const ids = this.engine.selected.map((c) => c.id);
      if (d0.moved) this.engine.run('Move in Time', (mv) => ops.moveContent(mv, ids, -d0.moved, 0), `frames-move-${d0.id}`);
      if (d0.moved) this.engine.endGesture();
      this.drag = null;
      this.hooks.toLibrary(d0.id);
      return;
    }
    if (this.drag?.moved) this.engine.endGesture();
    if (this.keyDrag?.moved) this.engine.endGesture();
    this.keyDrag = null;
    if (this.stretch) {
      this.stretch.s.end();
      this.stretch = null;
      this.schedule();
    }
    if (this.span?.done) this.engine.endGesture();
    // a finger's tap near the edge that dragged nothing goes to its frame, as a tap elsewhere on the block does
    else if (this.span && e?.pointerType === 'touch' && e.type === 'pointerup') this.engine.seek(this.span.from);
    this.span = null;
    const lz = this.lasso;
    if (lz) {
      this.lasso = null;
      // a press that did not travel is a click: the Playhead goes there, and on an empty spot nothing stays picked
      if (Math.abs(lz.x1 - lz.x0) < 4 && Math.abs(lz.y1 - lz.y0) < 4) {
        const { frame, line, shift } = lz.click;
        this.engine.seek(frame);
        if (!shift && line?.kind !== 'lane' && line?.kind !== 'folder') {
          if (!line) this.engine.select([]);
          else if (!line.inner) this.engine.select([], line.track.id);
        } else if (line?.kind === 'track' && !line.inner) {
          // a Ctrl-click on a block adds it to the picked blocks or takes it out, as in the Sequencer and as Shift does here
          const c = this.blockOn(line, frame);
          if (c) this.engine.toggleSelect(c.id);
        }
      }
      this.schedule();
    }
    this.drag = null;
    this.scrubbing = false;
    if (this.edgeLoop) cancelAnimationFrame(this.edgeLoop);
    this.edgeLoop = 0;
  }

  /** Sets the cell width, keeping the frame `px` pixels into the grid where it is. */
  private setCell(want: number, px: number): void {
    const m = this.engine.movie, vw = this.scroller.clientWidth;
    if (!m || vw <= 0) return;
    const next = Math.min(CELL_MAX, Math.max(scaleFloor(m.duration, vw, CELL_MIN), want >= CELL_MIN ? Math.round(want * 4) / 4 : want));
    if (next === CELL) return;
    const scroll = zoomScroll(this.scroller.scrollLeft, px, CELL, next);
    CELL = next;
    this.spacer.style.width = `${m.duration * CELL}px`;
    this.scroller.scrollLeft = scroll;
    this.schedule();
  }

  /** The zoom commands, taken while Channels is the Timeline on show: about the Playhead when it is in view. */
  private zoomAct(act: ZoomAct): boolean {
    const m = this.engine.movie, vw = this.scroller.clientWidth;
    if (!m || vw <= 0 || this.root.offsetParent === null) return false;
    const x = (this.engine.frame + 0.5) * CELL - this.scroller.scrollLeft;
    // down to the step below: setCell rounds to the nearest, which can leave the last frames out of view
    const all = fitScale(m.duration, vw, CELL_MAX);
    if (act === 'fit') this.setCell(all >= CELL_MIN ? Math.floor(all * 4) / 4 : all, 0);
    else this.setCell(CELL * (act === 'in' ? 1.4 : 1 / 1.4), x >= 0 && x <= vw ? x : vw / 2);
    return true;
  }

  /** The frames wholly in view, which playback loops in (Movie Settings: Loop only the visible region). */
  private range(): { from: number; to: number } | null {
    return this.root.offsetParent === null ? null : framesInView(this.scroller.scrollLeft, this.scroller.clientWidth, CELL);
  }

  /** Ctrl, Cmd or Alt and the wheel widen or narrow the frame cells about the frame under the pointer; Shift, or a
   *  sideways wheel, scrolls along the frames; a plain wheel scrolls the layers (the cells scroll on their own). */
  private wheel(e: WheelEvent, overNames: boolean): void {
    const m = this.engine.movie;
    if (!m) return;
    const d = wheelPixels(e), along = wheelAlong(e);
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      // taller or shorter rows; the row under the pointer stays under it
      e.preventDefault();
      const next = Math.min(ROW_MAX, Math.max(ROW_MIN, Math.round(ROW * Math.exp(-along * 0.002))));
      if (next === ROW) return;
      const r = this.scroller.getBoundingClientRect();
      const py = Math.max(0, e.clientY - r.top - HEAD);
      const at = (this.scroller.scrollTop + py) / ROW;
      ROW = next;
      this.root.style.setProperty('--fm-fr-row', `${ROW}px`);
      this.schedule();
      requestAnimationFrame(() => { this.scroller.scrollTop = Math.max(0, at * ROW - py); });
      return;
    }
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const r = this.scroller.getBoundingClientRect();
      this.setCell(CELL * Math.exp(-along * 0.002), overNames ? this.scroller.clientWidth / 2 : Math.max(0, Math.min(this.scroller.clientWidth, e.clientX - r.left)));
      return;
    }
    if (e.shiftKey || Math.abs(d.x) > Math.abs(d.y)) {
      e.preventDefault();
      this.scroller.scrollLeft += e.shiftKey ? along : d.x;
      return;
    }
    if (overNames) {
      e.preventDefault();
      this.scroller.scrollTop += d.y;
    }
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

  /** The rows as last drawn, by their name row's key. */
  private byKey = new Map<string, Line>();

  private lineOfRow(target: EventTarget | null): Line | null {
    const key = (target as HTMLElement | null)?.closest<HTMLElement>('.fm-fr-row')?.dataset.key;
    return key ? this.byKey.get(key) ?? null : null;
  }

  private nameClick(e: MouseEvent): void {
    const line = this.lineOfRow(e.target);
    if (!line) return;
    const track = line.track;
    const what = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    // a folder's row folds and opens its layers, in the Layers panel and the Sequencer too
    if (line.kind === 'folder') { folderFold.toggle(line.folder.id); return; }
    if (line.kind === 'group') {
      if (what === 'fold') this.toggleTree(line.group.id);
      else { this.keys = []; followPick(this.engine, line.group.id); this.pickBlock(line, line.group); }
      return;
    }
    if (line.kind === 'points') {
      // a Points row's name picks all its point keys (Shift adds them to the pick), as a channel's name does
      const all = this.rowPoints(line);
      if (e.shiftKey) this.points = [...this.points, ...all.filter((p) => !this.isPointPicked(p))];
      else { this.keys = []; this.points = all; }
      this.pickBlock(line, line.owner);
      this.schedule();
      return;
    }
    if (line.kind === 'lane') {
      // a channel's name picks all its keys (Shift adds them to the pick): that property, ready to move, ease or save
      if (what === 'fold') { this.flipLane(line); return; }
      const all = this.rowKeys(line);
      this.keys = e.shiftKey ? tidyRefs([...this.keys, ...all]) : all;
      if (!e.shiftKey) this.points = [];
      this.pickBlock(line, line.owner);
      this.schedule();
      return;
    }
    if (what === 'fold') { this.toggleOpen(track.id); return; }
    if (this.scope) return;
    if (what === 'eye' && !line.inner) this.engine.run(track.hidden ? 'Show Layer' : 'Hide Layer', (m) => ops.setTrackHidden(m, track.id, !track.hidden));
    else if (what === 'lock' && !line.inner) this.engine.run(track.locked ? 'Unlock Layer' : 'Lock Layer', (m) => setTrackLocked(m, track.id, !track.locked));
    else if (!what) {
      // the layer and what is on it are one choice: the Playhead comes to it (Settings), and its block there is picked
      // with it (else its nearest)
      followPick(this.engine, null, track.id);
      const m = this.engine.movie;
      const c = this.blockOn({ ...line, kind: 'track', track } as Line, this.engine.frame) ?? (m ? blockOfLayer(m, track.id, this.engine.frame) : null);
      this.keys = [];
      if (c) this.pickBlock(line, c);
      else if (!line.inner) this.engine.selectOwn([], track.id);
    }
  }

  private rename(e: MouseEvent): void {
    const line = this.lineOfRow(e.target);
    if (line?.kind === 'folder' && !this.scope) {
      // the first click of the double-click folded it: open it again
      const f = line.folder;
      folderFold.set(f.id, false);
      void promptName(t('Rename Folder'), f.name).then((name) => { if (name) this.engine.run('Rename Folder', (m) => renameFolder(m, f.id, name)); });
      return;
    }
    if (!line || line.kind !== 'track' || line.inner || this.scope || (e.target as HTMLElement).closest('[data-act]')) return;
    const track = line.track;
    void promptName(t('Rename Layer'), track.name).then((name) => { if (name) this.engine.run('Rename Layer', (m) => ops.renameTrack(m, track.id, name)); });
  }

  /** A row's disclosure arrow: none, shut or open, written only when it changes. */
  private setFold(row: HTMLElement, state: 'none' | 'shut' | 'open', title: string): void {
    const fold = q<HTMLButtonElement>(row, '[data-act="fold"]');
    if (fold.dataset.state !== state) {
      fold.dataset.state = state;
      fold.innerHTML = state === 'none' ? '' : icon(state === 'open' ? 'chevronDown' : 'chevronRight', 12);
      fold.disabled = state === 'none';
    }
    setTitle(fold, title);
  }

  /** What a value's row reads at the Playhead, on the block there; empty where none of its blocks plays. */
  private valueNow(m: Movie, line: LaneLine): string {
    const f = this.engine.frame - line.base, c = line.owners.find((o) => f >= o.start && f <= blockEnd(o));
    const lane = c?.keys.find((l) => l.kind === line.lane), spec = channelSpec(line.lane, line.channel ?? '');
    const v = c && lane && spec ? evalLane(c, lane, f - c.start)[spec.id] : undefined;
    if (!c || !spec || v === undefined) return '';
    const n = Math.round(shownOf(spec, v, isScaleChannel(spec.id) ? fitBase(m, c) : 1) * 100) / 100;
    return `${Object.is(n, -0) ? 0 : n}${spec.unit === 'deg' ? '°' : spec.unit === '%' ? '%' : ''}`;
  }

  /** One name row per layer, group and opened key channel, reused by key; only what changed is written. */
  private patchNames(m: Movie, lines: Line[]): void {
    const seen = new Set<string>();
    const current = this.engine.selection.track;
    const picked = groupCtx.picked;
    const pickedTrack = picked ? this.trackHolding(m.tracks, picked) : null;
    const sel = new Set(this.engine.selection.content);
    let prev: HTMLElement | null = null;
    this.byKey.clear();
    for (const line of lines) {
      const track = line.track;
      const key = line.kind === 'lane' ? (line.channel === undefined ? laneKey(line) : `v:${track.id}:${line.inner && this.scope ? line.owner.id : ''}:${line.lane}:${line.channel}`) : line.kind === 'points' ? `p:${line.owner.id}:${line.row.path}` : line.kind === 'group' ? `g:${line.group.id}` : line.kind === 'folder' ? `f:${line.folder.id}` : `t:${track.id}`;
      seen.add(key);
      this.byKey.set(key, line);
      let row = this.rows.get(key);
      if (!row) {
        row = line.kind === 'folder'
          ? el(`<div class="fm-fr-row is-folder"><button class="fm-fr-ic fm-fr-fold" type="button" data-act="fold"></button><span class="fm-fr-gicon" aria-hidden="true"></span><span class="fm-fr-name"></span></div>`)
          : line.kind === 'lane' || line.kind === 'points'
          ? el(line.kind === 'points' ? `<div class="fm-fr-row is-lane"><span class="fm-fr-diamond" aria-hidden="true"></span><span class="fm-fr-name"></span></div>`
            : line.channel === undefined ? `<div class="fm-fr-row is-lane"><button class="fm-fr-ic fm-fr-fold" type="button" data-act="fold"></button><span class="fm-fr-diamond" aria-hidden="true"></span><span class="fm-fr-name"></span></div>`
              : `<div class="fm-fr-row is-lane is-value"><span class="fm-fr-name"></span><span class="fm-fr-val"></span></div>`)
          : line.kind === 'group'
            ? el(`<div class="fm-fr-row is-group"><button class="fm-fr-ic fm-fr-fold" type="button" data-act="fold"></button><span class="fm-fr-gicon" aria-hidden="true"></span><span class="fm-fr-name"></span></div>`)
            : el(`<div class="fm-fr-row is-head"><button class="fm-fr-ic fm-fr-fold" type="button" data-act="fold"></button><button class="fm-fr-ic" type="button" data-act="eye"></button><button class="fm-fr-ic" type="button" data-act="lock"></button><span class="fm-fr-name"></span></div>`);
        row.dataset.key = key;
        row.dataset.track = track.id;
        this.rows.set(key, row);
      }
      const want: ChildNode | null = prev ? prev.nextSibling : this.names.firstChild;
      if (want !== row) this.names.insertBefore(row, want);
      prev = row;
      const depth = String(line.depth);
      if (row.style.getPropertyValue('--depth') !== depth) row.style.setProperty('--depth', depth);
      // a folder's layers and their channels carry its color as a band at their start, set in from its row
      const fhl = line.fold ? line.fold.color ?? 'plain' : '';
      if ((row.dataset.fhl ?? '') !== fhl) { if (fhl) row.dataset.fhl = fhl; else delete row.dataset.fhl; }
      if (line.kind === 'folder') {
        const f = line.folder, shut = folderFold.isShut(f.id);
        this.setFold(row, shut ? 'shut' : 'open', t(shut ? 'Show its layers' : 'Hide its layers'));
        const gi = q(row, '.fm-fr-gicon');
        const gs = shut ? 'shut' : 'open';
        if (gi.dataset.state !== gs) { gi.dataset.state = gs; gi.innerHTML = icon(shut ? 'folder' : 'folderOpen', 12); }
        setText(q(row, '.fm-fr-name'), f.name);
        setTitle(row, t('Folder'));
        const hl = f.color ?? '';
        if ((row.dataset.hl ?? '') !== hl) { if (hl) row.dataset.hl = hl; else delete row.dataset.hl; }
        setClass(row, 'is-shut', shut);
        continue;
      }
      // the row that is current is the one the Stage's pick is on: a layer inside a group when a part is picked
      const onTrack = pickedTrack ? pickedTrack.id === track.id : !line.inner && track.id === current;
      if (line.kind === 'lane') {
        // an object's Line boil row says whose it is, first, since the column is narrow
        const label = t(kindSpec(line.lane).label), whose = isBoilLane(line.lane) ? vectorHooks.whose?.(line.owner, line.lane) ?? '' : '';
        if (line.channel !== undefined) {
          // one value of the channel: its name and what it is at the Playhead
          setText(q(row, '.fm-fr-name'), t(line.label ?? line.channel));
          setText(q(row, '.fm-fr-val'), this.valueNow(m, line));
          row.classList.toggle('is-current', onTrack);
          continue;
        }
        this.setFold(row, line.open === undefined ? 'none' : line.open ? 'open' : 'shut', line.open === undefined ? '' : tf(line.open ? 'Collapse {name}' : 'Expand {name}', { name: label }));
        setText(q(row, '.fm-fr-name'), whose ? `${whose} · ${label}` : label);
        setTitle(q(row, '.fm-fr-name'), whose ? `${whose} · ${label}` : label);
        row.classList.toggle('is-current', onTrack);
        continue;
      }
      if (line.kind === 'points') {
        // one row per animated path: its number in the drawing, and the drawing when the block has more than one
        const many = (line.owner.vec?.frames.length ?? 0) > 1;
        setText(q(row, '.fm-fr-name'), many ? tf('Points {n}, drawing {d}', { n: line.row.label, d: line.row.drawing + 1 }) : tf('Points {n}', { n: line.row.label }));
        row.classList.toggle('is-current', onTrack);
        continue;
      }
      if (line.kind === 'group') {
        const g = line.group, isGroup = g.kind === 'group';
        const kids = (isGroup && g.tracks.length > 0 && (this.all || !!this.scope)) || this.blockLanes(g).length > 0 || pointRows(g).length > 0, shown = this.blockOpen(g.id);
        this.setFold(row, kids ? (shown ? 'open' : 'shut') : 'none', !kids ? '' : isGroup ? t(shown ? 'Hide its layers' : 'Show its layers') : t(shown ? 'Hide its key channels' : 'Show its key channels'));
        const gi = q(row, '.fm-fr-gicon');
        const gk = !isGroup ? g.kind : g.character ? 'character' : g.symbol ? 'symbol' : 'group';
        if (gi.dataset.kind !== gk) { gi.dataset.kind = gk; gi.innerHTML = icon(!isGroup ? BLOCK_ICON[g.kind] ?? 'layers' : g.character ? 'character' : g.symbol ? 'smartObject' : 'group', 12); }
        setTitle(gi, t(KIND_LABEL[kindOf(g)]));
        setText(q(row, '.fm-fr-name'), g.name);
        row.classList.toggle('is-current', !picked && sel.has(g.id));
        continue;
      }
      const kids = this.hasChildren(track);
      const fold = this.scope ? (this.layerOpen(track.id) ? 'Hide its groups and keyed blocks' : 'Show its groups and keyed blocks') : (this.layerOpen(track.id) ? 'Hide its channels' : 'Show its channels');
      this.setFold(row, kids ? (this.layerOpen(track.id) ? 'open' : 'shut') : 'none', kids ? t(fold) : '');
      const hl = track.color ?? '';
      if ((row.dataset.hl ?? '') !== hl) { if (hl) row.dataset.hl = hl; else delete row.dataset.hl; }
      setClass(row, 'is-pinned', !!track.pinned && !this.all);
      setHidden(q(row, '[data-act="eye"]'), line.inner);
      setHidden(q(row, '[data-act="lock"]'), line.inner);
      // no tree: a layer inside a group says where it is in its name instead of an indent
      // a layer in a folder sits under the folder's own row, so its name stands alone
      const holder = line.inner && !this.scope ? groupOfTrack(m.tracks, track.id) : null;
      setText(q(row, '.fm-fr-name'), holder ? `${layerName(m, holder.id)} / ${track.name}` : track.name);
      const eye = q<HTMLButtonElement>(row, '[data-act="eye"]');
      const lock = q<HTMLButtonElement>(row, '[data-act="lock"]');
      const eyeState = track.hidden ? 'off' : 'on';
      if (eye.dataset.state !== eyeState) { eye.dataset.state = eyeState; eye.innerHTML = icon(track.hidden ? 'eyeOff' : 'eye', 13); }
      const lockState = track.locked ? 'on' : 'off';
      if (lock.dataset.state !== lockState) { lock.dataset.state = lockState; lock.innerHTML = icon(track.locked ? 'lock' : 'unlock', 13); }
      setTitle(eye, t(track.hidden ? 'Show Layer' : 'Hide Layer'));
      setTitle(lock, t(track.locked ? 'Unlock Layer' : 'Lock Layer'));
      row.classList.toggle('is-current', onTrack);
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
      setClass(b, 'is-on', !off && this.isOn(b.dataset.run ?? ''));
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
    this.prune();
    const open = this.scoped();
    const pick = this.scope ? null : groupCtx.picked;
    if (pick !== this.revealed) { this.revealed = pick; if (pick) this.reveal(m, pick); }
    const rows = this.lines();
    this.patchNames(m, rows);
    this.patchBar();
    setHidden(this.crumb, !open);
    if (open) setText(q(this.crumb, '.fm-fr-scope'), layerName(m, open.id));
    this.root.classList.toggle('is-scoped', !!open);
    this.root.classList.toggle('is-focus', !open && !this.all);
    setText(this.readout, `${timecode(this.engine.frame, m.fps)} · ${this.engine.frame + 1} / ${m.duration} · ${m.fps} ${t('fps')}`);
    const cs = getComputedStyle(this.root);
    const col = (name: string): string => cs.getPropertyValue(name).trim() || '#888';
    const ink = col('--text-primary'), muted = col('--text-muted'), line = col('--border-color'), accent = col('--accent-color'), lane = col('--bg-tertiary'), alt = col('--bg-secondary'), red = col('--danger'), cel = col('--fm-fr-cel');
    // a shorter movie, or a wider panel, never leaves the cells narrower than the whole movie in view
    CELL = Math.max(CELL, scaleFloor(m.duration, this.scroller.clientWidth, CELL_MIN));
    const narrow = CELL < CELL_MIN;
    const width = m.duration * CELL;
    const height = Math.max(rows.length * ROW, 1);
    const sw = `${width}px`, sh = `${height + HEAD}px`;
    if (this.spacer.style.width !== sw) this.spacer.style.width = sw;
    if (this.spacer.style.height !== sh) this.spacer.style.height = sh;
    const vw = this.scroller.clientWidth, vh = Math.max(0, this.scroller.clientHeight - HEAD);
    this.revealPicked(m, rows, vw, vh);
    const x0 = this.scroller.scrollLeft, y0 = this.scroller.scrollTop;
    const first = Math.floor(x0 / CELL), lastVis = Math.min(m.duration - 1, Math.ceil((x0 + vw) / CELL));
    const base = m.fps >= 20 ? 5 : 4;
    // narrow cells number fewer marks, whole seconds when they are narrowest, so the numbers never run into each other
    const step = markStep(base, m.fps, CELL, narrow ? 44 : 28);

    const h = this.size(this.head, vw, HEAD);
    h.clearRect(0, 0, vw, HEAD);
    h.fillStyle = alt; h.fillRect(0, 0, vw, HEAD);
    h.font = `10px ${cs.fontFamily}`; h.textBaseline = 'middle';
    for (let f = narrow ? Math.max(step, Math.floor(first / step) * step) - 1 : first; f <= lastVis; f += narrow ? step : 1) {
      const x = f * CELL - x0;
      const major = narrow || (f + 1) % step === 0 || f === 0;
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
    const picked = this.pickedIds();
    const diamond = (cx: number, cy: number, r: number, fill: string, hollow = false): void => {
      b.beginPath(); b.moveTo(cx, cy - r); b.lineTo(cx + r, cy); b.lineTo(cx, cy + r); b.lineTo(cx - r, cy); b.closePath();
      if (hollow) { b.strokeStyle = fill; b.lineWidth = 1.2; b.stroke(); } else { b.fillStyle = fill; b.fill(); }
    };
    b.font = `10px ${cs.fontFamily}`; b.textBaseline = 'middle';
    const inks = new Map<string, string>();
    const inkOf = (f: LayerFolder): string => { let v = inks.get(f.id); if (!v) { v = folderInk(f, cs); inks.set(f.id, v); } return v; };
    for (let r = firstRow; r <= lastRow; r++) {
      const row = rows[r], track = row.track;
      const y = r * ROW - y0;
      b.globalAlpha = track.hidden && row.kind !== 'folder' ? 0.45 : 1;
      if (narrow) {
        const xb = Math.min(vw, m.duration * CELL - x0);
        b.fillStyle = row.kind === 'lane' || row.kind === 'points' ? lane : alt;
        b.fillRect(0, y, xb, ROW - 1);
        b.fillStyle = lane;
        for (let f = Math.max(step, Math.floor(first / step) * step) - 1; f <= lastVis; f += step) b.fillRect(Math.round((f + 1) * CELL - x0) - 1, y, 1, ROW - 1);
      } else for (let f = first; f <= lastVis; f++) {
        const x = f * CELL - x0;
        b.fillStyle = row.kind === 'lane' || row.kind === 'points' ? lane : (f + 1) % step === 0 ? lane : alt;
        b.fillRect(x, y, CELL - 1, ROW - 1);
      }
      if (row.kind === 'folder') {
        // a folder's row: its color across the frames, and, folded, a thin mark where each of its layers has a block
        const ink = inkOf(row.folder), xa = Math.max(0, first * CELL - x0), xb = Math.min(vw, (lastVis + 1) * CELL - x0);
        b.fillStyle = ink;
        b.globalAlpha = 0.26; b.fillRect(xa, y, xb - xa, ROW - 1);
        b.globalAlpha = 0.9; b.fillRect(xa, y + ROW - 3, xb - xa, 2);
        if (folderFold.isShut(row.folder.id)) {
          b.globalAlpha = 0.75; b.fillStyle = ink;
          for (const t2 of m.tracks) {
            if (t2.folder !== row.folder.id) continue;
            for (const c of t2.content) {
              const sx = Math.max(xa, c.start * CELL - x0), ex = Math.min(xb, (c.start + c.duration) * CELL - x0);
              if (ex > sx) b.fillRect(sx, y + ROW / 2 - 2, ex - sx - 1, 4);
            }
          }
        }
        b.globalAlpha = 1;
        continue;
      }
      if (row.fold) {
        // a folder's layer: a light wash of the folder's color across its frames
        const xa = Math.max(0, first * CELL - x0), xb = Math.min(vw, (lastVis + 1) * CELL - x0);
        b.fillStyle = inkOf(row.fold);
        b.globalAlpha = 0.09; b.fillRect(xa, y, xb - xa, ROW - 1);
        b.globalAlpha = track.hidden ? 0.45 : 1;
      }
      if (row.kind === 'points') {
        // an animated path: its keys as marks (diamond linear, circle smooth, square hold), joined where it moves
        const c = row.owner, cy = y + ROW / 2, at0 = row.base + c.start;
        const ks = row.row.keys.filter((k) => k.at >= 0 && k.at < c.duration);
        const xs = ks.map((k) => (at0 + k.at) * CELL - x0 + CELL / 2);
        const tone = picked.has(c.id) ? accent : muted;
        b.strokeStyle = tone; b.lineWidth = 1.2;
        for (let i = 0; i + 1 < ks.length; i++) {
          b.globalAlpha = (track.hidden ? 0.45 : 1) * 0.7;
          b.beginPath();
          if (ks[i].ease === 'hold') b.setLineDash([3, 3]);
          b.moveTo(xs[i], cy); b.lineTo(xs[i + 1], cy); b.stroke();
          b.setLineDash([]);
        }
        b.globalAlpha = track.hidden ? 0.45 : 1;
        ks.forEach((k, i) => {
          if (!k.loop) return;
          const step = k.frame - loopStart(row.row.keys, k), to = Math.min(row.row.end, ks[i + 1]?.at ?? row.row.end);
          if (step > 0) drawLoop(b, xs[i], (at0 + to) * CELL - x0, step * CELL, cy, ROW - 9, tone, k.loop.mode);
        });
        ks.forEach((k, i) => {
          if (at0 + k.at < first - 1 || at0 + k.at > lastVis + 1) return;
          const on = this.isPointPicked({ block: c.id, path: row.row.path, drawing: row.row.drawing, frame: k.frame });
          const fill = on ? accent : picked.has(c.id) ? ink : muted;
          const r = on ? KEY_R + 1 : KEY_R;
          if (k.ease === 'hold') { b.fillStyle = fill; b.fillRect(xs[i] - r + 1, cy - r + 1, 2 * r - 2, 2 * r - 2); }
          else if (k.ease === 'linear') diamond(xs[i], cy, r, fill);
          else { b.beginPath(); b.arc(xs[i], cy, r - 0.5, 0, Math.PI * 2); b.fillStyle = fill; b.fill(); }
          if (on) { b.strokeStyle = ink; b.lineWidth = 1; b.beginPath(); b.arc(xs[i], cy, r + 2, 0, Math.PI * 2); b.stroke(); }
        });
        continue;
      }
      if (row.kind === 'lane') {
        // a channel row: its block's keys of this lane, joined by a line where the value moves between them
        for (const c of row.owners) {
          const kl = c.keys.find((l) => l.kind === row.lane);
          if (!kl) continue;
          const frames = laneFrames(kl, row.channel).filter((f) => f >= 0 && f < c.duration);
          if (!frames.length) continue;
          const cy = y + ROW / 2;
          const at0 = row.base + c.start;
          const xs = frames.map((f) => (at0 + f) * CELL - x0 + CELL / 2);
          // the channel is one continuous track: a band across the keyed stretch, and in each span between two keys
          // the shape of its easing (rising from the left key to the right one), dashed and flat for a hold
          const lo = xs[0], hiX = xs[xs.length - 1];
          b.fillStyle = picked.has(c.id) ? accent : muted;
          b.globalAlpha = (track.hidden ? 0.45 : 1) * 0.12;
          if (xs.length > 1) b.fillRect(lo, y + 4, hiX - lo, ROW - 9);
          b.globalAlpha = track.hidden ? 0.45 : 1;
          for (const s of loopSpans(kl, c.duration, row.channel)) {
            const xk = (at0 + s.from) * CELL - x0 + CELL / 2;
            drawLoop(b, xk, (at0 + s.to) * CELL - x0 + (s.to < c.duration ? CELL / 2 : 0), (s.from - s.start) * CELL, cy, ROW - 9, picked.has(c.id) ? accent : muted, s.mode);
          }
          b.globalAlpha = (track.hidden ? 0.45 : 1) * 0.7;
          b.strokeStyle = picked.has(c.id) ? accent : muted;
          b.lineWidth = 1.2;
          for (let i = 0; i + 1 < frames.length; i++) {
            const xa = xs[i], xb = xs[i + 1];
            if (xb < 0 || xa > vw) continue;
            const ease = keyEase(c, row.lane, frames[i], row.channel) ?? 'linear';
            const top = cy - 6, bot = cy + 6;
            b.beginPath();
            if (ease === 'hold') { b.setLineDash([3, 3]); b.moveTo(xa, bot); b.lineTo(xb, bot); b.lineTo(xb, top); }
            else { const curve = easeCurve(ease); for (let s = 0; s <= 16; s++) { const u = s / 16; const px2 = xa + (xb - xa) * u, py2 = bot - (bot - top) * curve(u); if (s) b.lineTo(px2, py2); else b.moveTo(px2, py2); } }
            b.stroke();
            b.setLineDash([]);
          }
          b.globalAlpha = track.hidden ? 0.45 : 1;
          frames.forEach((f, i) => {
            if (at0 + f < first - 1 || at0 + f > lastVis + 1) return;
            const on = this.isPicked(rowKey(c, row, f));
            const fill = on ? accent : picked.has(c.id) ? ink : muted;
            const r = on ? KEY_R + 1 : KEY_R;
            // the key's mark says its easing: a diamond for linear, a square for hold, a circle for a smooth one
            const ease = keyEase(c, row.lane, f, row.channel) ?? 'linear';
            // Line boil: a filled square starts the boil, a hollow one stops it (0.98.0)
            if (isBoilLane(row.lane) && isBoilStop(c, row.lane, f)) { b.strokeStyle = fill; b.lineWidth = 1.5; b.strokeRect(xs[i] - r + 1.75, cy - r + 1.75, 2 * r - 3.5, 2 * r - 3.5); }
            else if (ease === 'hold' || isBoilLane(row.lane)) { b.fillStyle = fill; b.fillRect(xs[i] - r + 1, cy - r + 1, 2 * r - 2, 2 * r - 2); }
            else if (ease === 'linear') diamond(xs[i], cy, r, fill);
            else { b.beginPath(); b.arc(xs[i], cy, r - 0.5, 0, Math.PI * 2); b.fillStyle = fill; b.fill(); }
            if (on) { b.strokeStyle = ink; b.lineWidth = 1; b.beginPath(); b.arc(xs[i], cy, r + 2, 0, Math.PI * 2); b.stroke(); }
          });
        }
        continue;
      }
      // a group row shows its group's span only; a layer row shows its blocks at the frames they play at
      for (const raw of row.kind === 'group' ? [row.group] : track.content) {
        const c = row.base ? { ...raw, start: raw.start + row.base } : raw;
        const last = blockEnd(c);
        if (last < first || c.start > lastVis) continue;
        const sx = c.start * CELL - x0, ex = (last + 1) * CELL - x0;
        const sel = picked.has(c.id);
        const keyed = c.keys.length > 0;
        b.fillStyle = sel ? accent : keyed ? accent : ink;
        b.globalAlpha = (track.hidden ? 0.45 : 1) * (sel ? 0.55 : keyed ? 0.22 : 0.14);
        b.fillRect(sx, y + 1, Math.max(1, ex - sx - 1), ROW - 3);
        const base = track.hidden ? 0.45 : 1;
        b.globalAlpha = base;
        const cy = y + ROW / 2;
        // a layer's header is inert: its blocks show their spans and drawings, and their keys show on the block's own row
        const keyFrames = row.kind !== 'group' ? [] : [...new Set(c.keys.flatMap((l) => laneFrames(l)).map((f) => c.start + f))].filter((f) => f >= c.start && f <= last).sort((a, b2) => a - b2);
        const ex2 = exposures(c, lastVis);
        let nextMark = last;
        if (ex2.length) {
          // frame by frame: each drawing is its own cel, edged and shaded every other one, with a square where it
          // starts (filled for a drawing, outlined for an empty one) and a thin bar while it holds; no pictures
          let mark = -Infinity;
          for (const xp of ex2) {
            if (xp.to < first || xp.from > lastVis) continue;
            const x1 = xp.from * CELL - x0, x2 = (xp.to + 1) * CELL - x0;
            // narrow cells: a drawing whose square would lie over the last one is left out until zoomed in
            if (narrow) { if (x1 - mark < 9) continue; mark = x1; }
            if (xp.n % 2 === 0) { b.fillStyle = ink; b.globalAlpha = base * 0.08; b.fillRect(x1, y + 1, Math.max(0, x2 - x1 - 1), ROW - 3); b.globalAlpha = base; }
            b.fillStyle = ink; b.globalAlpha = base * 0.55; b.fillRect(x1, y + 1, 1, ROW - 3);
            if (x2 - x1 > CELL + 2) { b.globalAlpha = base * 0.4; b.fillRect(x1 + CELL - 1, cy - 0.5, x2 - x1 - CELL - 2, 1); }
            b.globalAlpha = base;
            const sq = 7, sxq = x1 + (CELL - sq) / 2, syq = cy - sq / 2;
            b.fillStyle = cel; b.fillRect(sxq, syq, sq, sq);
            b.strokeStyle = ink; b.lineWidth = 1;
            b.strokeRect(sxq + 0.5, syq + 0.5, sq - 1, sq - 1);
            if (xp.blank) { b.fillStyle = alt; b.fillRect(sxq + 1.5, syq + 1.5, sq - 3, sq - 3); }
          }
          nextMark = c.start;
          // keys of a drawing block sit under its exposures
          for (const f of keyFrames) if (f >= first && f <= lastVis) diamond(f * CELL - x0 + CELL / 2, y + ROW - 6, this.keys.some((k) => k.id === raw.id && c.start + k.frame === f) ? 4 : 3, accent);
        } else {
          if (!keyFrames.includes(c.start) && c.start >= first) { b.beginPath(); b.arc(c.start * CELL - x0 + CELL / 2, cy, 3.2, 0, Math.PI * 2); b.fillStyle = ink; b.fill(); }
          for (const f of keyFrames) if (f >= first - 1 && f <= lastVis + 1) diamond(f * CELL - x0 + CELL / 2, cy, KEY_R, this.keys.some((k) => k.id === raw.id && c.start + k.frame === f) ? accent : ink);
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
    const lz = this.lasso;
    if (lz) {
      const lx = Math.min(lz.x0, lz.x1) - x0, ly = Math.min(lz.y0, lz.y1) - y0, lw = Math.abs(lz.x1 - lz.x0), lh = Math.abs(lz.y1 - lz.y0);
      b.fillStyle = accent; b.globalAlpha = 0.12; b.fillRect(lx, ly, lw, lh);
      b.globalAlpha = 1; b.strokeStyle = accent; b.lineWidth = 1; b.setLineDash([4, 3]); b.strokeRect(lx + 0.5, ly + 0.5, lw, lh); b.setLineDash([]);
    }
    const sk = this.stretch?.s;
    if (sk) {
      // the stretch's bracket along the top: from the end that stays to the end being dragged
      const a = Math.min(sk.anchor, sk.cur) * CELL - x0 + CELL / 2, z = Math.max(sk.anchor, sk.cur) * CELL - x0 + CELL / 2;
      b.strokeStyle = accent; b.lineWidth = 1.5; b.beginPath();
      b.moveTo(a + 0.5, 8); b.lineTo(a + 0.5, 2.5); b.lineTo(z + 0.5, 2.5); b.lineTo(z + 0.5, 8); b.stroke();
    }
    const hn = this.hint;
    if (hn) {
      // where a dragged Library row would land: its row lit, and the frames it would take outlined (a new layer under the last)
      const hy = hn.row * ROW - y0;
      b.fillStyle = accent; b.globalAlpha = 0.08; b.fillRect(0, hy, vw, ROW - 1);
      const hx = hn.frame * CELL - x0, hw = (hn.block ? 1 : hn.len) * CELL;
      b.globalAlpha = 0.25; b.fillRect(hx, hy + 2, hw - 1, ROW - 5);
      b.globalAlpha = 1; b.strokeStyle = accent; b.lineWidth = 1.5; b.setLineDash(hn.row >= rows.length ? [4, 3] : []);
      b.strokeRect(hx + 0.75, hy + 2.75, hw - 2.5, ROW - 6.5); b.setLineDash([]);
      if (hn.row >= rows.length) { b.fillStyle = muted; b.fillText(t('New layer'), Math.max(4, hx + hw + 6), hy + ROW / 2); }
    }
    b.fillStyle = red; b.fillRect(px + CELL / 2 - 0.5, 0, 1, vh);
    if (this.engine.playing && (px < 0 || px > vw - CELL)) this.scroller.scrollLeft = Math.max(0, this.engine.frame * CELL - vw / 3);
  }
}
