// Draw & Paint (Phase 4) and the Flipbook frame view (Phase 5): a full-area
// canvas over the main screen with floating chrome. The open Drawing (or one
// Flipbook frame) lives in a PaintDoc; strokes, fills and transforms edit its
// rasters and its own undo; Done (or moving to another frame) encodes the
// changed layers to pixel assets and writes them to the movie in one step.

import type { Engine } from '../engine/engine';
import { autoDrawingMode } from '../engine/auto-drawing';
import { planFlipDrawing } from '../engine/flip-auto';
import * as flipOps from '../engine/flip-ops';
import type { Step } from '../engine/history';
import { playStep, type PlayState } from '@formai/vector/motion/clock';
import { hasRowMask as flipHasRowMask, hasRowMix as flipHasRowMix, RowPreview } from '../engine/flip-draw';
import { blendCanvasOnto, isPixelBlend } from '../engine/blend';
import { flipIndexAt, flipLength, flipStartOf, uid } from '../engine/model';
import { groupCtx } from '../engine/group-ctx';
import { innerBase, updateAny } from '../engine/group-inner-ops';
import { localFrame } from '../engine/span';
import { pathTo } from '../engine/split-around';
import { findContent } from '../engine/transform';
import { textFieldFocused } from './native-menu';
import { undoScope, type UndoScope } from './undo-scope';
import { PaintScene } from './paint-scene';
import { BLEND_OP, type Renderer } from '../engine/render';
import type { Content, DrawingLayer, Movie, OnionSettings } from '../engine/types';
import { BRUSHES, DEFAULT_ERASE, DEFAULT_PAINT, DEFAULT_SMUDGE, brushById, stabilizationRope } from '../paint/brushes';
import { PaintDoc } from '../paint/doc';
import { historyNotice, type PaintEntry } from '../paint/history';
import { baseDiameter, setPressureCurve } from '../paint/dynamics';
import { defaultSlider, engineSize, stepSlider } from './paint-size';
import { drawBubble } from './paint-bubble';
import { anyDialogOpen, confirmAction } from './dialogs';
import { menuTakes } from './menu';
import { DWELL_MS, DWELL_WET_MS, QuickShapeCtl } from './paint-quick';
import type { Pt } from '../paint/quickshape';
import { PenInput } from '../paint/input';
import { Stroke } from '../paint/stroke';
import { PumpedStroke } from '../paint/pump';
import { dries } from '../paint/wet-dry';
import { paintBridge, RemoteStroke } from './paint-bridge';
import type { Brush, Mask, PaintTool, PixelPatch, Point, Raster, Rect, RGB } from '../paint/types';
import { BrushPanel } from './brush-panel';
import { ColourPanel } from './colour-panel';
import { el, q, setClass, setDisabled, setHidden, setStyleVar, setText, setTitle } from './dom';
import { t as tr } from './i18n';
import { tf } from './i18n-fill';
import { ProgressChip } from './paint-progress';
import { historyLabel } from './history-label';
import { FlipStrip, type StripHost } from './flip-strip';
import { underlayView } from './flip-underlay';
import { CropResizeDialog, bakeCanvas } from './paint-crop';
import { CropSurface } from './paint-crop-surface';
import { canvasOf, hasCanvas } from '../engine/canvas';
import { animate } from '../engine/keys';
import { FlipMini } from './flip-mini';
import { icon } from './icons';
import { LayersPanel } from './layers-panel';
import { PaintSettings, loadPaintPrefs, savePaintPrefs, type PaintPrefs } from './paint-settings';
import { gesturePrefsNow } from './gestures';
import { PaintTools, type Interaction, type ToolHost } from './paint-tools';
import { ColourDrop } from './paint-drop';
import { paintHint } from './paint-hint';
import { PAINT_ICONS } from './paint-icons';
import { HoldRepeat, SpinDrag, TriSwipe, resetRotation } from './paint-gestures';
import { Loupe } from './paint-loupe';
import { flatStroke, PredictTail } from './paint-predict';
import { anchorOffset, canvasToScreen, isQuickPinchIn, panDelta, pinchView, rotBounds, screenToCanvas, unrotate, wrapAngle } from '../paint/viewmath';
import { toast } from './toast';
import { BrushSlots } from './brush-slots';
import { wireSlider, type SliderKind } from './paint-sliders';
import { wireBrushDrop } from './brush-drop';
import { PaintClip } from './paint-clip';
import { FeelPopover, FeelStore } from './paint-feel';
import { PaintCursorLayer } from './paint-cursor';
import { mountPaintOverflow } from './paint-narrow';
import { paintCommandDefs, paintCommandFor, type PaintCmdId } from './paint-keys';
import { ROLL_NAME, brushScale } from '../paint/feel';
import type { BarrelAction } from '../paint/pen-arbiter';
import { hoverPreviewOff, pencilRoll } from '../platform/ipad-pencil';
import { setPressureGamma } from '../paint/dynamics';
import { formatKeys, type Command, type Commands } from './commands';
import { decodeTiff } from '../media/tiff-decode';
import { decodeTga } from '../media/tga-decode';
import { memory } from '../platform/ipad-memory';

interface BrushState { size: number; opacity: number; /** Smudge only: how far the smear carries (the brush's pickup is 1 minus this). */ strength?: number }

interface QueuedDown { e: PointerEvent; moves: PointerEvent[]; released: PointerEvent | null; /** Zoom, place and turn of the picture at the press. */ view: { scale: number; ox: number; oy: number; rot: number } }

/** A Flipbook frame that a stroke added: its id, the frame open before it, its picture, and its movie step (in the undo or the redo list). */
interface AutoFrame { id: string; from: string; doc: PaintDoc; step: Step | undefined; saved: boolean }

/** What a movie step made while the studio is open was made on: the picture then open and its newest stroke, so that Undo takes strokes and steps
 *  in the order they were made. `save`: the step is a save of strokes of that picture, made after the stroke `from`. */
interface StepMark { doc: PaintDoc | null; top: PaintEntry | null; save?: { key: string; from: PaintEntry | null } }

/** Row and place of a Flipbook's frame by its id; a Drawing has only one. */
function placeOf(c: Content, key: string): { row: number; index: number } | null {
  if (c.kind !== 'flipbook') return { row: 0, index: 0 };
  for (let row = 0; row < c.flip.length; row++) {
    const index = c.flip[row].frames.findIndex((f) => f.id === key);
    if (index >= 0) return { row, index };
  }
  return null;
}

/** Milliseconds of stamping one pointer event or frame may spend before the rest of the queued samples wait for the next frame. */
const PUMP_MS = 6;
/** A pencil-like brush of the Animation library: the first brush of a fresh install. */
const START_PAINT = 'an-sketch-lead-stub';
const STATE_KEY = 'formmorpheus.paint.brushes';
const TOOL_KEY = 'formmorpheus.paint.tools';

let filterOk: boolean | null = null;
/** Whether canvas filters work here: the property must exist and keep what is written (some engines hide it behind a flag). */
function canvasFilter(ctx: CanvasRenderingContext2D): boolean {
  if (filterOk !== null) return filterOk;
  try {
    const g = ctx as CanvasRenderingContext2D & { filter?: string };
    const old = g.filter;
    filterOk = 'filter' in ctx;
    if (filterOk) { g.filter = 'blur(1px)'; filterOk = g.filter === 'blur(1px)'; g.filter = old ?? 'none'; }
  } catch { filterOk = false; }
  return filterOk;
}

function readJson<T>(key: string, fallback: T): T {
  try { const raw = localStorage.getItem(key); return raw ? { ...fallback, ...(JSON.parse(raw) as T) } : fallback; } catch { return fallback; }
}
function writeJson(key: string, v: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* this session only */ }
}

const TEMPLATE = `<div class="fm-paint" hidden>
<canvas class="fm-paint-canvas"></canvas>
<div class="fm-paint-bar">
  <button class="fm-paint-mode" type="button" title="Finish (Enter); double-click to finish at once"><span class="fm-paint-mode-icon"></span><span class="fm-paint-mode-name">Drawing</span></button>
  <div class="fm-paint-words">
    <button class="fm-paint-word" type="button" data-w="settings">Settings</button>
    <button class="fm-paint-word" type="button" data-w="filters">Filters</button>
    <button class="fm-paint-word" type="button" data-w="select">Select</button>
    <button class="fm-paint-word" type="button" data-w="transform">Transform</button>
    <button class="fm-paint-word" type="button" data-w="scene" aria-pressed="true" title="Show the rest of the movie under and over the picture while you paint">Movie</button>
    <button class="fm-paint-word" type="button" data-w="timeline" aria-pressed="true" title="Keep the Timeline under the picture, or paint on the whole window">Timeline</button>
  </div>
  <div class="fm-paint-frame-label"></div>
  <div class="fm-paint-tools">
    <button class="fm-paint-tool" type="button" data-tool="paint" title="Paint (B); click again for brushes">${icon('paintbrush', 24)}</button>
    <button class="fm-paint-tool" type="button" data-tool="smudge" title="Smudge (S); click again for brushes">${icon('smudge', 24)}</button>
    <button class="fm-paint-tool" type="button" data-tool="erase" title="Erase (E); click again for brushes">${icon('eraser', 24)}</button>
    <button class="fm-paint-tool" type="button" data-tool="layers" title="Drawing layers (L)">${icon('layers', 24)}</button>
    <button class="fm-paint-colour" type="button" title="Color: click to open, hold for the previous color, drag onto the canvas to fill"><span></span></button>
    <button class="fm-paint-tool fm-paint-tool-extra" type="button" data-tool="eyedropper" title="Eyedropper (I, or hold Alt): click the picture to pick a color">${PAINT_ICONS.eyedropper}</button>
    <button class="fm-paint-tool fm-paint-tool-extra" type="button" data-tool="fill" title="Fill (G): click an area to fill it, drag sideways for the threshold; click again to stop">${PAINT_ICONS.bucket}</button>
  </div>
</div>
<div class="fm-paint-side">
  <div class="fm-paint-slider" data-s="size" title="Brush size ([ and ])"><div class="fm-paint-slider-fill"></div><div class="fm-paint-slider-thumb"></div></div>
  <div class="fm-paint-slider" data-s="opacity" title="Brush opacity"><div class="fm-paint-slider-fill"></div><div class="fm-paint-slider-thumb"></div></div>
  <div class="fm-paint-slider fm-paint-slider-short" data-s="strength" title="Smudge strength" hidden><div class="fm-paint-slider-fill"></div><div class="fm-paint-slider-thumb"></div></div>
  <button class="fm-paint-side-btn" type="button" data-a="undo" title="Undo (${formatKeys('Mod+Z')}, two-finger tap)">${icon('undo', 18)}</button>
  <button class="fm-paint-side-btn" type="button" data-a="redo" title="Redo (${formatKeys('Shift+Mod+Z')}, three-finger tap)">${icon('redo', 18)}</button>
</div>
<div class="fm-paint-hud" hidden title="Tap + to store this value, tap a marker to recall it, hold a marker to store here. Drag sideways, or hold Alt, for fine control."><div class="fm-paint-hud-title"></div><canvas class="fm-paint-hud-dot" width="320" height="112"></canvas>
  <div class="fm-paint-hud-mem"><button type="button" class="fm-paint-hud-btn" data-h="minus" title="Reset the marker at this value" aria-label="Reset marker"><svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 7h8"/></svg></button><span class="fm-paint-hud-hint">Markers</span><button type="button" class="fm-paint-hud-btn" data-h="plus" title="Store this value in the next marker" aria-label="Store in a marker"><svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 7h8M7 3v8"/></svg></button></div>
</div>
<div class="fm-paint-toast" hidden></div>
<div class="fm-paint-menu fm-pop" hidden>
  <button class="fm-pop-row" type="button" data-m="done"><span class="fm-paint-menu-finish">Finish Drawing</span></button>
  <button class="fm-pop-row" type="button" data-m="help-toggle">Help<span class="fm-paint-menu-arrow">${icon('chevronRight', 12)}</span></button>
  <div class="fm-paint-menu-sub" hidden>
    <button class="fm-pop-row" type="button" data-m="help-center">Help Center</button>
    <button class="fm-pop-row" type="button" data-m="help">Handbook</button>
  </div>
  <div class="fm-pop-sep"></div>
  <button class="fm-pop-row fm-paint-menu-danger" type="button" data-m="cancel">Discard changes</button>
</div>
</div>`;

export interface PaintViewDeps {
  engine: Engine;
  renderer: Renderer;
  onOpenChange: (open: boolean) => void;
  /** The Timeline kept under the picture, or the picture on the whole window. */
  onTimeline?: (on: boolean) => void;
  /** The movie's sound, played along with the frame strip. */
  sound?: { play(movie: Movie, frame: number, direction: 1 | -1): void; stop(): void; now(): number };
}

/** Whether the focus is in the Timeline or a panel that stays in use beside the picture (Raster Studio). */
export const besidePaint = (t: Element | null): boolean => !!t?.closest('.has-paint-tl .fm-main > :not(.fm-paint):not(.fm-stage-wrap)');

/** What the Raster Studio shows round the picture, kept from one time to the next. */
const ROUND_KEY = 'formmorpheus.paint.round';
const loadRound = (): { scene: boolean; timeline: boolean } => {
  // on a tablet, or a window too low for both, the picture starts on the whole window
  const had = { scene: true, timeline: window.innerHeight >= 760 && window.innerWidth >= 1100 && !window.matchMedia?.('(pointer: coarse)').matches };
  try { return { ...had, ...(JSON.parse(localStorage.getItem(ROUND_KEY) ?? '{}') as Partial<typeof had>) }; } catch { return had; }
};

export class PaintView {
  readonly root: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly engine: Engine;
  private readonly renderer: Renderer;
  private readonly deps: PaintViewDeps;
  private readonly round = loadRound();
  private readonly scene: PaintScene;

  private contentId: string | null = null;
  private row = 0;
  private index = 0;
  private doc: PaintDoc | null = null;
  /** The frame (or Drawing) `doc` was opened for. */
  private docKey = '';
  private busy = false;
  /** Strokes that began while a frame was switching, in order: replayed when the frame is ready. */
  private queued: QueuedDown[] = [];
  /** The waiting stroke being replayed now. */
  private replaying: QueuedDown | null = null;
  /** The frame a stroke added (engine/flip-auto.ts): its movie step takes the first save with it and goes when its last stroke is undone. */
  private auto: AutoFrame | null = null;
  /** The same after that Undo, for Redo. */
  private autoBack: AutoFrame | null = null;
  /** Pictures kept open beside the current one, so that Undo and Redo of an added frame show at once. */
  private readonly kept = new Set<string>();

  private tool: PaintTool = 'paint';
  private brushIds: Record<PaintTool, string>;
  private brushStates: Record<string, BrushState>;
  private prefs: PaintPrefs;
  private selection: Mask | null = null;
  private outline: Point[][] = [];
  private maskOverlay: OffscreenCanvas | null = null;

  private view = { scale: 1, ox: 0, oy: 0, rot: 0 };
  private cssW = 0;
  private cssH = 0;
  private dpr = 1;
  private frameReq = 0;
  private dirty: Rect | null = null;
  private full = true;
  private cursor: Point | null = null;

  private readonly input: PenInput;
  private stroke: PumpedStroke | RemoteStroke | null = null;
  /** The stroke the paint Worker is stamping, until its last pixels have landed. */
  private remote: RemoteStroke | null = null;
  private aheadNow: Parameters<Stroke['add']>[0][] = [];
  /** Frame request that stamps the samples a slow stroke left queued (paint/pump.ts). */
  private pumpReq = 0;
  /** Paint target of the live stroke: a layer id, or `mask:<id>` while a mask is painted. */
  private strokeId = '';
  /** Markers for the four remembered size and opacity values of the brush. */
  private slots: BrushSlots | null = null;
  /** The finger held for the square/circle snap of a selection drag, -1 when none. */
  private snapPointer = -1;
  /** Settles when the last stroke's pixels have landed and been committed (tools that read the layer wait on it). */
  private landing: Promise<void> | null = null;
  private readonly progress = new ProgressChip();
  private strokePointer = -1;
  /** Painting while the strip's scrub wheel is held: the pen that was painting when the frame changed, and its last move. */
  private resumePointer = -1;
  private lastStrokeMove: PointerEvent | null = null;
  /** Moves fed to the live stroke since it began (a pen cancel with some keeps the stroke). */
  private strokeMoves = 0;
  /** Set once a hint about the missing preview filter has been shown. */
  private filterSaid = false;
  private readonly touches = new Map<number, { x: number; y: number; t: number; moved: boolean }>();
  private gesture: { d: number; ang: number; cx: number; cy: number; scale: number; rot: number; anchor: Point; d0: number; count: number; t: number; moved: boolean } | null = null;
  private pan: { x: number; y: number; ox: number; oy: number; id: number } | null = null;
  private space = false;
  private drop: { id: number; x: number; y: number; dragging: boolean; wait: number; px: number; py: number; hold: number; held: boolean } | null = null;
  private readonly spin = new SpinDrag();
  private readonly holdUndoBtn = new HoldRepeat(420, 80);
  private readonly holdRedoBtn = new HoldRepeat(420, 80);
  private readonly holdTouch = new HoldRepeat(450, 110);
  private pickHold: { id: number; x: number; y: number; timer: number } | null = null;
  private readonly tail = new PredictTail();
  private tailFrom: Point | null = null;
  private loupe!: Loupe;
  private dropper!: ColourDrop;
  // feel, clipboard and key additions
  private clip!: PaintClip;
  private readonly feel = new FeelStore();
  private feelPop!: FeelPopover;
  private commands: Commands | null = null;
  /** The eyedropper button or key is armed: the next press on the picture picks a color. */
  private pickArmed = false;
  private lastTool: PaintTool = 'paint';
  private lastTilt = { x: 0, y: 0, roll: 0 };
  private prevSel: Mask | null = null;
  private selHold = 0;
  private swatchDrop: { color: RGB; wait: number; px: number; py: number } | null = null;
  /** A pen barrel button or eraser end changed the tool for the stroke that is down. */
  private penTool: PaintTool | null = null;
  private live: ((ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D) => void) | null = null;
  private interaction: Interaction | null = null;

  private playTimer = 0;
  private playAt = 0;
  /** Tinted onion frames, built once per frame and setting (rebuilding them on every repaint stalled strokes). */
  private readonly ghosts = new Map<string, { key: string; canvas: OffscreenCanvas }>();
  private pendingNav: { row: number; index: number } | null = null;
  /** An undo or redo asked while a worker stroke was landing. */
  private queuedHistory: Array<'undo' | 'redo'> = [];
  private readonly parked = new Map<string, PaintDoc>();
  private readonly pending = new Map<string, number>();
  private readonly discarded = new WeakSet<PaintDoc>();
  private saving: Promise<void> = Promise.resolve();
  /** For each save on its way, the movie steps made since it was asked for. */
  private readonly saves = new Set<Set<Step>>();
  private readonly marks = new WeakMap<Step, StepMark>();
  /** The movie steps from before the studio opened: its Undo and Redo leave them alone. */
  private older = new WeakSet<Step>();
  /** Pictures whose save into the movie failed; their docs stay parked. */
  private readonly unsaved = new Map<string, { doc: PaintDoc; contentId: string; movie: string }>();
  private readonly thumbs = new Map<string, { key: string; canvas: OffscreenCanvas }>();
  private thumbTmp: OffscreenCanvas | null = null;

  private readonly colour: ColourPanel;
  private readonly brushPanel: BrushPanel;
  private readonly layersPanel: LayersPanel;
  private readonly settings: PaintSettings;
  private readonly strip: FlipStrip;
  private cropDialog: CropResizeDialog | null = null;
  /** Crop and resize in place, over the canvas; the dialog is the fallback for a very small window. */
  private cropSurface: CropSurface | null = null;
  private fitKey = '';
  /** The view the last fit gave: while it is untouched, a change of size fits again. */
  private fitted: { scale: number; ox: number; oy: number; rot: number; bare: boolean } | null = null;
  /** The layers the open document was loaded from (or last saved as), to tell an outside change from our own save. */
  private seenLayers: DrawingLayer[] | null = null;
  private ownRun = false;
  private readonly mini: FlipMini;
  private readonly tools: PaintTools;
  private readonly qs: QuickShapeCtl;
  /** The pointer of a Shift+click line, which has no raw stroke to take it from. */
  private qsPointer = -1;

  private readonly bar: HTMLElement;
  private readonly modeName: HTMLElement;
  private readonly modeIcon: HTMLElement;
  private readonly frameLabel: HTMLElement;
  private readonly colourBtn: HTMLButtonElement;
  private readonly sizeSlider: HTMLElement;
  private readonly opacitySlider: HTMLElement;
  private readonly strengthSlider: HTMLElement;
  private hudKind: SliderKind = 'size';
  private hudTimer = 0;
  private readonly undoBtn: HTMLButtonElement;
  private readonly redoBtn: HTMLButtonElement;
  private readonly hud: HTMLElement;
  private readonly hudTitle: HTMLElement;
  private readonly hudDot: HTMLCanvasElement;
  private readonly toastEl: HTMLElement;
  private readonly menu: HTMLElement;
  private toastTimer = 0;
  private layersRefresh = 0;

  constructor(host: HTMLElement, deps: PaintViewDeps) {
    this.deps = deps;
    this.engine = deps.engine;
    this.renderer = deps.renderer;
    this.scene = new PaintScene(deps.engine, deps.renderer);
    this.scene.onReady = () => { this.full = true; this.redraw(); };
    window.addEventListener('pointerdown', (e) => {
      const a = document.activeElement;
      if (this.isOpen() && this.root.contains(e.target as Node) && a instanceof HTMLElement && besidePaint(a)) a.blur();
    }, true);
    this.root = el<HTMLElement>(TEMPLATE);
    host.appendChild(this.root);
    this.canvas = q<HTMLCanvasElement>(this.root, '.fm-paint-canvas');
    this.ctx = this.canvas.getContext('2d') as CanvasRenderingContext2D;
    this.curLayer = new PaintCursorLayer(this.canvas);
    this.bar = q(this.root, '.fm-paint-bar');
    this.modeName = q(this.root, '.fm-paint-mode-name');
    this.modeIcon = q(this.root, '.fm-paint-mode-icon');
    this.frameLabel = q(this.root, '.fm-paint-frame-label');
    this.colourBtn = q<HTMLButtonElement>(this.root, '.fm-paint-colour');
    this.sizeSlider = q(this.root, '.fm-paint-slider[data-s="size"]');
    this.opacitySlider = q(this.root, '.fm-paint-slider[data-s="opacity"]');
    this.strengthSlider = q(this.root, '.fm-paint-slider[data-s="strength"]');
    this.undoBtn = q<HTMLButtonElement>(this.root, '[data-a="undo"]');
    this.redoBtn = q<HTMLButtonElement>(this.root, '[data-a="redo"]');
    this.hud = q(this.root, '.fm-paint-hud');
    this.hudTitle = q(this.root, '.fm-paint-hud-title');
    this.hudDot = q<HTMLCanvasElement>(this.root, '.fm-paint-hud-dot');
    this.toastEl = q(this.root, '.fm-paint-toast');
    historyNotice.handler = (text) => toast(text);
    this.menu = q(this.root, '.fm-paint-menu');
    mountPaintOverflow(this.root);

    this.prefs = loadPaintPrefs();
    this.holdUndoBtn.delay = this.holdRedoBtn.delay = this.prefs.undoDelay;
    setPressureCurve(this.prefs.pressure.map(([x, y]) => ({ x, y })));
    this.brushIds = readJson<Record<PaintTool, string>>(TOOL_KEY, { paint: START_PAINT, smudge: DEFAULT_SMUDGE, erase: DEFAULT_ERASE });
    this.brushStates = readJson<Record<string, BrushState>>(STATE_KEY, {});
    this.slots = new BrushSlots({ size: this.sizeSlider, opacity: this.opacitySlider }, {
      key: () => `${this.tool}:${this.brush().id}`,
      defaults: () => this.brush().presets,
      current: () => this.state(this.brush()),
      recall: (kind, v) => this.setState(kind === 'size' ? { size: v } : { opacity: Math.max(0.01, v) }),
      say: (t) => this.say(t),
    });

    this.input = new PenInput({ toCanvas: (x, y) => this.toCanvas(x, y), smoothing: 0, fingerPaints: this.prefs.fingerPaints });
    // Preferences > Gestures can change finger painting while this view exists
    document.addEventListener('fm:gesture-prefs', () => { this.prefs = { ...this.prefs, fingerPaints: loadPaintPrefs().fingerPaints }; this.input.fingerPaints = this.prefs.fingerPaints; });
    // the iPad's Pencil squeeze and double tap (platform/ipad-pencil.ts); the event never fires on the desktop
    document.addEventListener('fm:pencil-action', (ev) => this.pencilAction((ev as CustomEvent<{ action: string }>).detail.action));

    this.colour = new ColourPanel({ onPick: (rgb) => this.setColourChip(rgb), onSecondary: (rgb) => setStyleVar(this.colourBtn, '--c2', `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`), onSwatchDrag: (e) => this.swatchDrag(e) });
    this.brushPanel = new BrushPanel({ onPick: (b) => this.pickBrush(b) });
    this.layersPanel = new LayersPanel({ doc: () => this.doc, onClose: () => { if (this.isOpen()) this.syncChrome(); } });
    this.settings = new PaintSettings({
      prefs: () => this.prefs,
      setPrefs: (p) => this.setPrefs(p),
      onion: () => this.onion(),
      setOnion: (p, merge) => this.setOnion(p, merge),
      onionScope: () => (this.content()?.kind === 'flipbook' ? (this.content()?.onion ? 'flipbook' : 'movie') : null),
      setOnionScope: (scope) => this.setOnionScope(scope),
      onInsertPhoto: () => this.insertPhoto(),
      onInsertFile: () => this.insertPhoto(true),
      onCropResize: () => { void this.cropResize(); },
    });
    this.strip = new FlipStrip(this.stripHost());
    this.strip.onScrub = () => { if (this.onion().showWhileScrubbing === false) { this.full = true; this.redraw(); } };
    underlayView.onRedraw = () => { this.full = true; this.redraw(); };
    this.mini = new FlipMini(this.strip, this.stripHost(), this.root);
    this.engine.on('selection', () => { void this.goTo(); });
    this.engine.on('time', () => this.atPlayhead());
    this.engine.on('playing', (on) => { void this.whilePlaying(on); });
    this.engine.on('history', () => {
      if (!this.isOpen()) return;
      if (!this.ownRun) this.markStep();
      this.syncUndo();
    });
    // the movie closed: the paint worker's copy of the last layer and the underlay pictures go with it
    this.engine.on('projects', () => {
      if (this.engine.movie) return;
      paintBridge()?.dispose();
      underlayView.release();
    });
    // an Undo or Redo from the status bar changes the frames under the open strip
    this.engine.on('movie', () => {
      if (!this.isOpen() || this.busy || this.ownRun) return;
      const c = this.content();
      // the block went from the Timeline, or an Undo made it what it was before Rasterize
      if (!c || (c.kind !== 'flipbook' && c.kind !== 'drawing')) { this.discard(); return; }
      if (c.kind === 'flipbook') {
        this.row = Math.max(0, Math.min(this.row, c.flip.length - 1));
        // the open picture stays with its frame when frames before it came or went
        const at = c.flip[this.row]?.frames.findIndex((f) => f.id === this.docKey) ?? -1;
        // and when it went itself, such as the later part of a split that is undone, the frame at the Playhead opens
        this.index = at >= 0 ? at : c.flip[this.row] ? Math.max(0, flipIndexAt(c.flip[this.row], this.localOf(c))) : 0;
        this.strip.refresh();
        if (this.autoMoved(c)) return;
      }
      // the open frame's pictures were changed from outside (Undo or Redo): load them again unless there is unsaved paint
      const cur = this.frameLayers(c);
      if (cur !== this.seenLayers && this.doc && !this.doc.isChanged()) {
        this.seenLayers = cur;
        // a picture kept for its strokes' Undo is not what the movie has now
        const key = this.docKey;
        if (this.frameKey(c) === key && this.kept.has(key) && !this.pending.has(key)) { this.kept.delete(key); this.parked.delete(key); }
        void this.loadDoc().then(() => {
          // an Undo or Redo of a Crop changes the canvas rectangle: refit the view around it
          const mv = this.engine.movie;
          const kv = mv ? canvasOf(this.content(), mv) : null;
          const key = kv ? `${kv.x},${kv.y},${kv.w},${kv.h}` : '';
          if (key !== this.fitKey) { this.fitKey = key; this.fit(); }
          this.strip.invalidate(); this.full = true; this.redraw(); this.syncChrome();
        });
      } else if (c.kind === 'flipbook') {
        // a frame shown as an onion skin may have gone or changed
        this.full = true;
        this.redraw();
      }
    });
    this.tools = new PaintTools(this.toolHost());
    this.qs = new QuickShapeCtl({
      dwell: () => (this.tool === 'paint' && dries(this.brush()) ? DWELL_WET_MS : DWELL_MS),
      allowed: (e) => this.tool !== 'smudge' && this.tools.mode() === 'paint' && !this.interaction && (e.pointerType === 'pen' || (e.pointerType === 'mouse' && this.prefs.quickShape === 'all')) && this.prefs.quickShape !== 'off',
      toCanvas: (x, y) => this.toCanvas(x, y),
      restamp: (pts, prs, tpl) => this.qsRestamp(pts, prs, tpl),
      replaceLast: (pts, prs, tpl) => this.qsReplace(pts, prs, tpl),
      say: (t) => this.say(t),
    });
    for (const p of [this.colour.root, this.brushPanel.root, this.layersPanel.root, this.settings.root, this.strip.root, this.strip.preview.root, this.tools.root]) this.root.appendChild(p);

    this.loupe = new Loupe({
      source: this.canvas,
      dpr: () => this.dpr,
      sample: (x, y) => {
        const doc = this.doc;
        if (!doc) return null;
        const p = this.toCanvas(x, y);
        const c = doc.sampleColor(Math.floor(p.x), Math.floor(p.y), true);
        return c.a === 0 ? null : { r: c.r, g: c.g, b: c.b };
      },
    });
    this.dropper = new ColourDrop({ doc: () => this.doc, selection: () => this.selection, toCanvas: (x, y) => this.toCanvas(x, y), root: this.root, edges: () => this.fillEdges() });
    this.root.appendChild(this.loupe.root);
    this.root.appendChild(this.dropper.bubble);
    this.root.appendChild(this.progress.root);
    this.dropper.onContinue = () => this.syncChrome();
    this.clip = new PaintClip({
      doc: () => this.doc,
      selection: () => this.selection,
      setSelection: (m) => this.setSelection(m),
      say: (t) => this.say(t),
      placed: () => this.tools.setMode('transform'),
    });
    this.feelPop = new FeelPopover({
      store: this.feel,
      globals: () => ({ stabilization: this.prefs.smoothing, motion: this.prefs.motionFilter, expression: this.prefs.expression }),
      changed: () => this.applyFeel(),
    });
    // double-click a tool button for the current brush's own Pressure and Smoothing settings
    for (const t of ['paint', 'smudge', 'erase'] as const) {
      q(this.root, `.fm-paint-tool[data-tool="${t}"]`).addEventListener('dblclick', (e) => {
        const b = this.brush(t);
        this.brushPanel.close();
        this.feelPop.open(b.id, b.name, e.clientX, e.clientY + 18);
      });
    }
    window.addEventListener('paste', (e) => {
      if (!this.isOpen() || (e.target as HTMLElement | null)?.closest?.('input, textarea, [contenteditable="true"]')) return;
      e.preventDefault();
      void this.clip.pasteEvent(e.clipboardData).then((done) => { if (!done) void this.clip.paste(); });
    });
    wireBrushDrop();
    this.wire();
    this.setColourChip(this.colour.get());
    const sc = this.colour.secondary();
    setStyleVar(this.colourBtn, '--c2', `rgb(${sc.r}, ${sc.g}, ${sc.b})`);
    new ResizeObserver(() => this.resize()).observe(this.root);
  }

  isOpen(): boolean { return this.contentId !== null; }
  openId(): string | null { return this.contentId; }

  /** Pen Link: the tablet's toolbar reads and drives the current tool (erase or paint), size and opacity, and undo or redo. */
  penLinkState(): { open: boolean; erase: boolean; size: number; opacity: number } {
    const st = this.state(this.brush());
    return { open: this.isOpen(), erase: this.tool === 'erase', size: st.size, opacity: st.opacity };
  }
  /** Pen Link: where the drawing sits in the view (the bounds of its corners, clipped to the view), in CSS pixels. */
  penLinkFrame(): { x: number; y: number; w: number; h: number } | null {
    const m = this.engine.movie;
    if (!m || !this.cssW || !this.cssH) return null;
    const kv = canvasOf(this.content(), m);
    const cs = [canvasToScreen(this.view, 0, 0), canvasToScreen(this.view, kv.w, 0), canvasToScreen(this.view, 0, kv.h), canvasToScreen(this.view, kv.w, kv.h)];
    const x0 = Math.max(0, Math.min(...cs.map((p) => p.x))), y0 = Math.max(0, Math.min(...cs.map((p) => p.y)));
    const x1 = Math.min(this.cssW, Math.max(...cs.map((p) => p.x))), y1 = Math.min(this.cssH, Math.max(...cs.map((p) => p.y)));
    return x1 - x0 >= 8 && y1 - y0 >= 8 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
  }
  penLinkApply(p: { erase?: boolean; size?: number; opacity?: number; history?: 'undo' | 'redo' }): void {
    if (!this.isOpen()) return;
    if (p.history === 'undo') this.undo();
    else if (p.history === 'redo') this.redo();
    if (p.erase !== undefined && (this.tool === 'erase') !== p.erase) this.setTool(p.erase ? 'erase' : 'paint');
    const s: Partial<BrushState> = {};
    if (p.size !== undefined) s.size = Math.max(0, Math.min(1, p.size));
    if (p.opacity !== undefined) s.opacity = Math.max(0.01, Math.min(1, p.opacity));
    if (s.size !== undefined || s.opacity !== undefined) this.setState(s);
  }

  // ---------------------------------------------------------------- with the Timeline under it

  /** Another block picked on the Timeline or in Layers: another picture opens in place, and anything else shows the
   *  Stage. What was painted is kept first. */
  private async goTo(): Promise<void> {
    const m = this.engine.movie, sel = this.engine.selection.content;
    if (!this.contentId || this.ownRun || !m || sel.length !== 1) return;
    const id = groupCtx.picked ?? sel[0];
    if (id === this.contentId) return;
    // the pick often moves the Playhead too, and that frame is still loading: the pick waits for it
    await this.settled();
    if (!this.contentId || this.engine.movie !== m || (groupCtx.picked ?? this.engine.selection.content[0]) !== id) return;
    const c = findContent(m, id);
    if (!c || pathTo(m.tracks, this.contentId).some((p) => p.c.id === id)) return;
    await this.done(c.kind === 'drawing' || c.kind === 'flipbook');
    if (c.kind === 'drawing' || c.kind === 'flipbook') await this.open(id);
    else if (c.kind === 'vector') document.dispatchEvent(new CustomEvent('fm:command', { detail: 'vector-edit' }));
  }

  /** Resolves once no frame is loading or being saved. */
  async settled(): Promise<void> {
    while (this.busy) await new Promise((r) => { setTimeout(r, 20); });
  }

  /** The Playhead moved on the Timeline: a Flipbook goes to the frame there, and the movie round the picture follows. */
  private atPlayhead(): void {
    if (this.engine.frame !== this.begun.frame) this.begun.key = '';
    const c = this.content();
    if (!c || this.busy || this.playTimer || this.engine.playing) return;
    const t = c.kind === 'flipbook' ? c.flip[this.row] : undefined, i = t ? flipIndexAt(t, this.localOf(c)) : -1;
    if (t && i >= 0 && i !== this.index) { void this.gotoFrame(this.row, i); return; }
    if (t) this.strip.follow();
    // a stroke here would add a frame, which waits for this one's save: the save starts now
    if (t && this.doc?.isChanged() && !this.pending.has(this.frameKey(c)) && this.planAuto()) void this.commitDoc(true);
    if (this.dropper.continuing) void this.readEdges();
    // the other tracks and the underlay move on while this frame is held
    if (this.round.scene || c.flip.length > 1 || c.underlay) { this.full = true; this.redraw(); }
  }

  /** The flipbook's own frame that shows: the Playhead's while it is on the open frame, else that frame's start. */
  private shownAt(c: Content): number {
    if (this.playTimer) return this.playAt;
    const t = c.flip[this.row] ?? c.flip[0], at = this.localOf(c);
    return flipIndexAt(t, at) === this.index ? at : flipStartOf(t, this.index);
  }

  /** The Timeline plays: the Stage plays the movie, with what was painted in it, and the picture comes back at the end. */
  private async whilePlaying(on: boolean): Promise<void> {
    if (!this.contentId) return;
    if (on) this.stopPlay();
    if (on && !this.busy) { this.busy = true; this.cancelStroke(); this.tools.finish(); await this.commitDoc(); this.busy = false; }
    setClass(this.root, 'is-movie-playing', this.engine.playing);
    if (!this.engine.playing) this.atPlayhead();
  }

  /** The frame of a block's own time under the Playhead, inside a group or not. */
  private localOf(c: Content): number {
    const m = this.engine.movie;
    return (m ? localFrame(m, c.id, this.engine.frame) : this.engine.frame) - c.start + c.offset;
  }

  /** Movie frame where a block's own time 0 is. */
  private zeroOf(c: Content): number {
    const m = this.engine.movie;
    return c.start - c.offset + (m ? innerBase(m.tracks, c.id) : 0);
  }

  private setRound(k: 'scene' | 'timeline'): void {
    this.round[k] = !this.round[k];
    try { localStorage.setItem(ROUND_KEY, JSON.stringify(this.round)); } catch { /* kept for this window only */ }
    if (k === 'timeline') { this.deps.onTimeline?.(this.round.timeline); this.resize(); this.fit(); }
    this.full = true;
    this.redraw();
    this.syncChrome();
  }

  get withTimeline(): boolean { return this.round.timeline; }

  // ---------------------------------------------------------------- open / close

  async open(contentId: string, row = 0, index?: number): Promise<void> {
    const m = this.engine.movie;
    const c = m ? findContent(m, contentId) : null;
    if (!m || !c || (c.kind !== 'drawing' && c.kind !== 'flipbook') || this.busy) return;
    if (c.kind === 'flipbook' && !c.flip.length) { toast('This flipbook has no tracks.', 'error'); return; }
    this.busy = true;
    this.engine.stop();
    if (contentId !== this.contentId) this.older = new WeakSet([...this.engine.history.past, ...this.engine.history.future]);
    undoScope.set(this.scope);
    this.contentId = contentId;
    this.row = Math.max(0, Math.min(row, c.flip.length - 1));
    if (c.kind === 'flipbook') {
      const t = c.flip[this.row];
      this.index = index ?? Math.max(0, flipIndexAt(t, this.localOf(c)));
    } else this.index = 0;
    await this.loadDoc();
    setText(this.modeName, c.kind === 'flipbook' ? 'Flipbook' : 'Drawing');
    this.modeIcon.innerHTML = icon(c.kind === 'flipbook' ? 'flipbook' : 'drawing', 18);
    this.mini.dock();
    setHidden(this.strip.root, c.kind !== 'flipbook');
    setClass(this.root, 'has-strip', c.kind === 'flipbook');
    this.setSelection(null);
    this.root.hidden = false;
    this.deps.onOpenChange(true);
    this.resize();
    this.fit();
    this.syncChrome();
    this.strip.refresh();
    this.busy = false;
    // paint the canvas now, in the same task that unhides the view, so its first frame is never an empty canvas
    if (this.frameReq) { cancelAnimationFrame(this.frameReq); this.frameReq = 0; }
    this.full = true;
    this.paint();
  }

  /** Encodes the open frame and writes it to the movie; then closes unless `stay`. */
  async done(stay = false): Promise<void> {
    if (!this.contentId || this.busy) return;
    this.busy = true;
    this.cancelStroke();
    this.tools.finish();
    this.stopPlay();
    await this.commitDoc();
    this.busy = false;
    // a picture that could not be saved stays open, with its strokes
    if (!stay && !this.unsaved.has(this.frameKey())) this.close();
  }

  /** A stroke is being drawn right now. */
  get stroking(): boolean { return this.stroke !== null; }

  /** Something painted is not in the movie yet. */
  get holdsUnkept(): boolean {
    const movie = this.engine.movie?.id;
    if (!movie) return false;
    if (this.pending.size || (this.doc?.isChanged() && !this.discarded.has(this.doc))) return true;
    return [...this.unsaved.values()].some((u) => u.movie === movie);
  }

  /** Writes everything painted into the movie and leaves the view open; false when a picture could not be saved. */
  async keepPainted(): Promise<boolean> {
    await this.settled();
    await this.done(true);
    await this.saving;
    for (const [key, u] of [...this.unsaved]) {
      if (u.movie !== this.engine.movie?.id || this.discarded.has(u.doc)) this.unsaved.delete(key);
      else this.queueSave(u.doc, u.contentId, key);
    }
    await this.saving;
    return !this.holdsUnkept;
  }

  discard(): void {
    if (!this.contentId) return;
    const a = this.auto;
    this.auto = null;
    this.cancelStroke();
    this.tools.cancel();
    if (a && !a.saved) this.dropAutoStep(a);
    // a pending background save of this same picture must not write the discarded strokes
    if (this.doc) this.discarded.add(this.doc);
    if (this.unsaved.delete(this.docKey)) this.parked.delete(this.docKey);
    this.close();
  }

  /** Throws away a stroke in progress (navigation, Finish or Discard while the pen is down). */
  /** The paint Worker has the last pixels of a stroke still to send: commit its undo step when they land. Until then the view is busy, so nothing reads or changes the layer. */
  private landStroke(done: Promise<PixelPatch | null>, doc: PaintDoc, tool: PaintTool, col: RGB): void {
    this.busy = true;
    const landed = done.then(() => undefined, () => undefined);
    this.landing = landed;
    void landed.then(() => { if (this.landing === landed) this.landing = null; });
    void done.then((patch) => {
      this.remote = null;
      this.clearTail();
      if (patch && this.doc === doc) {
        doc.commitPatch(patch, tool === 'erase' ? 'Erase' : tool === 'smudge' ? 'Smudge' : 'Paint');
        if (tool === 'paint') this.colour.commit(col);
        this.syncUndo();
      }
      this.busy = false;
      const next = this.pendingNav;
      this.pendingNav = null;
      // an undo or redo asked while the pixels were landing runs now, on the committed step
      if (!next) this.runHistory();
      if (next) void this.gotoFrame(next.row, next.index); else if (!this.dropEmptyAuto()) this.flushQueued();
    });
  }

  private cancelStroke(): void {
    const s = this.stroke, doc = this.doc;
    this.remote = null;
    this.stroke = null;
    this.strokePointer = -1;
    this.qsPointer = -1;
    this.qs.finish(true);
    this.endPenTool();
    this.clearTail();
    if (!s || !doc) return;
    const r = s.cancel();
    if (r) doc.markDirty(this.strokeId || doc.active, r);
    doc.settle();
    this.dropEmptyAuto();
  }

  private close(): void {
    this.auto = this.autoBack = null;
    this.cancelStroke();
    this.stopPlay();
    this.settings.close();
    for (const p of [this.colour, this.brushPanel, this.layersPanel]) p.close(true);
    this.clip.hide();
    this.feelPop.hide();
    this.pickArmed = false;
    this.prevSel = null;
    this.menu.hidden = true;
    this.dropper.cancel();
    this.dropper.stopContinue();
    this.loupe.hide();
    this.clearPickHold();
    this.holdTouch.stop();
    this.previewSaved = null;
    setClass(this.root, 'is-preview', false);
    this.dropKept();
    this.dropDoc(this.doc);
    this.doc = null;
    this.contentId = null;
    this.thumbs.clear();
    this.ghosts.clear();
    this.edges = null;
    this.pendingNav = null;
    this.queuedHistory = [];
    this.queued = [];
    this.syncWaiting();
    // the worker holds a full copy of the last layer: release it with the surface
    paintBridge()?.dispose();
    underlayView.release();
    this.scene.release();
    setClass(this.root, 'is-movie-playing', false);
    undoScope.set(null);
    this.root.hidden = true;
    paintHint(null);
    this.deps.onOpenChange(false);
  }

  private content(): Content | null {
    const m = this.engine.movie;
    return m && this.contentId ? findContent(m, this.contentId) : null;
  }

  private frameLayers(c: Content): DrawingLayer[] {
    if (c.kind === 'drawing') return c.layers;
    return c.flip[this.row]?.frames[this.index]?.layers ?? [];
  }

  /** Key of the open picture: the Flipbook frame id, or the Drawing's content id. */
  private frameKey(c: Content | null = this.content()): string {
    if (!c) return '';
    return c.kind === 'flipbook' ? c.flip[this.row]?.frames[this.index]?.id ?? '' : c.id;
  }

  private dropDoc(doc: PaintDoc | null): void {
    if (doc && ![...this.parked.values()].includes(doc)) doc.dispose();
  }

  private async loadDoc(): Promise<void> {
    const m = this.engine.movie as Movie;
    const c = this.content();
    if (!c) return;
    const old = this.doc;
    const k = canvasOf(c, m);
    let parked = this.parked.get(this.frameKey(c));
    // a parked frame from before a Crop and resize (or its Undo) has the old canvas size
    if (parked && (parked.width !== k.w || parked.height !== k.h)) parked = undefined;
    let doc: PaintDoc;
    if (parked) doc = parked;
    else {
      const layers = this.frameLayers(c);
      doc = layers.length ? await PaintDoc.load(k.w, k.h, layers, (id) => this.engine.assets.get(id)) : PaintDoc.blank(k.w, k.h);
    }
    if (old !== doc) this.dropDoc(old);
    doc.onChange = (what, rect) => this.docChanged(what, rect);
    this.doc = doc;
    this.docKey = this.frameKey(c);
    this.seenLayers = this.frameLayers(c);
    this.layersPanel.refresh();
    if (this.dropper.continuing) void this.readEdges();
  }

  /**
   * Writes the open picture to the movie. PNG encoding can take most of a second at 1080p, so a frame
   * switch saves in the background: the doc is parked (and reused if the person comes back to it) until
   * its encode lands; Done waits for every save.
   */
  private async commitDoc(background = false): Promise<void> {
    const doc = this.doc;
    const c = this.content();
    if (!doc || !c || !doc.isChanged()) { if (!background) await this.saving; return; }
    const key = this.frameKey(c);
    if (background) this.parked.set(key, doc);
    this.queueSave(doc, c.id, key);
    if (!background) await this.saving;
  }

  private queueSave(doc: PaintDoc, contentId: string, key: string): void {
    const movie = this.engine.movie?.id ?? '';
    // a frame can be saved twice before the first save lands (left, reopened, left again): only the last
    // pending save releases it, and a failed save keeps it parked so its pixels are not lost
    this.pending.set(key, (this.pending.get(key) ?? 0) + 1);
    let failed = false;
    const later = new Set<Step>();
    this.saves.add(later);
    const job = this.saving.then(() => this.encodeDoc(doc, contentId, key, later)).then(() => { this.unsaved.delete(key); }, () => {
      failed = true;
      this.parked.set(key, doc);
      this.unsaved.set(key, { doc, contentId, movie });
      toast('A frame could not be saved.', 'error');
    });
    this.saving = job.finally(() => {
      this.saves.delete(later);
      const left = (this.pending.get(key) ?? 1) - 1;
      if (left > 0) { this.pending.set(key, left); return; }
      this.pending.delete(key);
      if (!failed && this.parked.get(key) === doc) {
        this.parked.delete(key);
        if (this.doc !== doc) doc.dispose();
      }
      // strokes undone while their save was on its way
      if (this.doc === doc && !this.busy && !this.stroke) { this.follow('undo'); this.syncUndo(); }
    });
  }

  private async encodeDoc(doc: PaintDoc, contentId: string, key: string, later: Set<Step>): Promise<void> {
    if (!doc.isChanged() || this.discarded.has(doc)) return;
    const from = doc.savedAt;
    const out = await doc.encode(() => uid('p'));
    try {
      await this.writeEncoded(out, contentId, key, { doc, from, later });
    } catch (e) {
      doc.unsave(new Set(out.assets.map((a) => a.asset.id)));
      throw e;
    }
  }

  private async writeEncoded(out: Awaited<ReturnType<PaintDoc['encode']>>, contentId: string, key: string, job: { doc: PaintDoc; from: PaintEntry | null; later: Set<Step> }): Promise<void> {
    const blobs = new Map<string, Blob>();
    for (const { asset, blob } of out.assets) { this.engine.assets.set(asset.id, blob); blobs.set(asset.id, blob); }
    await this.renderer.preload(blobs);
    const m = this.engine.movie;
    const c = m ? findContent(m, contentId) : null;
    if (!c) return;
    const at = placeOf(c, key);
    if (!at) return;
    const label = c.kind === 'flipbook' ? `Paint ${c.name} frame ${at.index + 1}` : `Paint ${c.name}`;
    // also for the movie as it was some steps ago, where the frame may stand in another place
    const write = (mv: Movie): Movie => {
      const x0 = findContent(mv, contentId), p = x0 && placeOf(x0, key);
      if (!p) return mv;
      const assets = { ...mv.assets };
      for (const { asset } of out.assets) assets[asset.id] = asset;
      return updateAny({ ...mv, assets }, contentId, (x) => (x.kind === 'flipbook' ? flipOps.setFrameLayers(x, p.row, p.index, out.layers) : { ...x, layers: out.layers }));
    };
    const a = this.auto?.id === key ? this.auto : null, h = this.engine.history;
    this.ownRun = true;
    try {
      // the first strokes of an added frame belong to the step that added it
      const added = a && !a.saved && !h.canRedo && h.past.at(-1) === a.step;
      // steps made while the picture was being written are newer than its strokes
      let over = 0;
      while (job.later.has(h.past.at(-1 - over) as Step)) over++;
      if (!(added ? this.engine.view(write) : this.engine.runUnder(over, label, write))) throw new Error('The movie did not take the picture.');
      const step = h.past.at(-1 - over);
      if (!added && step) this.marks.set(step, { doc: job.doc, top: job.doc.savedAt, save: { key, from: job.from } });
      if (a) a.saved = true;
    } finally { this.ownRun = false; }
    // the saved layers stand for the picture now open when it is the frame just written
    const now = this.content();
    if (now && this.frameKey(now) === key) this.seenLayers = this.frameLayers(now);
    if (this.isOpen()) { this.strip.refresh(); this.full = true; this.redraw(); }
  }

  // ---------------------------------------------------------------- flipbook frames

  private async gotoFrame(row: number, index: number): Promise<void> {
    const c = this.content();
    if (!c || c.kind !== 'flipbook') return;
    if (this.busy) { this.pendingNav = { row, index }; return; }
    if (row === this.row && index === this.index) { this.runHistory(); return; }
    this.busy = true;
    this.cancelStroke();
    this.tools.finish();
    // a blend mode only looked at in the Layers panel stays off this frame
    this.layersPanel.closeInner();
    this.dropKept();
    await this.commitDoc(true);
    const fresh = this.content();
    if (!fresh) { this.busy = false; return; }
    this.row = Math.max(0, Math.min(row, fresh.flip.length - 1));
    this.index = Math.max(0, Math.min(index, fresh.flip[this.row].frames.length - 1));
    await this.loadDoc();
    // the Playhead stays where it is while it is on this frame, or on its way to another one; otherwise it comes to the frame's start
    const on = this.navBase();
    if (on.row === this.row && on.index === this.index && flipIndexAt(fresh.flip[this.row], this.localOf(fresh)) !== this.index) this.engine.seek(this.zeroOf(fresh) + flipStartOf(fresh.flip[this.row], this.index));
    this.busy = false;
    this.syncChrome();
    this.strip.refresh();
    this.redraw();
    const next = this.pendingNav;
    this.pendingNav = null;
    if (next) void this.gotoFrame(next.row, next.index); else this.flushQueued();
  }

  // ---------------------------------------------------------------- auto drawing

  /** Where a stroke now would add a frame (Settings of Auto Drawing, the Playhead in a held frame or after the last one), or null. */
  private planAuto(): ReturnType<typeof planFlipDrawing> {
    const m = this.engine.movie, c = this.content(), doc = this.doc;
    if (!m || c?.kind !== 'flipbook' || !doc || this.tool !== 'paint') return null;
    const target = doc.paintTarget(), f = c.flip[this.row]?.frames[this.index];
    if (!f || !target || target.mask || !doc.activeLayer().visible) return null;
    return planFlipDrawing(m, c.id, this.row, this.index, this.engine.frame, autoDrawingMode(), this.begun.key === f.id || (flipOps.isBlank(f) && !doc.isChanged()));
  }

  /** An empty held frame painted as it is: until the Playhead moves, the next strokes belong to the same picture. */
  private begun = { key: '', frame: -1 };

  /** Adds the frame the waiting stroke goes onto, once the open one is saved; then the stroke is replayed. */
  private async addAuto(): Promise<void> {
    this.busy = true;
    await this.commitDoc();
    const c = this.content(), doc = this.doc, plan = doc?.isChanged() ? null : this.planAuto();
    if (c && doc && plan) {
      const from = this.frameKey(c);
      this.dropKept();
      this.keep(from, doc);
      this.ownRun = true;
      let ok = false;
      try { ok = this.engine.run(`Paint ${c.name} frame ${plan.index + 1}`, () => plan.movie); this.markStep(); } finally { this.ownRun = false; }
      if (ok) {
        this.index = plan.index;
        await this.loadDoc();
        this.auto = { id: this.frameKey(), from, doc: this.doc as PaintDoc, step: this.engine.history.past.at(-1), saved: false };
        this.autoBack = null;
      }
    }
    this.settleFrame(false);
  }

  /** The open frame changed: the view follows, and what waited for it runs. */
  private settleFrame(adding = true): void {
    this.busy = false;
    this.syncChrome();
    this.strip.refresh();
    this.full = true;
    this.redraw();
    const next = this.pendingNav;
    this.pendingNav = null;
    if (next) { void this.gotoFrame(next.row, next.index); return; }
    this.runHistory();
    this.flushQueued(adding);
  }

  /** Undo or Redo asked while the view was busy: it waits its turn. A key held down does not pile up. */
  private askHistory(which: 'undo' | 'redo'): void {
    if (this.queuedHistory.length < 5) this.queuedHistory.push(which);
    if (!this.busy && !this.remote) this.flushQueued();
  }

  private runHistory(): void {
    while (this.queuedHistory.length && !this.busy && !this.stroke && !this.remote && !this.queued.length) {
      if (this.queuedHistory.shift() === 'undo') this.undo(); else this.redo();
    }
  }

  /** Opens frame `id`, or the one at the Playhead when it is gone. */
  private async showFrame(id: string): Promise<void> {
    this.busy = true;
    const c = this.content(), t = c?.flip[this.row];
    if (c && t) {
      const i = t.frames.findIndex((f) => f.id === id);
      this.index = i >= 0 ? i : Math.max(0, flipIndexAt(t, this.localOf(c)));
      await this.loadDoc();
    }
  }

  private keep(key: string, doc: PaintDoc): void {
    if (memory.kind === 'ipad') return;
    this.parked.set(key, doc);
    this.kept.add(key);
  }

  private dropKept(): void {
    for (const key of this.kept) {
      const doc = this.pending.has(key) || this.unsaved.has(key) ? null : this.parked.get(key);
      if (!doc) continue;
      this.parked.delete(key);
      if (doc !== this.doc) doc.dispose();
    }
    this.kept.clear();
  }

  /** The step that added a frame nothing was drawn on leaves the history without a trace. */
  private dropAutoStep(a: AutoFrame): boolean {
    const h = this.engine.history, step = a.step;
    if (!step || h.past.at(-1) !== step) return false;
    h.past.pop();
    this.ownRun = true;
    try { this.engine.view(() => step.movie); } finally { this.ownRun = false; }
    return true;
  }

  /** A stroke that was called off (a pinch, a palm) or marked nothing takes the frame it added with it. */
  private dropEmptyAuto(): boolean {
    const a = this.auto, doc = this.doc;
    if (!a || a.saved || !doc || a.doc !== doc || this.busy || this.stroke || doc.isChanged() || doc.canUndo()) return false;
    this.auto = null;
    if (!this.dropAutoStep(a)) return false;
    void this.showFrame(a.from).then(() => this.settleFrame());
    return true;
  }

  /** The last stroke on an added frame was undone: the frame goes in the same step. */
  private undoAuto(): void {
    const a = this.auto, doc = this.doc, h = this.engine.history;
    if (!a || !doc || a.doc !== doc || this.busy || doc.canUndo() || doc.history.hasDropped() || !a.step || h.past.at(-1) !== a.step) return;
    this.keep(a.id, doc);
    this.ownRun = true;
    try { this.engine.undo(); } finally { this.ownRun = false; }
    this.auto = null;
    this.autoBack = { ...a, step: h.future.at(-1) };
    void this.showFrame(a.from).then(() => this.settleFrame());
  }

  private canRedoAuto(): boolean {
    const a = this.autoBack;
    return !!a?.step && !!this.doc && !this.doc.isChanged() && this.frameKey() === a.from && this.engine.history.future.at(-1) === a.step;
  }

  private async redoAuto(): Promise<void> {
    const a = this.autoBack as AutoFrame, h = this.engine.history;
    if (this.doc) this.keep(a.from, this.doc);
    this.ownRun = true;
    try { this.engine.redo(); } finally { this.ownRun = false; }
    await this.showFrame(a.id);
    this.doc?.redo();
    this.autoBack = null;
    this.auto = { ...a, doc: this.doc as PaintDoc, step: h.past.at(-1) };
    this.settleFrame();
  }

  /** An Undo or Redo from outside took the added frame away or brought it back: the frame at the Playhead opens. */
  private autoMoved(c: Content): boolean {
    const a = this.auto ?? this.autoBack, doc = this.doc, h = this.engine.history;
    if (!a || !doc) return false;
    const has = !!c.flip[this.row]?.frames.some((f) => f.id === a.id);
    if (has === !!this.auto) return false;
    const open = has ? !doc.isChanged() && this.frameKey(c) === a.from : a.doc === doc;
    this.auto = has ? { ...a, step: h.past.at(-1) } : null;
    this.autoBack = has ? null : { ...a, step: h.future.at(-1) };
    if (!open) return false;
    if (!has) this.keep(a.id, doc);
    void this.showFrame(has ? a.id : a.from).then(() => {
      if (this.auto && this.doc) this.auto.doc = this.doc;
      this.settleFrame();
    });
    return true;
  }

  /** The frame the next step is relative to: a queued move, else the open frame. */
  private navBase(): { row: number; index: number } {
    return this.pendingNav ?? { row: this.row, index: this.index };
  }

  private stripHost(): StripHost {
    return {
      content: () => { const c = this.content(); return c?.kind === 'flipbook' ? c : null; },
      row: () => this.row,
      index: () => (this.playTimer ? this.playIndex() : this.index),
      playhead: () => {
        const c = this.content();
        if (!this.playTimer || !c) return c ? this.localOf(c) : this.playAt;
        // past the longest row the strip starts over
        return this.playAt < Math.max(...c.flip.map(flipLength)) ? this.playAt : this.playAt % Math.max(1, flipLength(c.flip[this.row] ?? c.flip[0]));
      },
      select: (row, index, at, pick) => {
        this.stopPlay();
        // a second pointer paints while the wheel is held: the stroke so far stays on this frame, the pen carries on in the next
        if (this.stroke && this.lastStrokeMove && !this.busy) { const id = this.strokePointer; this.up(this.lastStrokeMove); this.resumePointer = id; }
        // the Timeline moves (and sound is scrubbed) at once; the frame itself loads when the save before it lands
        const c = this.content();
        const t = c?.flip[row];
        if (c && at !== undefined) this.engine.seek(this.zeroOf(c) + at);
        else if (c && t && t.frames[index]) this.engine.seek(this.zeroOf(c) + flipStartOf(t, index));
        // a frame picked on the strip takes the next strokes as it is, also with the Playhead in the middle of its hold
        if (pick && t?.frames[index]) this.begun = { key: t.frames[index].id, frame: this.engine.frame };
        void this.gotoFrame(row, index);
      },
      run: (label, fn, merge) => { void this.runFlip(label, fn, merge); },
      playing: () => this.playTimer !== 0,
      togglePlay: () => { if (this.playTimer) this.stopPlay(); else void this.startPlay(); },
      thumb: (row, index, w, h) => this.frameThumb(row, index, w, h),
      liveKey: (row, index) => {
        const f = this.content()?.flip[row]?.frames[index];
        const d = f && row === this.row && index === this.index && this.doc && !this.playTimer ? this.doc : f ? this.parked.get(f.id) : null;
        return d && d.isChanged() ? d.layers.map((l) => l.version).join('.') : '';
      },
      fps: () => this.engine.movie?.fps ?? 24,
      movieSize: () => { const m = this.engine.movie; if (!m) return null; const k = canvasOf(this.content(), m); return { w: k.w, h: k.h }; },
      drawPreview: (ctx, w, h, local) => this.drawPreview(ctx, w, h, local),
    };
  }

  /** One loop frame of the open flipbook for the mini preview; the open frame is drawn live. Rows with masks go through the renderer (saved pixels). */
  private drawPreview(ctx: CanvasRenderingContext2D, w: number, h: number, local: number): void {
    const c = this.content();
    const m = this.engine.movie;
    if (!c || !m || c.kind !== 'flipbook') return;
    ctx.imageSmoothingQuality = 'high';
    if (!m.transparent) { ctx.fillStyle = m.background; ctx.fillRect(0, 0, w, h); }
    if (flipHasRowMask(c)) { this.renderer.thumb(ctx, m, { ...c, offset: 0 }, local + c.offset, w, h, true); return; }
    const g = ctx as unknown as OffscreenCanvasRenderingContext2D;
    const kv = canvasOf(c, m);
    ctx.scale(w / kv.w, h / kv.h);
    for (let i = c.flip.length - 1; i >= 0; i--) {
      const t = c.flip[i];
      if (t.hidden || t.opacity <= 0) continue;
      const fi = flipIndexAt(t, local + c.offset);
      if (fi < 0) continue;
      const f = t.frames[fi];
      ctx.save();
      ctx.globalAlpha = t.opacity;
      const live = i === this.row && fi === this.index && !this.playTimer ? this.doc : this.parked.get(f.id);
      if (live) live.composite(ctx); else this.renderer.layersInto(g, f.layers, m, { w: kv.w, h: kv.h });
      ctx.restore();
    }
  }

  /** A frame edit from the strip: the open frame is saved first so the edit sees its pixels; then the open frame is reloaded if it moved or vanished. */
  private async runFlip(label: string, fn: (c: Content) => Content, merge?: string): Promise<void> {
    if (!this.contentId || this.busy) return;
    this.busy = true;
    this.cancelStroke();
    this.tools.finish();
    // edits that never read pixels (a blank frame, retimes, track settings) park the open frame and save it behind
    await this.commitDoc(/^(Add frame|Add track|Frame duration|Track |Row mask|Invert row mask|Show track|Hide track|Move track|Rename track|Re-time|Shoot on|Inbetween onion|Frame note|Move frame)/.test(label));
    const before = this.content();
    const openId = before?.flip[this.row]?.frames[this.index]?.id;
    const rowId = before?.flip[this.row]?.id;
    this.engine.run(label, (m) => updateAny(m, this.contentId as string, fn), merge ?? null);
    const after = this.content();
    if (after) {
      const r = Math.max(0, after.flip.findIndex((t) => t.id === rowId));
      const t = after.flip[r];
      const i = t ? t.frames.findIndex((f) => f.id === openId) : -1;
      const nextIndex = i >= 0 ? i : Math.min(this.index, (t?.frames.length ?? 1) - 1);
      const sameLayers = i >= 0 && t.frames[i].layers === before?.flip[this.row]?.frames[this.index]?.layers;
      this.row = r;
      if (!sameLayers || i < 0) { this.index = Math.max(0, nextIndex); await this.loadDoc(); } else this.index = i;
    }
    this.busy = false;
    this.syncChrome();
    this.strip.refresh();
    this.redraw();
    // the strip selects right after an edit (a new frame, a new track): that move waited for this edit
    const next = this.pendingNav;
    this.pendingNav = null;
    if (next) void this.gotoFrame(next.row, next.index); else this.flushQueued();
  }

  private playIndex(): number {
    const c = this.content();
    const t = c?.flip[this.row];
    return t ? Math.max(0, flipIndexAt(t, this.playAt)) : 0;
  }

  private async startPlay(): Promise<void> {
    const c = this.content();
    if (!c || c.kind !== 'flipbook') return;
    if (this.engine.playing) { this.engine.stop(); await this.settled(); }
    if (this.busy) return;
    // rows with masks or blends draw from saved pixels, so those wait for the save; the rest play at once from the parked frame
    if (flipHasRowMix(c)) await this.done(true);
    else { this.cancelStroke(); this.tools.finish(); await this.commitDoc(true); }
    const now = this.content(), m = this.engine.movie, t = now?.flip[this.row];
    if (!now || !m || !t) return;
    const mode = m.playback ?? 'loop';
    // a loop runs through the whole block, where a short row plays again and again, so the movie's sound goes on under it
    const last = Math.max(1, flipLength(t), mode === 'loop' ? now.offset + now.duration : 0) - 1;
    const head = this.shownAt(now);
    this.playAt = head >= 0 && head <= last ? head : flipStartOf(t, this.index);
    if (mode === 'oneshot' && this.playAt >= last) this.playAt = 0;
    // a loop shorter than a quarter of a second would only rattle
    const sound = last + 1 < m.fps / 4 ? undefined : this.deps.sound, zero = this.zeroOf(now);
    // the frames go by the clock of the sound, as on the Timeline, so the two stay together
    const clock = (): number => sound?.now() ?? performance.now();
    let at: PlayState = { from: this.playAt, direction: 1 }, since = 0;
    const start = (s: PlayState): void => { at = s; since = clock(); sound?.play(m, zero + s.from, s.direction); };
    const tick = (): void => {
      const step = playStep(at, ((clock() - since) / 1000) * m.fps, { lo: 0, last }, mode);
      if (step.restart) start(step.restart);
      const moved = step.frame !== this.playAt;
      this.playAt = step.frame;
      if (step.done) { this.stopPlay(); return; }
      this.playTimer = requestAnimationFrame(tick);
      if (!moved) return;
      this.full = true;
      this.redraw();
      this.strip.refresh();
      this.syncChrome();
    };
    start(at);
    this.playTimer = requestAnimationFrame(tick);
    this.strip.refresh();
    this.redraw();
  }

  private stopPlay(): void {
    if (!this.playTimer) return;
    cancelAnimationFrame(this.playTimer);
    const at = this.playIndex(), c = this.content(), t = c?.flip[this.row];
    // the Timeline has taken the sound over when it plays now
    if (!this.engine.playing) {
      // the Playhead moves before the sound ends, or it would be heard scrubbing
      if (c && t && at !== this.index) this.engine.seek(this.zeroOf(c) + flipStartOf(t, at));
      this.deps.sound?.stop();
    }
    this.playTimer = 0;
    this.strip.refresh();
    if (at !== this.index) void this.gotoFrame(this.row, at);
    else this.redraw();
  }

  private frameThumb(row: number, index: number, w: number, h: number): CanvasImageSource | null {
    const c = this.content();
    const m = this.engine.movie;
    const f = c?.flip[row]?.frames[index];
    if (!c || !m || !f) return null;
    const liveDoc = row === this.row && index === this.index && this.doc && !this.playTimer ? this.doc : this.parked.get(f.id) ?? null;
    const live = !!liveDoc;
    const key = liveDoc ? `live:${liveDoc.layers.map((l) => l.version).join('.')}:${w}x${h}` : `${f.layers.map((l) => `${l.pixels}:${l.visible ? 1 : 0}:${l.opacity}:${l.blend}:${l.parent ?? ''}:${l.mask ?? ''}${l.maskOn === false ? 'off' : ''}`).join('|')}:${w}x${h}`;
    const id = `${row}:${f.id}`;
    const have = this.thumbs.get(id);
    if (have && have.key === key) return have.canvas;
    const cv = have?.canvas.width === w && have.canvas.height === h ? have.canvas : new OffscreenCanvas(w, h);
    const x = cv.getContext('2d') as OffscreenCanvasRenderingContext2D;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, w, h);
    x.fillStyle = m.background;
    x.fillRect(0, 0, w, h);
    const kv = canvasOf(c, m);
    const s = Math.min(w / kv.w, h / kv.h);
    // a big canvas shrinks a thin stroke to nothing: the picture is drawn apart and laid down several times, a pixel apart, to keep strokes visible
    const boost = s < 0.3;
    let g = x;
    if (boost) {
      const tmp = this.thumbTmp && this.thumbTmp.width === w && this.thumbTmp.height === h ? this.thumbTmp : (this.thumbTmp = new OffscreenCanvas(w, h));
      g = tmp.getContext('2d') as OffscreenCanvasRenderingContext2D;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, w, h);
      g.imageSmoothingQuality = 'high';
    }
    g.setTransform(s, 0, 0, s, (w - kv.w * s) / 2, (h - kv.h * s) / 2);
    if (live && liveDoc) liveDoc.composite(g);
    else this.renderer.layersInto(g, f.layers, m, { w: kv.w, h: kv.h });
    if (boost && this.thumbTmp) {
      x.setTransform(1, 0, 0, 1, 0, 0);
      for (const [dx, dy] of [[0, 0], [0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]]) x.drawImage(this.thumbTmp, dx, dy);
    }
    this.thumbs.set(id, { key, canvas: cv });
    return cv;
  }

  // ---------------------------------------------------------------- reference for fills

  /** The reference track's frame that shows now, read whole from the saved pictures. */
  private edges: { key: string; raster: Raster | null } | null = null;

  /** The reference track's frame that shows now with a key of what is on it; null without one, and on that track itself. */
  private edgeFrame(): { id: string; layers: DrawingLayer[]; key: string } | null {
    const c = this.content(), m = this.engine.movie;
    if (!m || c?.kind !== 'flipbook') return null;
    const t = c.flip.find((x) => x.reference);
    const f = t && t !== c.flip[this.row] ? t.frames[flipIndexAt(t, this.shownAt(c))] : undefined;
    if (!f) return null;
    const k = canvasOf(c, m);
    return { id: f.id, layers: f.layers, key: `${f.id}:${k.w}x${k.h}:${f.layers.map((l) => `${l.pixels}${l.visible ? 1 : 0}${l.opacity}${l.blend}${l.mask ?? ''}${l.maskOn === false ? 0 : 1}`).join('|')}` };
  }

  /** Reads the reference track's frame ahead of a fill: the Fill tool is on, or a color is on its way to the picture. */
  private async readEdges(): Promise<void> {
    const f = this.edgeFrame(), c = this.content(), m = this.engine.movie;
    if (!f || !c || !m || this.edges?.key === f.key || this.doc?.referenceRaster()) return;
    const mine: { key: string; raster: Raster | null } = { key: f.key, raster: null }, k = canvasOf(c, m);
    this.edges = mine;
    const doc = await PaintDoc.load(k.w, k.h, f.layers, (id) => this.engine.assets.get(id));
    if (this.edges === mine) mine.raster = doc.flattened();
    doc.dispose();
  }

  /** What bounds a fill on the open layer: the drawing's own reference layer, else the reference track's frame. Null: the open layer itself. */
  private fillEdges(): Raster | null {
    const own = this.doc?.referenceRaster();
    if (own) return own;
    const f = this.edgeFrame(), m = this.engine.movie, doc = this.doc;
    if (!f || !m || !doc) return null;
    const live = this.parked.get(f.id);
    if (live) return live.flattened();
    if (this.edges?.key === f.key && this.edges.raster) return this.edges.raster;
    const cv = new OffscreenCanvas(doc.width, doc.height), g = cv.getContext('2d', { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D;
    this.renderer.layersInto(g, f.layers, m, { w: doc.width, h: doc.height });
    return { width: doc.width, height: doc.height, data: g.getImageData(0, 0, doc.width, doc.height).data };
  }

  // ---------------------------------------------------------------- onion skins

  private onion(): OnionSettings {
    const c = this.content();
    return c?.onion ?? this.engine.movie?.onion ?? { enabled: false, backFrames: 0, foreFrames: 0, opacity: 0.4, tint: true, backColor: '#ff4f7a', foreColor: '#3a9bff', blendPrimary: false };
  }

  private setOnion(p: Partial<OnionSettings>, merge?: string): void {
    const c = this.content();
    if (!c) return;
    if (c.onion) this.engine.run('Onion skins', (m) => updateAny(m, c.id, (x) => ({ ...x, onion: { ...(x.onion as OnionSettings), ...p } })), merge ?? null);
    else this.engine.run('Onion skins', (m) => ({ ...m, onion: { ...m.onion, ...p } }), merge ?? null);
    this.settings.refresh();
    this.full = true;
    this.redraw();
  }

  private setOnionScope(scope: 'flipbook' | 'movie'): void {
    const c = this.content();
    const m = this.engine.movie;
    if (!c || !m) return;
    this.engine.run('Onion skins', (mv) => updateAny(mv, c.id, (x) => ({ ...x, onion: scope === 'flipbook' ? { ...m.onion } : null })));
    this.settings.refresh();
    this.full = true;
    this.redraw();
  }

  private shedGhosts(most: number): void {
    while (this.ghosts.size > most) {
      const k = this.ghosts.keys().next().value as string;
      const g = this.ghosts.get(k);
      if (g) { g.canvas.width = 0; g.canvas.height = 0; }
      this.ghosts.delete(k);
    }
  }

  private drawOnions(ctx: CanvasRenderingContext2D, c: Content, m: Movie): void {
    const o = this.onion();
    if (!o.enabled || c.kind !== 'flipbook' || this.playTimer) return;
    if (o.showWhileScrubbing === false && this.strip.scrubbing) return;
    const t = c.flip[this.row];
    if (!t) return;
    const kv = canvasOf(c, m), cw = kv.w, ch = kv.h;
    const side = (count: number, dir: -1 | 1, colour: string): void => {
      const opacity = (dir < 0 ? o.backOpacity : o.foreOpacity) ?? o.opacity;
      const tint = (dir < 0 ? o.backTint : o.foreTint) ?? o.tint;
      for (let k = count; k >= 1; k--) {
        const i = this.index + dir * k;
        if (i < 0 || i >= t.frames.length) continue;
        const f = t.frames[i];
        const parked = this.parked.get(f.id);
        if (!parked && f.layers.every((l) => !l.pixels || !l.visible)) continue;
        const key = `${parked ? `live:${parked.layers.map((l) => l.version).join('.')}` : f.layers.map((l) => `${l.pixels}:${l.visible ? 1 : 0}:${l.opacity}:${l.blend}:${l.parent ?? ''}:${l.mask ?? ''}${l.maskOn === false ? 'off' : ''}`).join('|')}:${tint ? colour : ''}:${cw}x${ch}`;
        const have = this.ghosts.get(f.id);
        if (have && have.key === key) {
          ctx.globalAlpha = opacity * (1 - (k - 1) / (count + 1));
          ctx.drawImage(have.canvas, 0, 0);
          continue;
        }
        const canvas = have && have.canvas.width === cw && have.canvas.height === ch ? have.canvas : new OffscreenCanvas(cw, ch);
        const g = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
        let ready = true;
        if (!parked) for (const l of f.layers) if (l.pixels && l.visible && !this.renderer.bitmap(l.pixels)) ready = false;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1;
        g.clearRect(0, 0, cw, ch);
        if (parked) parked.composite(g); else this.renderer.layersInto(g, f.layers, m, { w: cw, h: ch });
        if (tint) {
          g.globalCompositeOperation = 'source-atop';
          g.globalAlpha = 0.8;
          g.fillStyle = colour;
          g.fillRect(0, 0, cw, ch);
          g.globalAlpha = 1;
          g.globalCompositeOperation = 'source-over';
        }
        if (ready) this.ghosts.set(f.id, { key, canvas });
        this.shedGhosts(memory.get('onionGhosts'));
        ctx.globalAlpha = opacity * (1 - (k - 1) / (count + 1));
        ctx.drawImage(canvas, 0, 0);
      }
      ctx.globalAlpha = 1;
    };
    // the setting stays as the person made it; a memory tier only limits how many are drawn
    const most = memory.get('onionFrames');
    side(Math.min(o.backFrames, most), -1, o.backColor);
    side(Math.min(o.foreFrames, most), 1, o.foreColor);
  }

  // ---------------------------------------------------------------- drawing the view

  private resize(): void {
    const r = this.root.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const dpr = window.devicePixelRatio || 1;
    const first = this.cssW === 0, dx = (r.width - this.cssW) / 2, dy = (r.height - this.cssH) / 2;
    this.cssW = r.width;
    this.cssH = r.height;
    this.dpr = dpr;
    // setting a canvas size clears it, even to the same value: only touch it when it changes (the
    // ResizeObserver also fires right after the view is shown, and a clear there showed one empty frame)
    const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (this.canvas.width === w && this.canvas.height === h) return;
    this.canvas.width = w;
    this.canvas.height = h;
    // a panel opened beside it, or the Timeline was dragged: the picture fits again, and one that was zoomed or moved by
    // hand keeps its size about the same middle
    const f = this.fitted, v = this.view;
    if (this.contentId && (first || (f && f.scale === v.scale && f.ox === v.ox && f.oy === v.oy && f.rot === v.rot))) this.fit(f?.bare ?? false);
    else if (!first) { v.ox += dx; v.oy += dy; }
    this.full = true;
    this.redraw();
  }

  private fit(bare = false): void {
    const m = this.engine.movie;
    if (!m || !this.cssW) return;
    // v0.17.0: full bleed, the picture runs under the glass bar and the floating sidebar (L-DP-028)
    const padX = bare ? 16 : 14, padTop = bare ? 16 : 40, padBottom = bare ? 16 : this.content()?.kind === 'flipbook' ? (this.round.timeline ? Math.min(190, this.strip.root.offsetHeight + 24) : 190) : 14;
    // fit the canvas and the Stage together (view pixels are canvas pixels; the Stage sits at -canvas.x, -canvas.y)
    const kv = canvasOf(this.content(), m);
    this.fitKey = `${kv.x},${kv.y},${kv.w},${kv.h}`;
    const ux0 = Math.min(0, -kv.x), uy0 = Math.min(0, -kv.y), ux1 = Math.max(kv.w, m.width - kv.x), uy1 = Math.max(kv.h, m.height - kv.y);
    const uw = ux1 - ux0, uh = uy1 - uy0;
    const s = Math.min((this.cssW - padX * 2) / uw, (this.cssH - padTop - padBottom) / uh);
    this.view.scale = Math.max(0.02, s);
    this.view.rot = 0;
    this.view.ox = (this.cssW - uw * this.view.scale) / 2 - ux0 * this.view.scale;
    this.view.oy = padTop + (this.cssH - padTop - padBottom - uh * this.view.scale) / 2 - uy0 * this.view.scale;
    this.fitted = { ...this.view, bare };
    this.full = true;
    this.redraw();
  }

  private toCanvas(clientX: number, clientY: number): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return screenToCanvas(this.view, clientX - r.left, clientY - r.top);
  }

  /** Grow the dirty box by a rectangle given in screen pixels. */
  private addDirty(sr: Rect): void {
    if (this.dirty) {
      const x0 = Math.min(this.dirty.x, sr.x), y0 = Math.min(this.dirty.y, sr.y);
      const x1 = Math.max(this.dirty.x + this.dirty.w, sr.x + sr.w), y1 = Math.max(this.dirty.y + this.dirty.h, sr.y + sr.h);
      this.dirty = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    } else this.dirty = sr;
  }

  private redraw(rect?: Rect): void {
    if (rect && !this.full) {
      const v = this.view;
      const pad = 2;
      const ur = { x: v.ox + rect.x * v.scale, y: v.oy + rect.y * v.scale, w: rect.w * v.scale, h: rect.h * v.scale };
      const b = rotBounds(ur, v.rot);
      this.addDirty({ x: Math.floor(b.x) - pad, y: Math.floor(b.y) - pad, w: Math.ceil(b.w) + pad * 2 + 1, h: Math.ceil(b.h) + pad * 2 + 1 });
    } else if (!rect) this.full = true;
    if (this.frameReq) return;
    this.frameReq = requestAnimationFrame(() => { this.frameReq = 0; this.paint(); });
  }

  private paint(): void {
    const m = this.engine.movie;
    const c = this.content();
    const ctx = this.ctx;
    if (!m || !c || !this.doc || this.root.hidden) return;
    const v = this.view, d = this.dpr;
    ctx.save();
    if (!this.full && this.dirty) {
      // whole screen pixels: at 125% or 150% display scaling an edge inside a pixel would stay behind as a thin line
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.beginPath();
      for (const r of this.cursorBox ? [this.dirty, this.cursorBox] : [this.dirty]) {
        const x = Math.floor(r.x * d), y = Math.floor(r.y * d);
        ctx.rect(x, y, Math.ceil((r.x + r.w) * d) - x, Math.ceil((r.y + r.h) * d) - y);
      }
      ctx.clip();
    }
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.clearRect(0, 0, this.cssW, this.cssH);
    ctx.fillStyle = getComputedStyle(this.root).getPropertyValue('--fm-paint-backdrop') || '#1b1b1d';
    ctx.fillRect(0, 0, this.cssW, this.cssH);
    const kv = canvasOf(c, m);
    const own = hasCanvas(c);
    const w = kv.w * v.scale, h = kv.h * v.scale;
    ctx.setTransform(this.rotM());
    ctx.save();
    roundRect(ctx, v.ox, v.oy, w, h, own ? 0 : 12);
    ctx.clip();
    if (m.transparent) { ctx.fillStyle = this.checker(ctx); ctx.fillRect(v.ox, v.oy, w, h); }
    else { ctx.fillStyle = m.background; ctx.fillRect(v.ox, v.oy, w, h); }
    if (own) {
      // the backstage part of the canvas (outside the Stage) reads darker
      ctx.beginPath();
      ctx.rect(v.ox, v.oy, w, h);
      ctx.rect(v.ox - kv.x * v.scale, v.oy - kv.y * v.scale, m.width * v.scale, m.height * v.scale);
      ctx.fillStyle = 'rgba(12,12,16,0.5)';
      ctx.fill('evenodd');
    }
    ctx.setTransform(this.rotM());
    ctx.transform(v.scale, 0, 0, v.scale, v.ox, v.oy);
    ctx.imageSmoothingQuality = 'high';
    const round = this.round.scene && !this.playTimer;
    if (round) this.scene.draw(ctx, 'under', c.id, kv);
    if (c.kind === 'flipbook' && c.underlay) underlayView.draw(ctx, c, m.fps, kv, this.shownAt(c));
    // rows with a blend, clipping or mask draw through surfaces, as the Stage does
    const mixed = c.kind === 'flipbook' && flipHasRowMix(c);
    if (this.playTimer && c.kind === 'flipbook') {
      if (mixed) this.drawMixed(ctx, c, m, false); else this.drawRows(ctx, c, m, 'all');
    } else {
      // blend primary frame: the ghosts are drawn over the current frame so they read through it
      const over = this.onion().blendPrimary;
      if (!over) this.drawOnions(ctx, c, m);
      if (c.kind === 'flipbook' && !mixed) this.drawRows(ctx, c, m, 'below');
      if (mixed) this.drawMixed(ctx, c, m, true);
      else if (this.prefs.keyframeEffects) this.compositeEffects(ctx, c, m);
      else this.doc.composite(ctx, this.live ?? undefined, this.canvasRegion(ctx, m));
      if (over) this.drawOnions(ctx, c, m);
      if (c.kind === 'flipbook' && !mixed) this.drawRows(ctx, c, m, 'above');
    }
    this.tail.draw(ctx);
    if (round) this.scene.draw(ctx, 'over', c.id, kv);
    if (this.maskOverlay && this.prefs.maskVisibility > 0) {
      ctx.globalAlpha = this.prefs.maskVisibility;
      ctx.drawImage(this.maskOverlay, 0, 0);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    ctx.setTransform(this.rotM());
    this.drawOutline(ctx);
    this.tools.drawOverlay(ctx, v);
    if (own) {
      // the Stage as a dashed line, the canvas bounds in yellow
      ctx.save();
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.strokeRect(v.ox - kv.x * v.scale, v.oy - kv.y * v.scale, m.width * v.scale, m.height * v.scale);
      ctx.restore();
    }
    // the canvas edge: one thin white line on the picture's own edge (FV-205)
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, v.ox, v.oy, w, h, own ? 0 : 12);
    ctx.stroke();
    this.drawCursor();
    ctx.restore();
    this.full = false;
    this.dirty = null;
  }

  private cursorBox: Rect | null = null;
  private readonly curLayer: PaintCursorLayer;

  /** Settings > Canvas > Keyframe effects: the picture shows the opacity, blur and color keys at the Playhead. */
  private compositeEffects(ctx: CanvasRenderingContext2D, c: Content, m: Movie): void {
    const doc = this.doc as PaintDoc;
    const a = animate(c, Math.max(0, this.localOf(c)));
    const parts: string[] = [];
    if (a.blur > 0) parts.push(`blur(${((a.blur * Math.max(m.width, m.height) * 0.05 * this.view.scale) / 2) * this.dpr}px)`);
    if (a.hsb) parts.push(`hue-rotate(${a.hsb.hue}deg) saturate(${Math.max(0, 1 + a.hsb.saturation)}) brightness(${Math.max(0, 1 + a.hsb.brightness)})`);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, a.opacity));
    if (parts.length) {
      if (canvasFilter(ctx)) ctx.filter = parts.join(' ');
      else if (!this.filterSaid) { this.filterSaid = true; this.say(tr('This web view cannot preview blur and color keys here; the exported movie still has them.')); }
    }
    doc.composite(ctx, this.live ?? undefined);
    ctx.restore();
  }

  private drawCursor(): void {
    const p = this.cursor;
    this.cursorBox = null;
    if (!p || !this.cursorShown() || this.interaction || this.tools.mode() !== 'paint' || this.loupe.active || this.dropper.active || this.pickArmed) { this.curLayer.clear(); return; }
    const b = this.brush();
    const st = this.state(b);
    const rr = this.cursorRadius(b, st.size);
    const sx = this.view.ox + p.x * this.view.scale, sy = this.view.oy + p.y * this.view.scale;
    this.curLayer.draw(this.canvas, this.rotM(), { x: sx, y: sy, r: rr, style: this.prefs.outline, colour: this.colour.get(), brush: b, tiltX: this.lastTilt.x, tiltY: this.lastTilt.y, roll: this.rollOn(b) ? this.lastTilt.roll : 0, stroking: !!this.stroke, fill: this.tool !== 'erase' });
  }

  /** Cursor visibility: hover shows it only between strokes, painting only during one. */
  private cursorShown(): boolean {
    const m = this.prefs.cursorMode;
    return m === 'both' || (m === 'hover' && !this.stroke) || (m === 'painting' && !!this.stroke);
  }

  /** The outline can grow with tilt for a brush-shaped outline, so its repaint box does too. */
  private cursorExtent(r: number): number { return this.prefs.outline === 'brush' ? r * 4.4 : r * 1.1; }

  private rollOn(b: Brush): boolean { return this.feel.get(b.id).roll ?? ROLL_NAME.test(b.name); }

  /** Device scale times the canvas rotation: the base matrix every view-space drawing starts from. */
  /** The part of the picture a dirty repaint touches (the clip, mapped back to movie pixels); undefined for a full repaint. */
  private canvasRegion(ctx: CanvasRenderingContext2D, m: Movie): Rect | undefined {
    if (this.full || !this.dirty) return undefined;
    const boxes = this.cursorBox ? [this.dirty, this.cursorBox] : [this.dirty];
    const inv = ctx.getTransform().inverse();
    const d = this.dpr;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const b of boxes) {
      for (const [px, py] of [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]]) {
        const p = inv.transformPoint({ x: px * d, y: py * d });
        x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
      }
    }
    x0 = Math.max(0, Math.floor(x0) - 2); y0 = Math.max(0, Math.floor(y0) - 2);
    const kv = canvasOf(this.content(), m);
    x1 = Math.min(kv.w, Math.ceil(x1) + 2); y1 = Math.min(kv.h, Math.ceil(y1) + 2);
    return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : { x: 0, y: 0, w: 1, h: 1 };
  }

  private rotM(): DOMMatrix {
    const m = new DOMMatrix().scaleSelf(this.dpr);
    return this.view.rot ? m.rotateSelf((this.view.rot * 180) / Math.PI) : m;
  }

  /** Brush outline radius in screen pixels: with dynamic scaling the brush keeps its screen size, else its canvas size. */
  private cursorRadius(b: Brush, size: number): number {
    const m = this.engine.movie;
    const dia = baseDiameter(b, engineSize(size), m ? Math.max(m.width, m.height) : 0);
    const sc = brushScale(this.prefs.scaling, this.view.scale, m?.width ?? 1920, m?.height ?? 1080);
    return Math.max(2, (sc.screenFixed ? dia : dia * sc.k * this.view.scale) / 2);
  }

  private readonly rowPreview = new RowPreview();

  private drawMixed(ctx: CanvasRenderingContext2D, c: Content, m: Movie, editing: boolean): void {
    const local = this.shownAt(c);
    const live = editing ? { row: this.row, draw: (g: OffscreenCanvasRenderingContext2D) => this.doc?.composite(g, this.live ?? undefined) } : { row: -1, draw: () => undefined };
    this.rowPreview.draw(ctx, c, local, live, (g, l) => { const kv = canvasOf(c, m); this.renderer.layersInto(g, l, m, { w: kv.w, h: kv.h }); }, (b) => BLEND_OP[b],
      (g, s, b, alpha) => { if (!isPixelBlend(b)) return false; blendCanvasOnto(g, s, b, alpha); return true; });
  }

  private drawRows(ctx: CanvasRenderingContext2D, c: Content, m: Movie, which: 'below' | 'above' | 'all'): void {
    const g = ctx as unknown as OffscreenCanvasRenderingContext2D;
    for (let i = c.flip.length - 1; i >= 0; i--) {
      if (which === 'below' && i <= this.row) continue;
      if (which === 'above' && i >= this.row) continue;
      const t = c.flip[i];
      if (t.hidden || t.opacity <= 0) continue;
      const local = this.shownAt(c);
      const fi = flipIndexAt(t, local);
      if (fi < 0) continue;
      ctx.save();
      ctx.globalAlpha = t.opacity;
      const kv = canvasOf(c, m);
      const pk = this.playTimer ? this.parked.get(t.frames[fi].id) : undefined;
      if (pk) pk.composite(ctx); else this.renderer.layersInto(g, t.frames[fi].layers, m, { w: kv.w, h: kv.h });
      ctx.restore();
    }
  }

  private drawOutline(ctx: CanvasRenderingContext2D): void {
    if (!this.outline.length) return;
    const v = this.view;
    ctx.beginPath();
    for (const loop of this.outline) {
      loop.forEach((p, i) => { const x = v.ox + p.x * v.scale, y = v.oy + p.y * v.scale; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      ctx.closePath();
    }
    // a finished selection shows only the diagonal lines over the unselected area (the marching line is for drawing one)
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.stroke();
  }

  private checkerPattern: CanvasPattern | null = null;
  private checker(ctx: CanvasRenderingContext2D): CanvasPattern | string {
    if (this.checkerPattern) return this.checkerPattern;
    const t = new OffscreenCanvas(16, 16);
    const x = t.getContext('2d') as OffscreenCanvasRenderingContext2D;
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, 16, 16);
    x.fillStyle = '#d9d9d9'; x.fillRect(0, 0, 8, 8); x.fillRect(8, 8, 8, 8);
    this.checkerPattern = ctx.createPattern(t, 'repeat');
    return this.checkerPattern ?? '#ffffff';
  }

  private docChanged(what: 'pixels' | 'layers' | 'active', rect?: Rect): void {
    if (what === 'pixels' && rect) this.redraw(rect);
    else { this.full = true; this.redraw(); }
    if (what !== 'pixels') this.layersPanel.refresh();
    else if (!this.layersRefresh) this.layersRefresh = window.setTimeout(() => { this.layersRefresh = 0; this.layersPanel.refresh(); if (this.content()?.kind === 'flipbook') this.strip.invalidate(); }, 250);
    this.syncUndo();
  }

  // ---------------------------------------------------------------- chrome

  private syncChrome(): void {
    for (const b of this.root.querySelectorAll<HTMLElement>('.fm-paint-tool[data-tool]')) {
      const t = b.dataset.tool;
      const filling = this.dropper.continuing !== null;
      setClass(b, 'is-active', (t === this.tool && this.tools.mode() === 'paint' && !this.pickArmed && !filling) || (t === 'layers' && this.layersPanel.isOpen()) || (t === 'eyedropper' && this.pickArmed) || (t === 'fill' && filling));
      setClass(b, 'is-filling', t === 'fill' && filling);
    }
    for (const b of this.root.querySelectorAll<HTMLElement>('.fm-paint-word')) {
      const w = b.dataset.w;
      const kept = w === 'scene' || w === 'timeline' ? this.round[w] : null;
      setClass(b, 'is-active', (w === 'settings' && this.settings.isOpen()) || (w === this.tools.mode()) || !!kept);
      if (kept !== null && b.getAttribute('aria-pressed') !== String(kept)) b.setAttribute('aria-pressed', String(kept));
    }
    const c = this.content();
    const where = c?.kind === 'flipbook' ? `${c.flip[this.row]?.name ?? ''} · ${tr('frame {n} of {m}').replace('{n}', String((this.playTimer ? this.playIndex() : this.index) + 1)).replace('{m}', String(c.flip[this.row]?.frames.length ?? 0))}` : '';
    // the top bar keeps only the tools: the label is in the status bar (and the mode pill's tooltip)
    setText(this.frameLabel, where);
    if (this.isOpen()) paintHint(where || null);
    const st = this.state(this.brush());
    setStyleVar(this.sizeSlider, '--v', String(st.size));
    setStyleVar(this.opacitySlider, '--v', String(st.opacity));
    setTitle(this.sizeSlider, tr('Brush size {p}%').replace('{p}', String(Math.round(st.size * 100))));
    setTitle(this.opacitySlider, tr('Brush opacity {p}%').replace('{p}', String(Math.round(st.opacity * 100))));
    const smudging = this.tool === 'smudge';
    setHidden(this.strengthSlider, !smudging);
    if (smudging) {
      setStyleVar(this.strengthSlider, '--v', String(st.strength ?? 0.5));
      setTitle(this.strengthSlider, tr('Smudge strength {p}%').replace('{p}', String(Math.round((st.strength ?? 0.5) * 100))));
    }
    this.slots?.sync();
    setClass(this.root, 'is-side-right', this.prefs.sidebarRight);
    setClass(this.root, 'no-extras', !!this.prefs.hideToolExtras);
    setHidden(this.undoBtn, !!this.prefs.hideUndoButtons);
    setHidden(this.redoBtn, !!this.prefs.hideUndoButtons);
    // another tool or size shows in the ring before the pointer moves
    if (this.cursor) this.drawCursor();
    this.syncUndo();
  }

  private syncUndo(): void {
    const back = this.stepName('undo'), again = this.stepName('redo');
    setDisabled(this.undoBtn, !back);
    setDisabled(this.redoBtn, !again);
    setTitle(this.undoBtn, back ? `${tr('Undo')} ${historyLabel(back)}` : tr('Nothing to undo'));
    setTitle(this.redoBtn, again ? `${tr('Redo')} ${historyLabel(again)}` : tr('Nothing to redo'));
    undoScope.changed();
  }

  private setColourChip(rgb: RGB): void {
    setStyleVar(this.colourBtn, '--c', `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`);
  }

  private brush(tool: PaintTool = this.tool): Brush {
    return brushById(this.brushIds[tool]) ?? brushById(tool === 'paint' ? DEFAULT_PAINT : tool === 'smudge' ? DEFAULT_SMUDGE : DEFAULT_ERASE) ?? BRUSHES[0];
  }

  private state(b: Brush): BrushState {
    const have = this.brushStates[`${this.tool}:${b.id}`];
    const base = have ?? { size: defaultSlider(b), opacity: b.presets[0]?.opacity ?? 1 };
    return this.tool === 'smudge' ? { ...base, strength: have?.strength ?? Math.max(0, Math.min(1, 1 - b.pickup)) } : base;
  }

  private setState(p: Partial<BrushState>): void {
    const b = this.brush();
    this.brushStates[`${this.tool}:${b.id}`] = { ...this.state(b), ...p };
    writeJson(STATE_KEY, this.brushStates);
    this.syncChrome();
  }

  private pickBrush(b: Brush): void {
    this.brushIds[this.tool] = b.id;
    writeJson(TOOL_KEY, this.brushIds);
    this.syncChrome();
  }

  private setTool(t: PaintTool): void {
    // floating brushes close at a second press on the tool in hand, not when the press comes back to it from a fill or another mode
    const again = this.tool === t && this.tools.mode() === 'paint' && !this.pickArmed && !this.dropper.continuing;
    const b = q<HTMLElement>(this.root, `.fm-paint-tool[data-tool="${t}"]`);
    this.dropper.stopContinue();
    this.pickArmed = false;
    this.hideHud();
    if (this.tool !== t) this.lastTool = this.tool;
    if (this.tools.mode() !== 'paint') this.tools.setMode('paint');
    if (this.tool === t && !this.brushPanel.isOpen()) {
      this.closePanels(this.brushPanel);
      this.brushPanel.open(b, t, this.brush(t).id);
    } else {
      this.tool = t;
      this.brushPanel.close(again);
      this.brushPanel.follow(b, t, this.brush(t).id);
    }
    this.syncChrome();
  }

  /** Switches to `to` using the brush (and its size and opacity) of the tool that is active now. */
  private carryBrush(to: PaintTool): void {
    const from = this.tool;
    const b = this.brush(from);
    const st = this.state(b);
    this.brushIds[to] = b.id;
    writeJson(TOOL_KEY, this.brushIds);
    this.brushStates[`${to}:${b.id}`] = { size: st.size, opacity: st.opacity };
    writeJson(STATE_KEY, this.brushStates);
    this.lastTool = from;
    this.tool = to;
    this.hideHud();
    this.brushPanel.close();
    this.brushPanel.follow(q<HTMLElement>(this.root, `.fm-paint-tool[data-tool="${to}"]`), to, b.id);
    this.syncChrome();
    this.say(tr('{brush} carried to {tool}').replace('{brush}', b.name).replace('{tool}', tr(to === 'paint' ? 'Paint' : to === 'smudge' ? 'Smudge' : 'Erase')));
  }

  private closePanels(except?: { close(): void }): void {
    for (const p of [this.colour, this.brushPanel, this.layersPanel, this.settings]) if (p !== except) p.close();
  }

  private setPrefs(p: Partial<PaintPrefs>): void {
    this.prefs = { ...this.prefs, ...p };
    savePaintPrefs(this.prefs);
    if (p.pressure) setPressureCurve(this.prefs.pressure.map(([x, y]) => ({ x, y })));
    this.input.fingerPaints = this.prefs.fingerPaints;
    this.holdUndoBtn.delay = this.holdRedoBtn.delay = this.prefs.undoDelay;
    // the card shows the choice just made, and what depends on it
    if (this.settings.isOpen()) this.settings.refresh();
    this.syncChrome();
    this.full = true;
    this.redraw();
  }

  /** A per-brush feel change: the next stroke reads it; the pressure curve may need to switch now. */
  private applyFeel(): void {
    this.gammaOwn = true;
    this.full = true;
    this.redraw();
  }

  private gammaOwn = false;

  private say(text: string): void {
    setText(this.toastEl, text);
    setHidden(this.toastEl, false);
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => setHidden(this.toastEl, true), 1400);
  }

  private holdHud(ms = 1500): void {
    clearTimeout(this.hudTimer);
    this.hudTimer = window.setTimeout(() => setHidden(this.hud, true), ms);
  }

  private showHud(kind: SliderKind, fine = false): void {
    const st = this.state(this.brush());
    clearTimeout(this.hudTimer);
    this.hudKind = kind;
    const val = kind === 'size' ? st.size : kind === 'opacity' ? st.opacity : st.strength ?? 0;
    const name = kind === 'size' ? tr('Size') : kind === 'opacity' ? tr('Opacity') : tr('Smudge strength');
    setText(this.hudTitle, `${name} ${Math.round(val * 100)}%${fine ? ` · ${tr('Fine control')}` : ''}`);
    setClass(this.hud, 'is-plain', kind === 'strength');
    setHidden(this.hud, false);
    if (kind === 'strength') return;
    const mv = this.engine.movie;
    // a stroke sample made by the brush engine: repainted at most once a frame while the slider moves
    cancelAnimationFrame(this.hudFrame);
    this.hudFrame = requestAnimationFrame(() => {
      const s2 = this.state(this.brush());
      const col = this.colour.get();
      // the sample sits on a ground that contrasts with the color, and the Size bubble shows the stroke at full strength
      setClass(this.hud, 'is-lightink', 0.299 * col.r + 0.587 * col.g + 0.114 * col.b > 150);
      drawBubble(this.hudDot, { brush: this.brush(), size: engineSize(s2.size), opacity: kind === 'opacity' ? s2.opacity : 1, color: col, canvasLong: mv ? Math.max(mv.width, mv.height) : 0, viewScale: this.view.scale });
    });
  }

  private hudFrame = 0;

  /** The size and opacity bubble goes away at once: a tool switch, Esc or a press on the picture. */
  private hideHud(): void {
    clearTimeout(this.hudTimer);
    cancelAnimationFrame(this.hudFrame);
    if (!this.hud.hidden) setHidden(this.hud, true);
  }

  /** Settings > Crop and resize: asks, saves the open frame, re-bakes the pixels as new assets, then reloads the frame. */
  private async cropResize(): Promise<void> {
    const c = this.content();
    const m = this.engine.movie;
    if (!c || !m || this.busy || !this.contentId) return;
    const k = canvasOf(c, m);
    const inPlace = this.cssW >= 560 && this.cssH >= 420;
    if (inPlace) this.cropSurface ??= new CropSurface(this.root); else this.cropDialog ??= new CropResizeDialog();
    // a small flat picture of the open frame for the dialog's preview
    let picture: OffscreenCanvas | null = null;
    if (this.doc) {
      const sc = Math.min(1, 1024 / Math.max(k.w, k.h));
      picture = new OffscreenCanvas(Math.max(1, Math.round(k.w * sc)), Math.max(1, Math.round(k.h * sc)));
      const g = picture.getContext('2d') as OffscreenCanvasRenderingContext2D;
      g.scale(sc, sc);
      this.doc.composite(g);
    }
    const ask = { stage: { w: m.width, h: m.height, background: m.background, transparent: m.transparent }, canvas: k, picture, flipbook: c.kind === 'flipbook' };
    let p;
    if (inPlace && this.cropSurface) {
      // Flipbook: every movie frame of the longest row can be scrubbed; each is drawn on demand
      const sc = Math.min(1, 1024 / Math.max(k.w, k.h));
      const pictureAt = c.kind !== 'flipbook' ? undefined : (time: number): CanvasImageSource | null => {
        const cur = this.content();
        if (!cur) return null;
        const out = new OffscreenCanvas(Math.max(1, Math.round(k.w * sc)), Math.max(1, Math.round(k.h * sc)));
        const g = out.getContext('2d') as OffscreenCanvasRenderingContext2D;
        g.scale(sc, sc);
        // the same row compositor as the canvas: row masks, blends and clipping show in the time bar picture
        const editing = this.doc && flipIndexAt(cur.flip[this.row], time) === this.index;
        const live = { row: editing ? this.row : -1, draw: (lg: OffscreenCanvasRenderingContext2D) => this.doc?.composite(lg as unknown as CanvasRenderingContext2D) };
        this.rowPreview.draw(g, cur, time, live, (lg, l) => this.renderer.layersInto(lg, l, m, { w: k.w, h: k.h }), (b) => BLEND_OP[b],
          (lg, s, b, alpha) => { if (!isPixelBlend(b)) return false; blendCanvasOnto(lg, s, b, alpha); return true; });
        return out;
      };
      const frames = c.kind === 'flipbook' ? Math.max(1, flipOps.flipDuration(c)) : 1;
      const at = c.kind === 'flipbook' ? flipStartOf(c.flip[this.row], this.index) : 0;
      p = await this.cropSurface.open({ ...ask, frames, at: Math.min(at, frames - 1), pictureAt });
    } else p = await (this.cropDialog as CropResizeDialog).open2(ask);
    if (!p || !this.contentId) return;
    if (p.rect.x === k.x && p.rect.y === k.y && p.rect.w === k.w && p.rect.h === k.h) return;
    this.busy = true;
    this.cancelStroke();
    this.tools.finish();
    await this.commitDoc();
    const now = this.content();
    if (!now) { this.busy = false; return; }
    const rs = p.mode === 'resample';
    this.progress.show(tr(rs ? 'Resampling the canvas...' : 'Cropping the canvas...'), 0);
    let baked: Awaited<ReturnType<typeof bakeCanvas>>;
    try {
      baked = await bakeCanvas(this.engine, now, p, (done, total) => this.progress.show(
        tf(rs ? 'Resampling picture {done} of {total}' : 'Cropping picture {done} of {total}', { done: String(done), total: String(total) }), done / Math.max(1, total)));
    } finally { this.progress.hide(); }
    const blobs = new Map<string, Blob>();
    for (const { asset, blob } of baked.assets) { this.engine.assets.set(asset.id, blob); blobs.set(asset.id, blob); }
    await this.renderer.preload(blobs);
    const id = this.contentId;
    this.engine.run('Crop and resize', (mv) => {
      const assets = { ...mv.assets };
      for (const { asset } of baked.assets) assets[asset.id] = asset;
      return updateAny({ ...mv, assets }, id, () => baked.content);
    });
    await this.loadDoc();
    this.busy = false;
    this.fit();
    this.syncChrome();
    this.strip.invalidate();
    this.full = true;
    this.redraw();
  }

  /** A picked picture as a bitmap; TGA and TIFF go through the app's own decoders (the browser has none). */
  private async bitmapOf(f: File): Promise<ImageBitmap> {
    const name = f.name.toLowerCase();
    if (/\.(tga|targa|tif|tiff)$/.test(name)) {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const pic = /\.(tif|tiff)$/.test(name) ? decodeTiff(bytes) : decodeTga(bytes);
      const px = new ImageData(pic.width, pic.height);
      px.data.set(pic.rgba);
      return createImageBitmap(px);
    }
    return createImageBitmap(f);
  }

  private insertPhoto(any = false): void {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = any ? 'image/*,.tga,.targa,.tif,.tiff,.heic,.heif,.bmp,.gif,.webp,.avif' : 'image/*';
    input.multiple = true;
    input.addEventListener('change', () => {
      // each picked picture becomes its own layer, in the order picked
      const files = Array.from(input.files ?? []);
      const doc = this.doc;
      const m = this.engine.movie;
      if (!files.length || !doc || !m) return;
      for (const f of files) void this.bitmapOf(f).then((bmp) => {
        const layer = doc.addLayer(undefined, f.name.replace(/\.[^.]+$/, '') || 'Photo');
        const m = doc; // the photo fits the canvas, not the movie
        const cv = new OffscreenCanvas(m.width, m.height);
        const x = cv.getContext('2d', { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D;
        const s = Math.min(1, m.width / bmp.width, m.height / bmp.height);
        x.drawImage(bmp, (m.width - bmp.width * s) / 2, (m.height - bmp.height * s) / 2, bmp.width * s, bmp.height * s);
        bmp.close();
        const before = new Uint8ClampedArray(layer.raster.data);
        layer.raster.data.set(x.getImageData(0, 0, m.width, m.height).data);
        const rect = { x: 0, y: 0, w: m.width, h: m.height };
        doc.markDirty(layer.id, rect);
        doc.commitPatch({ layer: layer.id, rect, before, after: new Uint8ClampedArray(layer.raster.data) }, 'Insert photo');
      });
    });
    input.click();
  }

  // ---------------------------------------------------------------- selection

  private setSelection(m: Mask | null): void {
    if (this.selection && this.selection !== m) this.prevSel = this.selection;
    this.selection = m;
    this.outline = m ? this.tools.outlineOf(m) : [];
    this.maskOverlay = null;
    if (m) {
      const cv = new OffscreenCanvas(m.width, m.height);
      const x = cv.getContext('2d') as OffscreenCanvasRenderingContext2D;
      const img = x.createImageData(m.width, m.height);
      const d = img.data;
      for (let i = 0, p = 0; i < m.data.length; i++, p += 4) {
        const out = 255 - m.data[i];
        if (!out) continue;
        const stripe = ((i % m.width) + Math.floor(i / m.width)) % 12 < 6;
        d[p] = stripe ? 40 : 120; d[p + 1] = stripe ? 40 : 120; d[p + 2] = stripe ? 48 : 128; d[p + 3] = out;
      }
      x.putImageData(img, 0, 0);
      this.maskOverlay = cv;
    }
    this.full = true;
    this.redraw();
  }

  private toolHost(): ToolHost {
    return {
      doc: () => this.doc,
      selection: () => this.selection,
      setSelection: (m) => this.setSelection(m),
      color: () => this.colour.get(),
      toCanvas: (x, y) => this.toCanvas(x, y),
      view: () => this.view,
      unrotate: (x, y) => unrotate(this.view, x, y),
      setLive: (fn) => { this.live = fn; this.full = true; this.redraw(); },
      redraw: () => { this.full = true; this.redraw(); },
      setInteraction: (h) => { this.interaction = h; this.cursor = null; this.full = true; this.redraw(); },
      say: (t) => this.say(t),
      modeChanged: () => { this.dropper.stopContinue(); this.closePanels(); this.syncChrome(); },
      clipMenu: (x, y) => this.clip.openMenu(x, y),
      reloadSelection: () => this.reloadSelection(),
      layerSelection: () => this.layersPanel.selectedLeaves(),
    };
  }

  // ---------------------------------------------------------------- input

  private wire(): void {
    const mode = q<HTMLButtonElement>(this.root, '.fm-paint-mode');
    mode.addEventListener('click', (e) => {
      const r = mode.getBoundingClientRect();
      const host = this.root.getBoundingClientRect();
      this.menu.hidden = !this.menu.hidden;
      setText(q(this.menu, '.fm-paint-menu-finish'), tr(this.content()?.kind === 'flipbook' ? 'Finish Flipbook' : 'Finish Drawing'));
      setHidden(q(this.menu, '.fm-paint-menu-sub'), true);
      this.menu.style.transform = `translate(${Math.round(r.left - host.left)}px, ${Math.round(r.bottom - host.top + 6)}px)`;
      e.stopPropagation();
    });
    mode.addEventListener('dblclick', () => { this.menu.hidden = true; void this.done(); });
    this.menu.addEventListener('click', (e) => {
      const m = (e.target as HTMLElement).closest<HTMLElement>('[data-m]')?.dataset.m;
      // Help opens its submenu in place
      if (m === 'help-toggle') { const sub = q<HTMLElement>(this.menu, '.fm-paint-menu-sub'); setHidden(sub, !sub.hidden); return; }
      this.menu.hidden = true;
      if (m === 'done') void this.done();
      // Discard throws the strokes away, so it asks first
      if (m === 'cancel') void confirmAction(tr('Discard changes?'), tr('Everything drawn since this was opened is thrown away.'), tr('Discard'), true).then((ok) => { if (ok) this.discard(); });
      if (m === 'help') this.commands?.run('help');
      if (m === 'help-center') this.commands?.run('help-center');
    });
    this.root.addEventListener('pointerdown', (e) => { if (!this.menu.contains(e.target as Node) && !mode.contains(e.target as Node)) this.menu.hidden = true; }, true);

    // press and hold an unselected Paint, Smudge or Erase button: switch to it and carry the current brush across
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('.fm-paint-tool[data-tool="paint"], .fm-paint-tool[data-tool="smudge"], .fm-paint-tool[data-tool="erase"]')) {
      let timer = 0;
      const clear = (): void => { if (timer) { clearTimeout(timer); timer = 0; } };
      b.addEventListener('pointerdown', (e) => {
        clear();
        const t = b.dataset.tool as PaintTool;
        if (e.button !== 0 || t === this.tool || this.tools.mode() !== 'paint') return;
        timer = window.setTimeout(() => {
          timer = 0;
          this.carryBrush(t);
          b.dataset.carried = '1';
        }, 520);
      });
      for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, clear);
      // the click that ends a carry hold must not also open the brush panel
      b.addEventListener('click', (e) => { if (b.dataset.carried) { delete b.dataset.carried; e.stopImmediatePropagation(); } }, true);
    }
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('.fm-paint-tool')) {
      b.addEventListener('click', () => {
        const t = b.dataset.tool;
        if (t === 'layers') {
          if (this.layersPanel.isOpen()) this.layersPanel.close(true);
          else { this.closePanels(this.layersPanel); this.layersPanel.open(b); }
          this.syncChrome();
          return;
        }
        if (t === 'eyedropper') { this.toggleEyedropper(); return; }
        if (t === 'fill') { this.toggleFill(); return; }
        this.setTool(t as PaintTool);
      });
    }
    // press and hold Select brings back the previous selection
    const selWord = q<HTMLButtonElement>(this.root, '.fm-paint-word[data-w="select"]');
    let selHeld = false;
    selWord.addEventListener('pointerdown', () => {
      selHeld = false;
      clearTimeout(this.selHold);
      this.selHold = window.setTimeout(() => { selHeld = true; if (this.tools.mode() !== 'select') this.tools.setMode('select'); this.reloadSelection(); this.syncChrome(); }, 550);
    });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) selWord.addEventListener(ev, () => clearTimeout(this.selHold));
    selWord.addEventListener('click', (e) => { if (selHeld) { selHeld = false; e.stopImmediatePropagation(); } }, true);
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('.fm-paint-word')) {
      b.addEventListener('click', () => {
        const w = b.dataset.w;
        if (w === 'scene' || w === 'timeline') this.setRound(w);
        else if (w === 'settings') {
          if (this.settings.isOpen()) this.settings.close();
          else { this.closePanels(this.settings); this.settings.open(b); }
        } else if (w === 'filters') {
          this.closePanels();
          this.tools.openFilters(b);
        } else if (w === 'select' || w === 'transform') {
          this.closePanels();
          const go = (): void => { this.tools.setMode(this.tools.mode() === w ? 'paint' : w); this.syncChrome(); };
          // a stroke's last pixels may still be landing from the paint worker: wait for its commit, then read the layer
          if (this.landing) { void this.landing.then(go); return; }
          go();
        }
        this.syncChrome();
      });
    }

    // colour: click opens the panel; dragging the chip onto the canvas fills (color drop)
    this.colourBtn.addEventListener('pointerdown', (e) => {
      const d = this.drop = { id: e.pointerId, x: e.clientX, y: e.clientY, dragging: false, wait: 0, px: e.clientX, py: e.clientY, hold: 0, held: false as boolean };
      this.colourBtn.setPointerCapture(e.pointerId);
      // holding the chip still swaps to the previous color
      d.hold = window.setTimeout(() => {
        if (this.drop !== d || d.dragging) return;
        d.held = true;
        this.previousColour();
      }, 500);
    });
    this.colourBtn.addEventListener('pointermove', (e) => {
      const d = this.drop;
      if (!d || d.id !== e.pointerId) return;
      if (!d.dragging && !d.held && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) { d.dragging = true; clearTimeout(d.hold); void this.readEdges(); this.say('Drop on the canvas to fill'); }
      if (!d.dragging) return;
      if (this.dropper.active) { this.dropper.drag(e.clientX, e.clientY); return; }
      // holding still over the picture drops the fill, then a horizontal drag sets its threshold
      d.px = e.clientX; d.py = e.clientY;
      clearTimeout(d.wait);
      if (document.elementFromPoint(e.clientX, e.clientY) === this.canvas) {
        d.wait = window.setTimeout(() => { if (this.drop === d) this.dropper.begin(d.px, d.py, this.colour.get()); }, 380);
      }
    });
    this.colourBtn.addEventListener('pointercancel', () => {
      const d = this.drop;
      this.drop = null;
      if (d) { clearTimeout(d.wait); clearTimeout(d.hold); }
      this.dropper.cancel();
    });
    this.colourBtn.addEventListener('pointerup', (e) => {
      const d = this.drop;
      this.drop = null;
      if (!d || d.id !== e.pointerId) return;
      clearTimeout(d.wait);
      clearTimeout(d.hold);
      if (d.held) return;
      if (this.dropper.active) { this.finishDrop(); return; }
      if (d.dragging) { this.colourDrop(e.clientX, e.clientY); return; }
      if (this.colour.isOpen()) this.colour.close(true);
      else { this.closePanels(this.colour); this.colour.open(this.colourBtn); }
    });

    const sliderHost = {
      apply: (kind: SliderKind, v: number, fine: boolean): void => {
        this.setState(kind === 'size' ? { size: v } : kind === 'opacity' ? { opacity: Math.max(0.01, v) } : { strength: v });
        this.showHud(kind, fine);
      },
      end: (): void => this.holdHud(),
    };
    const nodes: Record<SliderKind, HTMLElement> = { size: this.sizeSlider, opacity: this.opacitySlider, strength: this.strengthSlider };
    for (const k of ['size', 'opacity', 'strength'] as SliderKind[]) wireSlider(nodes[k], k, () => this.state(this.brush())[k] ?? 0, sliderHost);
    // the preview bubble stays up a moment after the slider lets go so its marker buttons can be pressed
    this.hud.addEventListener('pointerenter', () => clearTimeout(this.hudTimer));
    this.hud.addEventListener('pointerleave', () => this.holdHud(700));
    this.hud.addEventListener('click', (e) => {
      const act = (e.target as HTMLElement).closest<HTMLElement>('[data-h]')?.dataset.h;
      if (this.hudKind === 'strength' || !act) return;
      if (act === 'plus') this.slots?.storeNext(this.hudKind); else this.slots?.clearAt(this.hudKind);
      this.holdHud();
    });
    this.holdUndoBtn.bind(this.undoBtn, () => this.undo());
    this.holdRedoBtn.bind(this.redoBtn, () => this.redo());

    const cv = this.canvas;
    // events the app dispatches itself (a linked tablet) have no live pointer to capture; that must not stop the stroke
    const proto = HTMLElement.prototype;
    cv.setPointerCapture = (id: number): void => { try { proto.setPointerCapture.call(cv, id); } catch { /* synthetic pointer */ } };
    cv.releasePointerCapture = (id: number): void => { try { proto.releasePointerCapture.call(cv, id); } catch { /* synthetic pointer */ } };
    cv.addEventListener('pointerdown', (e) => this.down(e));
    cv.addEventListener('pointermove', (e) => this.move(e));
    cv.addEventListener('pointerup', (e) => this.up(e));
    cv.addEventListener('pointercancel', (e) => this.up(e, true));
    // capture dropped with no button down: the lift never reached us
    cv.addEventListener('lostpointercapture', (e) => { if (this.stroke && e.pointerId === this.strokePointer && e.buttons === 0) this.up(e); });
    cv.addEventListener('pointerleave', (e) => { this.input.runtime.arbiter.leave(e); if (this.cursor) { this.cursor = null; this.full = true; this.redraw(); } });
    cv.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    cv.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const m = this.tools.mode();
      // a right-click opens the Copy & Paste menu; a pen's barrel button has its own job
      if ((e as PointerEvent).pointerType === 'pen' || this.stroke || (m !== 'paint' && m !== 'select')) return;
      this.clip.openMenu(e.clientX, e.clientY);
    });
    cv.addEventListener('dblclick', (e) => { if (this.tools.mode() === 'paint' && e.altKey) this.fit(); });

    window.addEventListener('keydown', (e) => this.key(e), true);
    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') this.space = false;
      if (e.key === 'Shift') this.qs.shift(false);
      if (e.key === 'Alt' && this.loupe.active && !this.loupe.held) this.loupe.hide();
    }, true);
    window.addEventListener('blur', () => { this.space = false; if (this.loupe.active) this.loupe.hide(); });
  }

  private colourDrop(clientX: number, clientY: number): void {
    if (!this.dropper.begin(clientX, clientY, this.colour.get())) { this.dropper.cancel(); return; }
    this.finishDrop();
  }

  // ---------------------------------------------------------------- commands, colour tools

  /** The Draw & Paint commands for the app's command table (remappable, listed in the palette). */
  paintCommands(): Command[] {
    return paintCommandDefs({ isOpen: () => this.isOpen(), run: (id) => this.runCmd(id) });
  }

  /** Hands over the app's command table so rebound keys reach Draw & Paint. */
  useCommands(c: Commands): void { this.commands = c; }

  private nudgeState(kind: 'size' | 'opacity', delta: number): void {
    const st = this.state(this.brush());
    const v = kind === 'size' ? stepSlider(st.size, delta > 0 ? 1 : -1) : Math.max(0.01, Math.min(1, st[kind] + delta));
    this.setState({ [kind]: v } as Partial<BrushState>);
    this.say(`${kind === 'size' ? tr('Size') : tr('Opacity')} ${Math.round(v * 100)}%`);
  }

  private runCmd(id: PaintCmdId): void {
    if (!this.isOpen() || this.busy) return;
    const editing = this.tools.mode() === 'paint' || this.tools.mode() === 'select';
    switch (id) {
      case 'paint-tool-paint': this.setTool('paint'); break;
      case 'paint-tool-smudge': this.setTool('smudge'); break;
      case 'paint-tool-erase':
        // a second press returns to the tool that was active before
        if (this.tool === 'erase' && this.tools.mode() === 'paint' && (!this.brushPanel.isOpen() || this.brushPanel.isDetached())) this.setTool(this.lastTool === 'erase' ? 'paint' : this.lastTool);
        else this.setTool('erase');
        break;
      case 'paint-last-tool': this.setTool(this.lastTool); break;
      case 'paint-colour-panel':
        if (this.colour.isOpen()) this.colour.close(true);
        else { this.closePanels(this.colour); this.colour.open(this.colourBtn); }
        break;
      case 'paint-layers-panel': q<HTMLButtonElement>(this.root, '.fm-paint-tool[data-tool="layers"]').click(); break;
      case 'paint-size-down': this.nudgeState('size', -0.05); break;
      case 'paint-size-up': this.nudgeState('size', 0.05); break;
      case 'paint-opacity-down': this.nudgeState('opacity', -0.05); break;
      case 'paint-opacity-up': this.nudgeState('opacity', 0.05); break;
      case 'paint-size-prev': this.slots?.step('size', -1); break;
      case 'paint-size-next': this.slots?.step('size', 1); break;
      case 'paint-opacity-prev': this.slots?.step('opacity', -1); break;
      case 'paint-opacity-next': this.slots?.step('opacity', 1); break;
      case 'paint-prev-colour': this.previousColour(); break;
      case 'paint-eyedropper': this.toggleEyedropper(); break;
      case 'paint-fill': this.toggleFill(); break;
      case 'paint-play': if (this.content()?.kind === 'flipbook') { if (this.playTimer) this.stopPlay(); else void this.startPlay(); } break;
      case 'paint-cut': if (editing) this.clip.cut(); break;
      case 'paint-copy': if (editing) this.clip.copy(); break;
      case 'paint-paste': if (editing) void this.clip.paste(); break;
      case 'paint-duplicate': if (editing) this.clip.duplicate(); break;
      case 'paint-cut-paste': if (editing) this.clip.cutPaste(); break;
      case 'paint-clear': if (editing) this.clip.clear(); break;
      case 'paint-merge-down': {
        const doc = this.doc;
        if (doc && doc.canMergeDown(doc.active)) doc.mergeDown(doc.active); else this.say(tr('Nothing below to merge with'));
        break;
      }
    }
  }

  private previousColour(): void {
    if (this.colour.togglePrevious()) this.say(tr('Previous color'));
    else this.say(tr('No previous color yet'));
  }

  private toggleEyedropper(): void {
    this.pickArmed = !this.pickArmed;
    if (this.pickArmed) {
      this.dropper.stopContinue();
      if (this.tools.mode() !== 'paint') this.tools.setMode('paint');
      this.closePanels();
      this.say(tr('Click the picture to pick a color'));
    }
    this.full = true;
    this.redraw();
    this.syncChrome();
  }

  private toggleFill(): void {
    if (this.dropper.continuing) this.dropper.stopContinue();
    else {
      this.pickArmed = false;
      if (this.tools.mode() !== 'paint') this.tools.setMode('paint');
      this.closePanels();
      // the ColorDrop toast ("Continue filling" and the tick) now says it; the how-to is the button's tooltip
      this.dropper.startContinue(this.colour.get());
      void this.readEdges();
    }
    this.syncChrome();
  }

  /** SwatchDrop: a swatch carried out of the Color panel fills like the chip does. */
  private swatchDrag(e: { color: RGB; x: number; y: number; phase: 'start' | 'move' | 'end' | 'cancel' }): void {
    if (e.phase === 'start') {
      this.swatchDrop = { color: e.color, wait: 0, px: e.x, py: e.y };
      void this.readEdges();
      this.say(tr('Drop on the canvas to fill'));
      return;
    }
    const s = this.swatchDrop;
    if (!s) return;
    if (e.phase === 'move') {
      if (this.dropper.active) { this.dropper.drag(e.x, e.y); return; }
      s.px = e.x; s.py = e.y;
      clearTimeout(s.wait);
      if (document.elementFromPoint(e.x, e.y) === this.canvas) {
        s.wait = window.setTimeout(() => { if (this.swatchDrop === s) this.dropper.begin(s.px, s.py, s.color); }, 380);
      }
      return;
    }
    clearTimeout(s.wait);
    this.swatchDrop = null;
    if (e.phase === 'cancel') { this.dropper.cancel(); return; }
    this.colour.set(s.color);
    this.setColourChip(s.color);
    if (this.dropper.active) this.finishDrop(s.color);
    else if (document.elementFromPoint(e.x, e.y) === this.canvas) {
      if (!this.dropper.begin(e.x, e.y, s.color)) this.dropper.cancel(); else this.finishDrop(s.color);
    }
  }

  /** Keep the selection that was active before the current one so it can be brought back. */
  private reloadSelection(): void {
    const p = this.prevSel;
    if (!p) { this.say(tr('No previous selection')); return; }
    this.setSelection(p);
    this.say(tr('Previous selection'));
  }

  /** The pointer lifted on a color drop: keep the fill and stay in continue-fill. */
  private finishDrop(color?: RGB): void {
    const c = color ?? this.colour.get();
    if (!this.dropper.end()) return;
    this.syncUndo();
    this.colour.commit(c);
  }

  /** A Pencil squeeze or double tap, as the person mapped it. Outside Draw & Paint only Undo applies. */
  private pencilAction(action: string): void {
    if (!this.isOpen()) { if (action === 'undo') this.commands?.run('undo'); return; }
    if (this.busy || this.stroke || this.interaction) return;
    if (action === 'color') this.runCmd('paint-colour-panel');
    else if (action === 'toggle') this.runCmd('paint-tool-erase');
    else if (action === 'previous') this.runCmd('paint-last-tool');
    else if (action === 'brush') this.runCmd('paint-tool-paint');
    else if (action === 'eraser') { if (this.tool !== 'erase' || this.tools.mode() !== 'paint') this.setTool('erase'); }
    else if (action === 'undo') this.undo();
  }

  /** Undo and redo never run under a live stroke, transform or filter (their patches would be built on stale bytes). */
  private undo(): void {
    if (this.playTimer) this.stopPlay();
    if (this.busy || this.remote || this.queued.length) { this.askHistory('undo'); return; }
    if (this.stroke) return;
    if (this.tools.mode() === 'transform' || this.tools.mode() === 'filters') { this.tools.cancel(); return; }
    void this.step('undo');
  }
  private redo(): void {
    if (this.playTimer) this.stopPlay();
    if (this.busy || this.remote || this.queued.length) { this.askHistory('redo'); return; }
    if (this.stroke || this.tools.mode() === 'transform' || this.tools.mode() === 'filters') return;
    if (this.canRedoAuto()) void this.redoAuto();
    else void this.step('redo');
  }

  /** Undo and Redo of the studio for the menus, the status bar and the keys pressed in the Timeline. */
  private readonly scope: UndoScope = {
    undo: () => this.undo(), redo: () => this.redo(),
    undoName: () => this.stepName('undo'), redoName: () => this.stepName('redo'),
    top: () => this.bar.getBoundingClientRect().bottom + 12,
  };

  /** A movie step was just made: it belongs after the newest stroke of the open picture, and after every save still on its way. */
  private markStep(): void {
    const s = this.engine.history.past.at(-1);
    if (!s || this.older.has(s) || this.marks.has(s)) return;
    this.marks.set(s, { doc: this.doc, top: this.doc?.history.top() ?? null });
    for (const later of this.saves) later.add(s);
  }

  /** The movie step Undo or Redo would take, or null: none was made in the studio, or something was drawn since the last Undo. */
  private movieStep(which: 'undo' | 'redo'): Step | null {
    const h = this.engine.history, s = (which === 'undo' ? h.past : h.future).at(-1), doc = this.doc;
    if (!s || this.older.has(s)) return null;
    const m = this.marks.get(s);
    return which === 'undo' || !doc || (m?.doc === doc ? m.top === doc.history.top() : !doc.canUndo()) ? s : null;
  }

  /** Whether the next Undo or Redo takes a stroke of the open picture or a step of the movie: the one made last, or undone last. */
  private nextStep(which: 'undo' | 'redo'): 'paint' | 'movie' | null {
    const doc = this.doc, s = this.movieStep(which), m = s ? this.marks.get(s) : undefined;
    if (which === 'undo') {
      if (doc?.canUndo() && !(m && !m.save && m.doc === doc && m.top === doc.history.top())) return 'paint';
      return s || [...this.pending.keys()].some((k) => k !== this.docKey) ? 'movie' : null;
    }
    if (s && !(m?.doc !== doc && doc?.canRedo())) return 'movie';
    return doc?.canRedo() ? 'paint' : null;
  }

  private stepName(which: 'undo' | 'redo'): string | null {
    const kind = this.nextStep(which), doc = this.doc;
    if (which === 'redo' && this.canRedoAuto()) return 'Paint';
    return kind === 'movie' ? this.movieStep(which)?.label ?? 'Paint' : kind === 'paint' ? (which === 'undo' ? doc?.undoLabel() : doc?.redoLabel()) ?? null : null;
  }

  private async step(which: 'undo' | 'redo'): Promise<void> {
    const wait = this.pending.size > 0 && (this.pending.has(this.docKey) || this.nextStep(which) === 'movie');
    if (wait) {
      // a save on its way takes its place in the history first
      this.busy = true;
      await this.saving;
      this.busy = false;
      if (!this.contentId) return;
      this.follow('undo');
    }
    const kind = this.nextStep(which), doc = this.doc;
    if (kind === 'paint' && doc) {
      if (which === 'undo') doc.undo(); else doc.redo();
      this.follow(which);
      this.syncUndo();
      if (which === 'undo') this.undoAuto();
    } else if (kind === 'movie') this.stepMovie(which);
    if ((wait || kind === 'movie') && this.contentId && !this.busy) this.settleFrame();
  }

  private stepMovie(which: 'undo' | 'redo'): void {
    const h = this.engine.history, s = this.movieStep(which);
    if (!s) return;
    const m = this.marks.get(s);
    this.engine[which]();
    const back = (which === 'undo' ? h.future : h.past).at(-1);
    if (back) this.marks.set(back, m?.save ? m : { doc: this.doc, top: this.doc?.history.top() ?? null });
    const c = this.content(), key = m?.save?.key;
    if (!c || key === undefined) return;
    if (key !== this.frameKey(c)) {
      // strokes of another frame went or came back: that frame opens, so it can be seen
      this.pendingNav = placeOf(c, key);
    } else if (m?.doc === this.doc) {
      // a picture that cannot go back by itself is read again
      this.parked.delete(key);
      this.busy = true;
      void this.loadDoc().then(() => this.settleFrame());
    }
  }

  /** A save goes along with the strokes it holds: with the last of them undone it is undone too, without a word, and it comes back with them. */
  private follow(which: 'undo' | 'redo'): void {
    const h = this.engine.history;
    for (;;) {
      const doc = this.doc, s = (which === 'undo' ? h.past : h.future).at(-1), m = s ? this.marks.get(s) : undefined;
      if (!doc || !m?.save || m.doc !== doc || m.save.from === m.top || doc.history.top() !== (which === 'undo' ? m.save.from : m.top) || !doc.canRewind()) return;
      this.ownRun = true;
      try { this.engine[which](true); } finally { this.ownRun = false; }
      const back = (which === 'undo' ? h.future : h.past).at(-1);
      if (back) this.marks.set(back, m);
      doc.rewind();
      const c = this.content();
      if (c) this.seenLayers = this.frameLayers(c);
      this.strip.refresh();
    }
  }

  private key(e: KeyboardEvent): void {
    if (!this.isOpen() || this.cropSurface?.isOpen || anyDialogOpen() || menuTakes(e)) return;
    const t = e.target as HTMLElement | null;
    // a ticked box or a slider keeps the focus, but Undo and the other shortcuts are still the studio's
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable) && !((e.metaKey || e.ctrlKey) && !textFieldFocused())) return;
    // a modal dialog keeps its own keys (Space and Enter in the brush import list)
    if (t && t.closest('.fm-bi-list')) return;
    // the Timeline and the panels beside the picture keep their keys while the focus is in them
    if (besidePaint(t)) return;
    // Delete, Extend, Contract, Push, Pull, Fill duration and Escape on the focused frame strip
    if (t && !e.metaKey && !e.ctrlKey && !e.altKey && this.strip.root.contains(t) && this.strip.handleKey(e)) { e.preventDefault(); e.stopPropagation(); return; }
    if (e.key === 'Shift') this.qs.shift(true);
    if (e.key === 'Alt') {
      if (this.lastMouse && !this.stroke && !this.interaction && this.tools.mode() === 'paint' && !e.repeat) this.showLoupe(this.lastMouse.x, this.lastMouse.y, false);
      return;
    }
    const mod = e.metaKey || e.ctrlKey;
    let handled = true;
    // the remappable Draw & Paint commands (tools, size and opacity, colors, clipboard)
    const cmd = paintCommandFor(e, this.commands);
    if (cmd) {
      if (!e.repeat || cmd.repeat) this.runCmd(cmd.id);
      e.preventDefault(); e.stopPropagation();
      return;
    }
    if (mod && e.key.toLowerCase() === 'z') { if (e.shiftKey) this.redo(); else this.undo(); }
    else if (mod && e.key.toLowerCase() === 'y') this.redo();
    else if (mod && e.key === '0') this.fit();
    else if (mod && e.shiftKey && e.key.toLowerCase() === 'd') this.reloadSelection();
    else if (mod && e.key.toLowerCase() === 'd') this.setSelection(null);
    else if (mod && e.key.toLowerCase() === 's') { void this.done(true); handled = false; }
    else if (mod) handled = false;
    else if (e.code === 'Space') { this.space = true; }
    else if (e.key === 'Escape' && this.previewSaved) this.togglePreview();
    else if (e.key === 'Escape') {
      this.hideHud();
      if (this.strip.closeMenus()) { e.preventDefault(); e.stopPropagation(); return; }
      if (this.brushPanel.isOpen() && this.brushPanel.closeInner()) { e.preventDefault(); e.stopPropagation(); return; }
      if (this.layersPanel.isOpen() && this.layersPanel.closeInner()) { e.preventDefault(); e.stopPropagation(); return; }
      // panels that float over the picture stay
      const open = this.settings.isOpen() || [this.colour, this.brushPanel, this.layersPanel].some((p) => p.isOpen() && !p.isDetached()) || !this.menu.hidden || this.clip.isOpen();
      if (open) { this.closePanels(); this.clip.hide(); this.menu.hidden = true; this.syncChrome(); }
      else if (this.pickArmed || this.dropper.continuing) { this.pickArmed = false; this.dropper.stopContinue(); this.syncChrome(); }
      else if (this.tools.mode() !== 'paint') this.tools.cancel();
      // with nothing open Escape does nothing: a Drawing or Flipbook is left by Finish (title menu or double-click), never by a stray key
    }
    else if (e.key === 'Enter') { if (this.tools.mode() !== 'paint') this.tools.finish(); else void this.done(); }
    else if (e.key === '0') this.fit();
    else if (e.key === 'r' || e.key === 'R') {
      resetRotation(this.view, { width: this.cssW, height: this.cssH });
      this.full = true;
      this.redraw();
      this.say('Rotation reset');
    }
    else if (this.tools.mode() === 'transform' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
      const dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
      this.tools.nudge(dx, dy, e.shiftKey);
    }
    else if (this.content()?.kind === 'flipbook' && (e.key === ',' || e.key === '.' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      const t2 = this.content()?.flip[this.row];
      const n = t2?.frames.length ?? 1;
      const dir = e.key === ',' || e.key === 'ArrowLeft' ? -1 : 1;
      const base = this.navBase();
      // the arrows stop at the first and last drawing; they wrap only when the movie loops and Shift is held
      const wrap = this.engine.movie?.playback === 'loop' && e.shiftKey;
      void this.gotoFrame(base.row, wrap ? (base.index + dir + n) % n : Math.max(0, Math.min(n - 1, base.index + dir)));
    } else handled = false;
    if (handled) { e.preventDefault(); e.stopPropagation(); }
  }

  private wheel(e: WheelEvent): void {
    e.preventDefault();
    const r = this.canvas.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    // a notched mouse wheel zooms; a trackpad's smooth two-finger scroll still pans
    const notched = e.deltaMode === 1 || (e.deltaX === 0 && Math.abs(e.deltaY) >= 50 && Number.isInteger(e.deltaY) && e.deltaY % 4 === 0);
    if (e.ctrlKey || e.metaKey || (notched && !e.shiftKey)) {
      const f = Math.exp(-(e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY) * (e.ctrlKey || e.metaKey ? 0.0025 : 0.0012));
      this.zoomAt(px, py, this.view.scale * f);
    } else {
      const dl = panDelta(this.view, e.shiftKey ? e.deltaY : e.deltaX, e.shiftKey ? 0 : e.deltaY);
      this.view.ox -= dl.x;
      this.view.oy -= dl.y;
    }
    this.full = true;
    this.redraw();
  }

  private zoomAt(px: number, py: number, scale: number): void {
    const s = Math.max(0.02, Math.min(32, scale));
    const a = screenToCanvas(this.view, px, py);
    const o = anchorOffset(s, this.view.rot, a, { x: px, y: py });
    this.view.scale = s;
    this.view.ox = o.x;
    this.view.oy = o.y;
  }

  /** Replays the strokes that began while the frame was busy, in order; each that has to land first makes the rest wait for it. */
  private flushQueued(adding = true): void {
    if (!this.queued.length && (this.dropEmptyAuto() || this.busy || this.stroke)) return;
    // fingers that pinch now would be counted with a replayed one: the end of the pinch comes back here
    while (this.queued.length && this.doc && !this.busy && !this.stroke && !this.gesture) {
      const q = this.queued.shift() as QueuedDown;
      this.replaying = q;
      // zoomed or turned since the press: the stroke still belongs where it was drawn on the picture
      const now = { ...this.view }, turned = now.scale !== q.view.scale || now.ox !== q.view.ox || now.oy !== q.view.oy || now.rot !== q.view.rot;
      if (turned) Object.assign(this.view, q.view);
      try {
        this.down(q.e, adding);
        // it has to wait again, for the frame it adds
        if (this.queued[0] === q) return;
        for (const e of q.moves) this.move(e);
        if (q.released) this.up(q.released);
      } catch { /* the pointer already ended */ } finally {
        this.replaying = null;
        this.syncWaiting();
        if (turned) { Object.assign(this.view, now); this.full = true; this.redraw(); }
      }
      adding = true;
    }
    this.runHistory();
  }

  private syncWaiting(): void { setClass(this.root, 'is-waiting', this.queued.length > 0); }

  /** The waiting stroke whose pointer `id` is still down. */
  private waiting(id: number): QueuedDown | undefined {
    return this.replaying ? undefined : this.queued.find((q) => q.e.pointerId === id && !q.released);
  }

  private wait(e: PointerEvent): void {
    this.canvas.setPointerCapture(e.pointerId);
    // the replay counts the finger again
    if (e.pointerType === 'touch') this.touches.delete(e.pointerId);
    this.clearPickHold(e.pointerId);
    if (this.replaying) this.queued.unshift(this.replaying);
    else {
      // a press whose lift never came ends where it was last seen
      const lost = this.waiting(e.pointerId);
      if (lost) lost.released = lost.moves.at(-1) ?? lost.e;
      // a pen beside a waiting finger: the finger was a palm or a stray
      if (e.pointerType === 'pen') this.queued = this.queued.filter((q) => q.e.pointerType !== 'touch' || q.released);
      this.queued.push({ e, moves: [], released: null, view: { ...this.view } });
    }
    this.syncWaiting();
  }

  /** A finger beside one that waits or already pinches: both make a pinch now, and the waiting stroke is called off. */
  private pinchWaiting(e: PointerEvent): boolean {
    if (this.replaying || e.pointerType !== 'touch') return false;
    const first = this.queued.find((q) => q.e.pointerType === 'touch' && !q.released && q.e.pointerId !== e.pointerId);
    if (!first && !this.touches.size) return false;
    if (this.input.rejected(e)) return true;
    if (first) {
      this.queued = this.queued.filter((q) => q !== first);
      const at = first.moves.at(-1) ?? first.e;
      this.touches.set(at.pointerId, { x: at.clientX, y: at.clientY, t: performance.now(), moved: false });
      this.syncWaiting();
    }
    this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), moved: false });
    this.clearPickHold();
    this.startGesture();
    this.canvas.setPointerCapture(e.pointerId);
    return true;
  }

  private down(e: PointerEvent, adding = true): void {
    this.input.watch(e, 'down');
    if (this.doc && e.button === 0 && (this.busy || (this.queued.length && !this.replaying))) {
      if (this.pinchWaiting(e)) return;
      this.wait(e);
      if (!this.busy) this.flushQueued();
      return;
    }
    if (!this.doc || this.busy) return;
    this.closePanels();
    this.hideHud();
    const cv = this.canvas;
    // a pen arriving while a finger is painting: the finger was a palm or a stray, its mark goes
    if (e.pointerType === 'pen' && this.stroke && this.touches.has(this.strokePointer)) { this.clearPickHold(); this.cancelStroke(); }
    if (e.pointerType === 'touch') {
      if (this.input.rejected(e)) return;
      // a second finger held during a Rectangle or Ellipse selection drag snaps it to a square or a circle (not a pinch)
      if (this.touches.size === 1 && this.interaction && this.snapPointer < 0 && !this.gesture && this.tools.snapTarget()) {
        this.snapPointer = e.pointerId;
        this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), moved: false });
        this.tools.setSnap(true);
        cv.setPointerCapture(e.pointerId);
        return;
      }
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), moved: false });
      if (this.touches.size >= 2) {
        this.clearPickHold();
        if (!this.input.runtime.arbiter.penDown) this.cancelStroke();
        this.startGesture();
        cv.setPointerCapture(e.pointerId);
        return;
      }
      if (!this.interaction && this.tools.mode() === 'paint' && this.prefs.holdPick !== 'off') this.armPickHold(e);
      if (!this.input.paintable(e)) { this.pan = { x: e.clientX, y: e.clientY, ox: this.view.ox, oy: this.view.oy, id: e.pointerId }; cv.setPointerCapture(e.pointerId); return; }
    }
    if (this.space && e.button === 0 && e.shiftKey) {
      this.spin.begin(this.view, e.pointerId, e.clientX, e.clientY, cv.getBoundingClientRect());
      cv.setPointerCapture(e.pointerId);
      return;
    }
    if ((e.button === 1 && e.pointerType !== 'pen') || this.space || (e.button === 0 && e.pointerType === 'mouse' && e.buttons === 4)) {
      this.pan = { x: e.clientX, y: e.clientY, ox: this.view.ox, oy: this.view.oy, id: e.pointerId };
      cv.setPointerCapture(e.pointerId);
      return;
    }
    const role = this.interaction || this.tools.mode() !== 'paint' ? null : this.input.runtime.arbiter.classify(e);
    const rs = this.input.runtime.settings;
    if (role === 'eraser' && (rs.eraserEnd ?? (this.prefs.eraserEnd ? 'erase' : 'off')) === 'erase') {
      // the pen's eraser end erases for this stroke only
      cv.setPointerCapture(e.pointerId);
      this.penTool = this.tool;
      this.tool = 'erase';
      this.syncChrome();
      this.startStroke(e);
      return;
    }
    if (role === 'barrel1' || role === 'barrel2') {
      const old: BarrelAction = this.prefs.penButton === 'off' ? 'none' : this.prefs.penButton;
      cv.setPointerCapture(e.pointerId);
      this.barrelAction(role === 'barrel1' ? rs.barrel1 ?? old : rs.barrel2 ?? 'none', e);
      return;
    }
    if (e.button !== 0) return;
    cv.setPointerCapture(e.pointerId);
    if (this.interaction) { this.interaction.down(e); return; }
    if (this.playTimer) this.stopPlay();
    if (e.altKey || this.pickArmed) { this.showLoupe(e.clientX, e.clientY, true, e.pointerId); return; }
    // continue-fill follows the color as it changes
    const fillWith = this.dropper.continuing ? this.colour.get() : null;
    if (fillWith) {
      if (this.dropper.begin(e.clientX, e.clientY, fillWith)) this.dropPointer = e.pointerId;
      else this.dropper.cancel();
      return;
    }
    if (adding && (this.busy || this.planAuto())) {
      this.wait(e);
      if (!this.busy) void this.addAuto();
      return;
    }
    // Shift+click: a straight line from where the last stroke ended
    if (e.shiftKey && this.tool !== 'smudge' && this.qs.lastEnd && this.prefs.quickShape !== 'off') { this.qsPointer = e.pointerId; this.qs.startLine(this.toCanvas(e.clientX, e.clientY), e); return; }
    this.qs.start(e);
    this.startStroke(e);
    if (e.pointerType !== 'touch' && this.prefs.holdPick === 'all' && this.stroke && this.tools.mode() === 'paint') this.armPickHold(e);
  }

  private startStroke(e: PointerEvent | { pointerId: number }, seed?: Parameters<Stroke['add']>[0][]): void {
    const doc = this.doc as PaintDoc;
    const layer = doc.activeLayer();
    const target = doc.paintTarget();
    if (!target) { this.say(tr('Select a layer to paint on')); return; }
    if (!layer.visible && !target.mask) { this.say('This layer is hidden'); return; }
    const open = this.content()?.flip[this.row]?.frames[this.index];
    if (open && flipOps.isBlank(open) && !doc.isChanged()) this.begun = { key: open.id, frame: this.engine.frame };
    const b = this.brush();
    const st = this.state(b);
    const fo = this.feel.get(b.id);
    this.input.smoothing = Math.min(1, b.smoothing + stabilizationRope(b) + (fo.stabilization ?? this.prefs.smoothing));
    this.input.motion = fo.motion ?? (b.motionFilter ? true : this.prefs.motionFilter);
    this.input.expression = fo.expression ?? (b.expression !== undefined ? b.expression / 100 : this.prefs.expression);
    this.input.motionAmount = fo.motion === undefined && b.motionFilter ? b.motionFilter / 100 : 1;
    if (fo.gamma !== undefined) { setPressureGamma(fo.gamma); this.gammaOwn = true; }
    else if (this.gammaOwn) { setPressureCurve(this.prefs.pressure.map(([x, y]) => ({ x, y }))); this.gammaOwn = false; }
    if (this.cursorBox) this.dirtyScreen(this.cursorBox);
    const sc = brushScale(this.prefs.scaling, this.view.scale, this.doc?.width ?? 1920, this.doc?.height ?? 1080);
    // a mask takes grey: the color's brightness, and the eraser hides
    let color = this.colour.get();
    let tool = this.tool;
    if (target.mask) {
      const v = Math.round(color.r * 0.2126 + color.g * 0.7152 + color.b * 0.0722);
      color = tool === 'erase' ? { r: 0, g: 0, b: 0 } : { r: v, g: v, b: v };
      if (tool === 'erase') tool = 'paint';
    }
    this.strokeId = target.id;
    const settings = {
      tool, brush: this.tool === 'smudge' ? { ...b, pickup: Math.max(0.02, Math.min(1, 1 - (st.strength ?? 0.5))) } : b, color, size: engineSize(st.size), opacity: st.opacity,
      alphaLock: target.alphaLock, selection: this.selection, zoom: sc.zoom, dynamicScaling: sc.dynamic,
      seed: (Math.random() * 0x7fffffff) | 0, roll: this.rollOn(b), color2: this.colour.secondary(), viewRot: this.view.rot,
    };
    // the stamping runs in the paint Worker when it can; else on this thread as before
    const layerKey = target.id.startsWith('mask:') ? target.id.slice(5) : target.id;
    const doc0 = doc;
    this.aheadNow = [];
    this.remote = paintBridge()?.begin({ id: target.id, raster: target.raster, version: () => doc0.layer(layerKey)?.version ?? -1 }, settings, {
      landed: (r) => { if (r) doc0.markDirty(target.id, r); this.setTail(this.aheadNow); },
    }) ?? null;
    this.stroke = this.remote ?? new PumpedStroke(new Stroke(target.raster, target.id, settings));
    this.strokePointer = e.pointerId;
    this.strokeMoves = 0;
    this.feed(seed ?? this.input.down(e as PointerEvent));
  }

  /** QuickShape: the live stroke is thrown away and the shape's points are stamped in its place. */
  private qsRestamp(pts: Pt[], prs: number[], tpl: unknown): void {
    const doc = this.doc;
    if (!doc) return;
    const id = this.strokePointer >= 0 ? this.strokePointer : this.qsPointer;
    const s = this.stroke;
    // a late timer or frame after the stroke ended must not start a stroke nobody will lift
    if (!s && this.qsPointer < 0) return;
    if (s) {
      this.remote = null;
      this.stroke = null;
      this.clearTail();
      const r = s.cancel();
      if (r) doc.markDirty(this.strokeId || doc.active, r);
      doc.settle();
    }
    this.startStroke({ pointerId: id }, this.qsSeed(pts, prs, tpl));
  }

  private qsSeed(pts: Pt[], prs: number[], tpl: unknown): Parameters<Stroke['add']>[0][] {
    const base = (tpl ?? { tiltX: 0, tiltY: 0, twist: 0, kind: 'pen' }) as Record<string, unknown>;
    const t0 = performance.now();
    return pts.map((p, i) => ({ ...base, x: p.x, y: p.y, pressure: prs[i] ?? 0.5, time: t0 + i * 4, predicted: false }) as unknown as Parameters<Stroke['add']>[0]);
  }

  /** Edit Shape: the last snapped shape is undone and another outline is stamped as one step. */
  private qsReplace(pts: Pt[], prs: number[], tpl: unknown): void {
    const doc = this.doc;
    if (!doc || this.stroke || this.busy || !doc.canUndo()) return;
    doc.undo();
    this.qsPointer = -2;
    this.startStroke({ pointerId: -2 }, this.qsSeed(pts, prs, tpl));
    const s = this.stroke as PumpedStroke | RemoteStroke | null;
    if (!s) return;
    this.feed([], true);
    const patch = s.finish();
    if (patch instanceof Promise) this.landStroke(patch, doc, this.tool, this.colour.get());
    else if (patch) { doc.commitPatch(patch, this.tool === 'erase' ? 'Erase' : 'Paint'); this.syncUndo(); }
    this.stroke = null;
    this.strokePointer = -1;
    this.qsPointer = -1;
  }

  /** `all`: the pen came up, so every queued sample is stamped now; else stamping stops after a few milliseconds and the frame loop carries on. */
  private feed(samples: { predicted?: boolean }[], all = false): void {
    const s = this.stroke, doc = this.doc;
    if (!s || !doc) return;
    const ahead: Parameters<Stroke['add']>[0][] = [];
    this.qs.record(samples as { x: number; y: number; pressure: number; predicted?: boolean }[]);
    for (const p of samples as Parameters<Stroke['add']>[0][]) {
      if (p.predicted) { ahead.push(p); continue; }
      s.add(p);
      this.tailFrom = { x: p.x, y: p.y };
    }
    const rect = s.drain(all ? Infinity : PUMP_MS);
    if (rect) doc.markDirty(this.strokeId || doc.active, rect);
    if (s.pending && !this.pumpReq) this.pumpReq = requestAnimationFrame(() => this.pump());
    this.aheadNow = ahead;
    this.setTail(ahead);
  }

  /** One frame's share of the samples a heavy brush has not stamped yet. */
  private pump(): void {
    this.pumpReq = 0;
    const s = this.stroke, doc = this.doc;
    if (!s || !doc) return;
    const rect = s.drain(PUMP_MS);
    if (rect) doc.markDirty(this.strokeId || doc.active, rect);
    if (s.pending) this.pumpReq = requestAnimationFrame(() => this.pump());
  }

  /** The predicted points ride on screen as a thin tail until the real points replace them. */
  private setTail(ahead: Parameters<Stroke['add']>[0][]): void {
    // with the paint Worker, samples it has not stamped yet ride on screen the same way, from the last stamped point
    const rm = this.remote;
    if (rm) {
      const wait = rm.unconfirmed();
      ahead = wait.length || ahead.length ? [...(wait.length > 120 ? wait.slice(-120) : wait), ...ahead] : ahead;
      this.tailFrom = rm.confirmedPoint() ?? this.tailFrom;
    }
    const b = this.brush(), st = this.state(b);
    if (this.tool !== 'paint' || !this.tailFrom || !ahead.length || !flatStroke(b)) { this.clearTail(); return; }
    const mv = this.engine.movie;
    const base = baseDiameter(b, engineSize(st.size), mv ? Math.max(mv.width, mv.height) : 0);
    const [lo, hi] = b.pressureSize;
    const r = this.tail.set(this.tailFrom, ahead, (s) => base * (lo + (hi - lo) * s.pressure), this.colour.get(), rm ? st.opacity * Math.min(1, 0.3 + 0.7 * b.flow) * (1 - 0.5 * b.softness) : st.opacity);
    if (r) this.redraw(r);
  }

  private clearTail(): void {
    this.tailFrom = null;
    const r = this.tail.clear();
    if (r) this.redraw(r);
  }

  private lastMouse: Point | null = null;

  private move(e: PointerEvent): void {
    this.input.watch(e, 'move');
    const held = this.waiting(e.pointerId);
    if (held) {
      if (e.buttons) held.moves.push(e);
      if (e.pointerType !== 'touch') { this.cursor = this.toCanvas(e.clientX, e.clientY); this.drawCursor(); }
      return;
    }
    if (e.pointerType === 'touch' && this.input.runtime.arbiter.isDropped(e.pointerId)) return;
    if (e.pointerType === 'mouse') this.lastMouse = { x: e.clientX, y: e.clientY };
    if (e.pointerType === 'touch' && this.touches.has(e.pointerId)) {
      const t = this.touches.get(e.pointerId)!;
      if (Math.hypot(e.clientX - t.x, e.clientY - t.y) > 10) t.moved = true;
      t.x = e.clientX; t.y = e.clientY;
      if (e.pointerId === this.snapPointer) return;
      if (this.gesture) { this.updateGesture(); return; }
    }
    if (this.spin.active && this.spin.pointer === e.pointerId) {
      this.spin.move(this.view, e.clientX, e.clientY, this.canvas.getBoundingClientRect());
      this.full = true;
      this.redraw();
      return;
    }
    if (this.pan && this.pan.id === e.pointerId) {
      const dl = panDelta(this.view, e.clientX - this.pan.x, e.clientY - this.pan.y);
      this.view.ox = this.pan.ox + dl.x;
      this.view.oy = this.pan.oy + dl.y;
      this.full = true;
      this.redraw();
      return;
    }
    if (this.pickHold && this.pickHold.id === e.pointerId && Math.hypot(e.clientX - this.pickHold.x, e.clientY - this.pickHold.y) > 7) this.clearPickHold(e.pointerId);
    if (this.loupe.active) {
      // Alt held: the loupe follows the pointer (a press makes release pick)
      if (this.loupe.held && this.pickPointer !== e.pointerId) return;
      if (!this.loupe.held && !e.altKey) this.loupe.hide();
      else { this.loupe.move(e.clientX, e.clientY); return; }
    }
    if (this.dropper.active && this.dropPointer === e.pointerId) { this.dropper.drag(e.clientX, e.clientY); return; }
    if (this.interaction) { this.interaction.move(e); return; }
    if (e.altKey && e.pointerType === 'mouse' && !this.stroke && this.doc && this.tools.mode() === 'paint') {
      this.showLoupe(e.clientX, e.clientY, false);
      return;
    }
    if (this.stroke && e.pointerId === this.strokePointer) { this.lastStrokeMove = e; this.strokeMoves++; if (!this.qs.moved(e)) this.feed(this.input.move(e)); }
    else if (!this.stroke && !this.busy && this.doc && e.pointerId === this.resumePointer && e.buttons) { this.resumePointer = -1; this.startStroke(e); }
    // a replayed move is an old one: the ring stays where the pointer is now
    if (e.pointerType !== 'touch' && !this.replaying) {
      // Settings > Apple Pencil can switch the brush outline off while the Pencil only hovers (never true on the desktop)
      this.cursor = e.pointerType === 'pen' && e.buttons === 0 && hoverPreviewOff() ? null : this.toCanvas(e.clientX, e.clientY);
      const roll = e.twist || pencilRoll();
      if (e.pointerType === 'pen') this.lastTilt = this.input.runtime.settings.tiltAngle ? { x: e.tiltX || 0, y: e.tiltY || 0, roll } : { x: 0, y: 0, roll };
      this.drawCursor();
    }
  }

  private dirtyScreen(r: Rect): void {
    this.addDirty({ x: Math.floor(r.x), y: Math.floor(r.y), w: Math.ceil(r.w) + 1, h: Math.ceil(r.h) + 1 });
    if (!this.frameReq) this.frameReq = requestAnimationFrame(() => { this.frameReq = 0; this.paint(); });
  }

  // ---------------------------------------------------------------- eyedropper loupe

  private pickPointer = -1;
  private dropPointer = -1;

  /** Show the loupe; the brush outline is painted away first so the lens never magnifies it. */
  private showLoupe(clientX: number, clientY: number, pressing: boolean, id = -1): void {
    if (!this.loupe.active) {
      this.cursor = null;
      this.full = true;
      if (this.frameReq) { cancelAnimationFrame(this.frameReq); this.frameReq = 0; }
      this.paint();
    }
    this.pickPointer = id;
    this.loupe.show(clientX, clientY, this.colour.get(), pressing);
  }

  private endLoupe(e: PointerEvent, cancelled: boolean): void {
    const c = this.loupe.colour;
    this.loupe.hide();
    this.pickPointer = -1;
    this.cursor = this.toCanvas(e.clientX, e.clientY);
    this.full = true;
    this.redraw();
    if (this.pickArmed) { this.pickArmed = false; this.syncChrome(); }
    if (cancelled || !c) return;
    this.colour.set(c);
    this.setColourChip(c);
    this.say('Color picked');
  }

  /** A finger held still on the picture opens the loupe; the stroke it started is thrown away. */
  private armPickHold(e: PointerEvent): void {
    this.clearPickHold();
    const x = e.clientX, y = e.clientY, id = e.pointerId;
    const touch = e.pointerType === 'touch';
    const timer = window.setTimeout(() => {
      this.pickHold = null;
      if (this.interaction || this.gesture || this.loupe.active) return;
      if (touch ? !this.touches.has(id) || this.touches.size !== 1 : this.strokePointer !== id) return;
      // only a hold before drawing starts: a pen that has moved, then rests, keeps its stroke
      if (touch ? this.touches.get(id)?.moved : this.strokeMoves > 0 && this.lastStrokeMove && Math.hypot(this.lastStrokeMove.clientX - x, this.lastStrokeMove.clientY - y) > 7) return;
      this.cancelStroke();
      this.pan = null;
      this.showLoupe(x, y, true, id);
    }, touch ? 500 : 600);
    this.pickHold = { id, x, y, timer };
  }

  private clearPickHold(id?: number): void {
    const h = this.pickHold;
    if (!h || (id !== undefined && h.id !== id)) return;
    clearTimeout(h.timer);
    this.pickHold = null;
  }

  private up(e: PointerEvent, cancelled = false): void {
    this.input.watch(e, 'up');
    const held = this.waiting(e.pointerId);
    if (held) {
      // as for a live stroke: a cancelled pen keeps what it drew, any other pointer loses it
      if (!cancelled) held.released = e;
      else if (e.pointerType === 'pen' && held.moves.length) held.released = held.moves.at(-1) ?? e;
      else { this.queued = this.queued.filter((q) => q !== held); this.syncWaiting(); }
      this.touches.delete(e.pointerId);
      this.clearPickHold(e.pointerId);
      return;
    }
    if (e.pointerType === 'touch' && this.input.runtime.arbiter.isDropped(e.pointerId)) { this.input.runtime.arbiter.release(e.pointerId); return; }
    if (e.pointerType === 'touch') {
      if (e.pointerId === this.snapPointer) { this.snapPointer = -1; this.touches.delete(e.pointerId); this.tools.setSnap(false); return; }
      const info = this.touches.get(e.pointerId);
      this.touches.delete(e.pointerId);
      this.clearPickHold(e.pointerId);
      if (this.gesture) {
        const g = this.gesture;
        this.holdTouch.stop();
        if (!this.touches.size) {
          const ms = performance.now() - g.t;
          const quick = ms < 300 && !g.moved && !(info?.moved);
          this.gesture = null;
          if (quick && g.count === 2 && gesturePrefsNow().undoGestures) this.undo();
          if (quick && g.count === 3 && gesturePrefsNow().undoGestures) this.redo();
          if (quick && g.count === 4 && gesturePrefsNow().undoGestures) this.togglePreview();
          if (g.moved && g.count === 2 && this.dLast && isQuickPinchIn(g.d0, this.dLast, ms)) { this.fit(); this.say('Fit'); }
          this.dLast = 0;
          if (this.queued.length) this.flushQueued();
        }
        return;
      }
    }
    this.clearPickHold(e.pointerId);
    if (this.spin.active && this.spin.pointer === e.pointerId) { this.spin.end(); return; }
    if (this.loupe.held && this.pickPointer === e.pointerId) { this.endLoupe(e, cancelled); return; }
    if (this.dropper.active && this.dropPointer === e.pointerId) { this.dropPointer = -1; this.finishDrop(); return; }
    if (this.pan && this.pan.id === e.pointerId) { this.pan = null; return; }
    if (this.interaction) { this.interaction.up(e); return; }
    if (e.pointerId === this.resumePointer && !this.stroke) this.resumePointer = -1;
    if (!this.stroke || e.pointerId !== this.strokePointer) return;
    // a system gesture or palm check cancels a pen mid-stroke: what was drawn stays, as a normal lift (touch still discards)
    // (a cancel may carry no position, so the lift is read at the last place the pen was)
    if (cancelled && e.pointerType === 'pen' && this.strokeMoves > 0) { cancelled = false; if (this.lastStrokeMove && this.lastStrokeMove.pointerId === e.pointerId) e = this.lastStrokeMove; }
    const s = this.stroke;
    const doc = this.doc as PaintDoc;
    if (cancelled || !this.remote) this.clearTail();
    if (cancelled) {
      this.qs.finish(true);
      this.remote = null;
      const r = s.cancel();
      if (r) doc.markDirty(this.strokeId || doc.active, r);
      doc.settle();
    } else {
      const tail = this.input.up(e);
      // a snapped shape ends where it is: the raw lift samples are not part of it
      this.feed(this.qs.shape ? [] : tail, true);
      const patch = s.finish();
      this.qs.finish(false);
      if (patch instanceof Promise) this.landStroke(patch, doc, this.tool, this.colour.get());
      else if (patch) {
        // a wash dries when the pen lifts (rim, settling, bleed): that rework reaches beyond what the last drain marked
        doc.markDirty(this.strokeId || doc.active, patch.rect);
        doc.commitPatch(patch, this.tool === 'erase' ? 'Erase' : this.tool === 'smudge' ? 'Smudge' : 'Paint');
        if (this.tool === 'paint') this.colour.commit(this.colour.get());
        this.syncUndo();
      }
    }
    this.stroke = null;
    this.strokePointer = -1;
    this.qsPointer = -1;
    this.endPenTool();
    if (this.cursorBox) this.dirtyScreen(this.cursorBox);
    this.dropEmptyAuto();
  }

  /** The pen's eraser end lifted: back to the tool that was active. */
  private endPenTool(): void {
    if (!this.penTool) return;
    this.tool = this.penTool;
    this.penTool = null;
    this.syncChrome();
  }

  /** A pen barrel button pressed on the picture: the job the person gave it in Preferences > Pen and Tablet. */
  private barrelAction(act: BarrelAction, e: PointerEvent): void {
    if (act === 'eyedropper') this.showLoupe(e.clientX, e.clientY, true, e.pointerId);
    else if (act === 'cycle') this.cycleTool();
    else if (act === 'undo') this.undo();
    else if (act === 'pan') this.pan = { x: e.clientX, y: e.clientY, ox: this.view.ox, oy: this.view.oy, id: e.pointerId };
    else if (act === 'menu') { if (!this.stroke) this.clip.openMenu(e.clientX, e.clientY); }
  }

  /** Pen barrel button: Paint, Smudge, Erase in turn. */
  private cycleTool(): void {
    const order: PaintTool[] = ['paint', 'smudge', 'erase'];
    this.setTool(order[(order.indexOf(this.tool) + 1) % order.length]);
    this.say(tr(this.tool === 'paint' ? 'Paint' : this.tool === 'smudge' ? 'Smudge' : 'Erase'));
  }

  private startGesture(): void {
    const pts = [...this.touches.values()];
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length, cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
    const d = pts.length >= 2 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 1;
    const ang = pts.length >= 2 ? Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) : 0;
    const prev = this.gesture;
    const r = this.canvas.getBoundingClientRect();
    if (!prev) this.view0 = { ...this.view };
    // a third finger landing: the two-finger pinch so far is undone, three fingers never move the canvas
    if (pts.length >= 3) { if (this.view0) Object.assign(this.view, this.view0); this.tri.begin(cx, cy); this.full = true; this.redraw(); }
    const anchor = screenToCanvas(this.view, cx - r.left, cy - r.top);
    this.gesture = { d, ang, cx, cy, scale: this.view.scale, rot: this.view.rot, anchor, d0: prev?.d0 ?? d, count: Math.max(prev?.count ?? 0, pts.length), t: prev?.t ?? performance.now(), moved: prev?.moved ?? false };
    // holding still keeps undoing (two fingers) or redoing (three)
    this.holdTouch.stop();
    if (!gesturePrefsNow().undoGestures) return;
    if (pts.length === 2) this.holdTouch.start(() => this.undo(), false);
    else if (pts.length === 3) this.holdTouch.start(() => this.redo(), false);
  }

  private updateGesture(): void {
    const g = this.gesture;
    if (!g) return;
    const pts = [...this.touches.values()];
    if (pts.length < 2) return;
    if (pts.length >= 3 || g.count >= 3) {
      // three fingers: swipe down for the Copy & Paste menu, scrub to clear; they never pan or zoom
      const mx = pts.reduce((s, p) => s + p.x, 0) / pts.length, my = pts.reduce((s, p) => s + p.y, 0) / pts.length;
      if (Math.hypot(mx - g.cx, my - g.cy) > 12) { g.moved = true; this.holdTouch.stop(); }
      if (pts.length < 3 || !gesturePrefsNow().undoGestures) return;
      const hit = this.tri.update(mx, my);
      if (hit === 'swipe-down') this.clip.openMenu(mx, g.cy + 24);
      else if (hit === 'scrub') this.clip.clear();
      return;
    }
    const cx = (pts[0].x + pts[1].x) / 2, cy = (pts[0].y + pts[1].y) / 2;
    const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    const ang = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
    if (Math.abs(d - g.d) > 12 || Math.hypot(cx - g.cx, cy - g.cy) > 12 || (pts.length === 2 && Math.abs(wrapAngle(ang - g.ang)) > 0.14)) { g.moved = true; this.holdTouch.stop(); }
    if (!g.moved) return;
    const r = this.canvas.getBoundingClientRect();
    const next = pinchView({ d: g.d, ang: g.ang, scale: g.scale, rot: g.rot, anchor: g.anchor }, { d, ang, cx: cx - r.left, cy: cy - r.top }, pts.length === 2 && gesturePrefsNow().rotatePinch);
    this.view.scale = next.scale;
    this.view.rot = next.rot;
    this.view.ox = next.ox;
    this.view.oy = next.oy;
    this.dLast = d;
    this.full = true;
    this.redraw();
  }

  private dLast = 0;
  private readonly tri = new TriSwipe();
  private view0: { scale: number; ox: number; oy: number; rot: number } | null = null;
  private previewSaved: { scale: number; ox: number; oy: number; rot: number } | null = null;

  /** Four-finger tap: the picture alone, full screen; tap again (or Escape) to bring the tools back. */
  private togglePreview(): void {
    const on = !this.previewSaved;
    if (on) {
      this.closePanels();
      this.clip.hide();
      this.previewSaved = { ...this.view };
      setClass(this.root, 'is-preview', true);
      this.fit(true);
    } else {
      setClass(this.root, 'is-preview', false);
      Object.assign(this.view, this.previewSaved);
      this.previewSaved = null;
      this.full = true;
      this.redraw();
    }
  }
}

function unite(a: Rect, b: Rect): Rect {
  const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y);
  return { x: x0, y: y0, w: Math.max(a.x + a.w, b.x + b.w) - x0, h: Math.max(a.y + a.h, b.y + b.h) - y0 };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
