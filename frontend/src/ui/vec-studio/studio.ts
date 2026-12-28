import { actsOf, Engine as VEngine, extras, getTool, kindsOf, panelList, type Doc, type Mat, type ToolId, type VNode } from '@formai/vector';
import { defaultGradient, solid, NONE } from '@formai/vector/engine/paint';
import { renderDocument } from '@formai/vector/engine/render';
import { anchorUi } from '@formai/vector/tools/util';
import { AUTO_DRAWINGS, autoDrawingMode, onAutoDrawing, setAutoDrawingMode } from '../../engine/auto-drawing';
import type { Engine } from '../../engine/engine';
import { findContent } from '../../engine/transform';
import { heldBack, pathTo } from '../../engine/split-around';
import { groupCtx } from '../../engine/group-ctx';
import { updateAny } from '../../engine/group-inner-ops';
import { setLayerHidden, setLayerLocked } from '../../engine/layer-ops';
import { isBoilLane } from '../../engine/keys';
import type { Content, Movie } from '../../engine/types';
import { blockLocal, nearestShown } from '../../engine/formvector-adapter';
import { holdBoil } from '../../engine/vector-render';
import { usesOf } from '../../engine/vector-boil';
import type { View } from '../../engine/render';
import { vecBrushFiles } from '../../io/vec-brush-file';
import { formatKeys } from '../commands';
import { anyDialogOpen } from '../dialogs';
import { menuTakes } from '../menu';
import { el, q, setClass, setDisabled, setHidden, setText, setValue } from '../dom';
import { onLanguage, t } from '../i18n';
import { tf } from '../i18n-fill';
import { isReloadOrBack } from '../reload-guard';
import { toast } from '../toast';
import { VecDock } from '../vector-dock';
import {
  BrushesPanel, BrushLibraryMenu, BrushLibraryPanel, ColorPanel, ColorPicker, comboOfTool, fitOf, GradientPanel, hostToolCommands, LayerMenu, layerMenuItems, LayersPanel, OptionsBar, PatternOptionsPanel, PropertiesPanel, Rail, RailDock, registeredPanel,
  Stage, StrokePanel, SwatchesPanel, swatchInfo, SwatchLibraryMenu, SwatchLibraryPanel, TextEditor, toolForCombo, typing, type KitStageHost,
} from '@formai/vector/ui/kit';
import { followLanguage, movieHistory } from './kit-host';
import { loadFaces, vicon as icon } from './lib';
import { PaintPops } from './paint-pop';
import { studioStylePanel, type BoilKeys } from './style-panel';
import '../../styles/vec-studio-layout.css';

export type ShapeOp = 'union' | 'subtract' | 'intersect' | 'exclude' | 'clip' | 'merge' | 'blend' | 'weld' | 'split' | 'raise' | 'lower';
export type VecTool = string;
export interface ShapeRef { kind: 'stroke' | 'path' | 'fill'; id: string }

export interface VectorEditorHooks {
  view(): View | null;
  point(e: { clientX: number; clientY: number }): [number, number];
}

/** Everything the Studio needs from the FormMorpheus movie model; `app/features/vector.ts` fills it from the adapter. */
export interface StudioHost {
  matrix(id: string): Mat | null;
  bind(lib: VEngine, id: string): () => void;
  /** Leaves the block out of the Stage's picture (null: none); what stacks over it is drawn on `over`. */
  skip(id: string | null, over?: HTMLCanvasElement | null): void;
  /** The block drawn under a pointer event, inside a group when it is in one. */
  blockAt(e: { clientX: number; clientY: number }): string | null;
  drawings(id: string): { index: number; count: number; hold: number } | null;
  docAt(id: string, offset: number): Doc | null;
  step(id: string, dir: -1 | 1): void;
  hold(id: string, delta: number): void;
  reverse(id: string): void;
  inbetween(id: string, count: number, ease: string): void;
  newDrawing(copy: boolean): void;
  /** Adds the empty drawing the Auto Drawing mode asks for at the Playhead; 'none' where the frame's own drawing takes the mark. */
  autoDraw(id: string): 'none' | 'added' | 'blocked';
  /** Whether `autoDraw` would add one now, with nothing changed. */
  autoRoom(id: string): boolean;
  animPoints: boolean;
  unkey(id: string, nodeIds: string[]): void;
  /** A Line boil Start key (with the Style Palette now) or Stop key at the Playhead for these objects, or for the whole drawing with none. */
  boilKey(id: string, start: boolean, nodeIds: readonly string[]): void;
  boilAt(id: string, nodeIds: readonly string[]): 'start' | 'stop' | null;
  zoomAt(factor: number, sx: number, sy: number): void;
  panBy(dx: number, dy: number): void;
  rotateBy(rad: number): void;
}

const IDLE: StudioHost = {
  matrix: () => null, bind: () => () => undefined, skip: () => undefined, blockAt: () => null, drawings: () => null, docAt: () => null,
  step: () => undefined, hold: () => undefined, reverse: () => undefined, inbetween: () => undefined, newDrawing: () => undefined,
  autoDraw: () => 'none', autoRoom: () => false, animPoints: false, unkey: () => undefined, boilKey: () => undefined, boilAt: () => null, zoomAt: () => undefined, panBy: () => undefined, rotateBy: () => undefined,
};

/** FormMorpheus's own tool names (menus, the Frames bar, older calls) to the library's. */
const TOOL_OF: Record<string, ToolId> = {
  brush: 'vectorBrush', select: 'selection', points: 'direct', direct: 'direct', pen: 'pen', curve: 'curvature', eraser: 'eraser',
  magnet: 'magnet', width: 'width', fill: 'livePaint', eyedropper: 'eyedropper', addpt: 'penAdd', delpt: 'penDelete',
  convert: 'anchorPoint', pencil: 'pencil', smooth: 'smooth', join: 'join', scissors: 'scissors', knife: 'knife',
  patherase: 'pathEraser', rect: 'rectangle', ellipse: 'ellipse', polygon: 'polygon', star: 'star', line: 'line', lasso: 'lasso',
};

/** Whether the block has a look the Studio's own picture leaves out: effects, opacity, a blend mode or a mask. */
const hasLook = (c: Content): boolean => c.opacity < 1 || c.blend !== 'normal' || c.mask !== 'none' || c.keys.some((l) => l.kind !== 'move' && l.kind !== 'time' && !isBoilLane(l.kind));
/** Lanes that bend the picture: with these on show, the points would not lie on it, so the look starts off. */
const BENDS = new Set<string>(['warp', 'distort', 'mesh', 'bones']);
// points and handles a third larger where fingers do the work
if (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) anchorUi.scale = 1.35;

const TIMELINE = '.cv-timeline, .fm-timeline, .fm-tl, [data-scope="timeline"]';
/** Inputs that take no typing. */
const NO_TYPING = 'input:is([type="checkbox"], [type="radio"], [type="range"], [type="color"], [type="button"])';
/** The keys that work a control or an open list. */
const CONTROL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown']);

/** The tools whose press can start a new mark. The library gives the fills and the Artboard Tool 'canvas' too, but they draw nothing. */
const NO_MARK = new Set<string>(['artboard', 'areaFill', 'closeGap']);
const makesMarks = (tool: ToolId): boolean => !NO_MARK.has(tool) && actsOf(tool).includes('canvas');

const strokeLike = (n: VNode): boolean => extras.isVStroke(n) || (kindsOf(n) as string[]).includes('stroke');

/**
 * The Vector Studio: FormPath's toolbar, option bar, panels and Stage tools from the shared formvector library, over the
 * FormMorpheus Stage, with the animation controls (drawings, onion skin, in-betweens, Light Table, point keys) beside them.
 * Built once; opening a drawing binds the library's document to it and patches the bars in place.
 */
export class VecStudio {
  host: StudioHost = IDLE;
  readonly lib = new VEngine();
  private readonly wrap: HTMLElement;
  private readonly root: HTMLElement;
  /** The rail's docked spot: the main area's tools column, where Frames and Dream keep their own tools. */
  private readonly side = el('<div class="fm-vs fm-vs-side cv-kit" hidden></div>');
  private readonly stageEl: HTMLElement;
  private readonly stage: Stage;
  private readonly railDock: RailDock;
  private readonly options: OptionsBar;
  private readonly dock: VecDock;
  private pops: PaintPops | null = null;
  /** Whether the Playhead was outside the open block at the last look. */
  private gone = false;
  /** With the Playhead outside the block: whether a mark made now adds a drawing there. */
  private room = false;
  /** Space is down: a press pans. */
  private space = false;
  /** The focus was moved with Tab since the last press of the pointer: Enter and Space work the button that has it. */
  private tabbed = false;
  /** What the field with the focus held when it got it. */
  private fieldWas: { field: HTMLInputElement; value: string } | null = null;
  /** The press under way added a drawing: the movie with it, and the pointer. */
  private made: { movie: Movie; pointer: number } | null = null;
  private readonly anim: HTMLElement;
  private readonly picker = new ColorPicker();
  private readonly watchers: Array<() => void> = [];
  private id: string | null = null;
  private movieId: string | null = null;
  private draft = false;
  private boilWas: 'start' | 'stop' | null = null;
  private seen: { id: string; styles: unknown; keys: unknown; frame: number; playing: boolean; picked: string; uses: string } | null = null;
  private unbind: (() => void) | null = null;
  private loop = 0;
  private onion = true;
  private light = false;
  /** What stacks over the open drawing, laid between its picture and its handles. */
  private readonly over = el<HTMLCanvasElement>('<canvas class="fm-vs-over" aria-hidden="true"></canvas>');
  private readonly held = el<HTMLElement>('<div class="fm-vs-held" role="status" hidden><span></span><button class="fm-vs-txt" type="button" data-act="unhold"></button></div>');
  /** The drawing shown with its effects, as the movie draws it; while the pointer works, its plain picture shows. */
  private look = false;
  private lookLanes = 0;
  private working = false;
  private flip: { timer: number; home: number } | null = null;
  private skins = new Map<Doc, { key: string; bmp: HTMLCanvasElement }>();

  constructor(stageRoot: HTMLElement, private readonly fm: Engine, private readonly hooks: VectorEditorHooks) {
    this.wrap = stageRoot.parentElement ?? stageRoot;
    const space = stageRoot.querySelector<HTMLElement>('.fm-stage-space') ?? stageRoot;
    movieHistory.undo = () => fm.undo();
    movieHistory.redo = () => fm.redo();
    this.lib.clipStyle = 'under';
    this.stageEl = el('<div class="fm-vs-stage cv-kit cv-kit-stage" hidden></div>');
    space.appendChild(this.stageEl);
    this.root = el(`<div class="fm-vs cv-kit" hidden>
<div class="fm-vs-top"><div class="fm-vs-opts"><div class="cv-options"></div></div>
<div class="fm-vs-anim" role="toolbar" aria-label="${t('Drawings')}">
<div class="fm-vs-strip"><button class="fm-vs-edge is-start" type="button" tabindex="-1" aria-label="${t('Earlier settings')}" hidden>${icon('chevronLeft', 14)}</button><div class="fm-vs-scroll">
<button class="fm-vs-btn" type="button" data-act="prev" title="${t('Previous drawing')} (${formatKeys('Alt+,')})" aria-label="${t('Previous drawing')}">${icon('chevronLeft', 16)}</button>
<span class="fm-vs-readout"></span>
<button class="fm-vs-btn" type="button" data-act="next" title="${t('Next drawing')} (${formatKeys('Alt+.')})" aria-label="${t('Next drawing')}">${icon('chevronRight', 16)}</button>
<button class="fm-vs-txt" type="button" data-act="blank" title="F7">${t('New Drawing')}</button>
<span class="fm-vs-btn fm-vs-auto" title="${t('Auto Drawing: drawing on a frame that has no drawing of its own adds a new one there')}">${icon('autoDrawing', 16)}<select data-v="auto" aria-label="${t('Auto Drawing')}"><option value="off">${t('Off')}</option><option value="empty">${t('Empty Frames')}</option><option value="held">${t('Empty and Held Frames')}</option></select></span>
<button class="fm-vs-txt" type="button" data-act="copy" title="F6">${t('Copy Drawing')}</button>
<span class="fm-vs-hold" title="${t('How many frames this drawing holds')}"><button class="fm-vs-btn" type="button" data-act="holdless" aria-label="${t('Hold one frame less')}">${icon('minus', 14)}</button><span class="fm-vs-holdn"></span><button class="fm-vs-btn" type="button" data-act="holdmore" aria-label="${t('Hold one frame more')}">${icon('plus', 14)}</button></span>
<button class="fm-vs-txt" type="button" data-act="reverse" title="${t('Reverse Drawings: the drawings in the opposite order, so the action plays backward')}">${t('Reverse')}</button>
<span class="fm-vs-sep" aria-hidden="true"></span>
<button class="fm-vs-txt" type="button" data-act="tween" title="${t('In-between: drawings worked out between this drawing and the next one, put after this one')}">${t('In-between')}</button>
<select class="cv-opt-select" data-v="tweens" title="${t('How many in-betweens')}"><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select>
<select class="cv-opt-select" data-v="tease" title="${t('Spacing of the in-betweens: even, closer to this drawing, closer to the next one, or closer to both')}"><option value="linear">${t('Even')}</option><option value="in">${t('Ease Out of This')}</option><option value="out">${t('Ease Into Next')}</option><option value="inout">${t('Ease Both')}</option></select>
<button class="fm-vs-btn" type="button" data-act="onion" aria-pressed="true" title="${t('Onion skin')}" aria-label="${t('Onion skin')}">${icon('layers', 16)}</button>
<label class="fm-vs-num" data-g="onion" title="${t('Drawings shown before this one')}"><span>${t('Before')}</span><select class="cv-opt-select" data-v="oback"><option>0</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></label>
<label class="fm-vs-num" data-g="onion" title="${t('Drawings shown after this one')}"><span>${t('After')}</span><select class="cv-opt-select" data-v="ofore"><option>0</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></label>
<button class="fm-vs-txt" type="button" data-act="light" aria-pressed="false" title="${tf('Light Table: everything else on the Stage washed out while you draw. Hold {key} to flip through the drawings before this one.', { key: formatKeys('Shift+Q') })}">${t('Light Table')}</button>
<span class="fm-vs-sep" aria-hidden="true"></span>
<button class="fm-vs-txt" type="button" data-act="animpts" aria-pressed="false" title="${t('Edits of paths make point keys at the Playhead')}">${t('Animate Points')}</button>
<button class="fm-vs-btn" type="button" data-act="unkey" title="${t('Removes the point keys of the picked paths at the Playhead')}" aria-label="${t('Remove Point Key')}">${icon('remove', 16)}</button>
</div><button class="fm-vs-edge is-end" type="button" tabindex="-1" aria-label="${t('More settings')}" hidden>${icon('chevronRight', 14)}</button></div>
<span class="fm-vs-boil"><button class="fm-vs-txt" type="button" data-act="boilstart" aria-pressed="false" title="${t('Line boil Start key at the Playhead for the selected objects, or for the whole drawing when none is selected: they boil from here with their styles as they are now')}">${t('Boil Start')}</button><button class="fm-vs-txt" type="button" data-act="boilstop" aria-pressed="false" title="${t('Line boil Stop key at the Playhead for the selected objects, or for the whole drawing when none is selected: they stop boiling here')}">${t('Boil Stop')}</button></span>
<button class="fm-vs-txt" type="button" data-act="look" aria-pressed="false" hidden title="${t('Show the drawing with its effects, opacity, blend mode and mask. The plain picture shows while you draw.')}">${t('Effects')}</button>
<button class="fm-vs-btn fm-vs-docktg" type="button" data-act="dock" aria-pressed="true" title="${t('Show or hide the drawing panels')}" aria-label="${t('Drawing panels')}">${icon('panelProps', 16)}</button>
<button class="fm-vs-done" type="button" data-act="done">${t('Done')}</button>
</div></div>
<aside class="fm-vs-rail" aria-label="${t('Vector tools')}"></aside>
</div>`);
    this.wrap.appendChild(this.root);
    (this.wrap.parentElement ?? this.wrap).appendChild(this.side);
    this.side.appendChild(q(this.root, '.fm-vs-rail'));
    this.anim = q(this.root, '.fm-vs-anim');
    this.scrollEdges(q(this.anim, '.fm-vs-scroll'));
    this.lib.setView({ rulers: false, guides: false, artboards: false, grid: false });
    this.stage = new Stage(this.stageEl, this.lib, this.stageHost());
    q(this.stageEl, '.cv-scene').after(this.over);
    q(this.root, '.fm-vs-top').appendChild(this.held);
    this.held.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('[data-act="unhold"]')) this.unhold(); });
    // while the pointer works on the drawing its plain picture follows it; the look comes back on release
    this.stageEl.addEventListener('pointerdown', (e) => { this.press(e); this.working = true; this.layer(); }, true);
    window.addEventListener('pointerup', (e) => { if (this.made?.pointer === e.pointerId) this.made = null; });
    window.addEventListener('pointercancel', (e) => { if (this.made?.pointer === e.pointerId) this.unmake(); });
    for (const ev of ['pointerup', 'pointercancel'] as const) window.addEventListener(ev, () => { if (this.working) { this.working = false; requestAnimationFrame(() => this.layer()); } });
    // a double-click on another drawing goes on to that one, where nothing of the open one is under the pointer
    this.stageEl.addEventListener('dblclick', (e) => {
      if (this.lib.hasSelection || (this.lib.tool !== 'selection' && this.lib.tool !== 'direct')) return;
      const id = this.host.blockAt(e), m = this.fm.movie;
      const to = id && id !== this.id && m ? findContent(m, id) : null;
      if (!id || !to) return;
      this.fm.select([id]);
      if (to.kind === 'drawing' || to.kind === 'flipbook') document.dispatchEvent(new CustomEvent('fm:command', { detail: 'studio-raster' }));
    });
    this.stageEl.addEventListener('contextmenu', (ev) => {
      if (this.stage.busy) return;
      ev.preventDefault();
      // else the Stage under the Studio opens its own menu behind this one
      ev.stopPropagation();
      // hidden, locked or not at the Playhead: nothing of the drawing is to be seen, so nothing of it is cut or deleted
      if (this.heldBy() || this.gone) return;
      new LayerMenu(this.lib).openAt(ev.clientX, ev.clientY);
    });
    new Rail(q(this.side, '.fm-vs-rail'), this.lib);
    this.railDock = new RailDock(q(this.side, '.fm-vs-rail'), this.wrap, { shown: false });
    this.options = new OptionsBar(q(this.root, '.cv-options'), this.lib);
    const editor = new TextEditor(this.stageEl, this.lib);
    typing.editor = editor;
    editor.redraw = () => this.stage.ctx.redraw();
    editor.view = () => this.stage.sv;
    this.stage.onType((r) => { if (!/^(type|areaType|typePath|typeVertical|areaTypeVertical|typePathVertical)$/.test(this.lib.tool)) this.lib.setTool('type'); editor.begin(r); });
    this.dock = new VecDock(this.wrap, (name, size) => icon(name, size));
    this.root.appendChild(this.dock.root);
    this.dock.mount();
    this.panels();
    for (const at of [this.root, this.side]) {
      at.addEventListener('cv-pick-color', (ev) => {
        const slot = (ev as CustomEvent<'fill' | 'stroke'>).detail, e = this.lib;
        e.setActiveSlot(slot);
        const cur = slot === 'fill' ? e.fillPaint : e.strokePaint, start = cur.type === 'color' ? cur.color : cur.type === 'gradient' ? cur.gradient.stops[0].color : { kind: 'rgb' as const, r: 0, g: 0, b: 0 };
        void this.picker.pick(start).then((c) => { if (c) e.setActivePaint(solid(c)); });
      });
      at.addEventListener('cv-paint-kind', (ev) => this.paintKind((ev as CustomEvent<string>).detail));
    }
    this.anim.addEventListener('click', (e) => this.animClick(e));
    for (const [v, field] of [['oback', 'backFrames'], ['ofore', 'foreFrames']] as const) {
      q<HTMLSelectElement>(this.anim, `[data-v="${v}"]`).addEventListener('change', (e) => {
        const n = Number((e.target as HTMLSelectElement).value);
        this.fm.view((mv) => (mv.onion[field] === n ? mv : { ...mv, onion: { ...mv.onion, [field]: n } }));
        this.skins.clear();
        this.stage.ctx.redraw();
        this.queueScene();
      });
    }
    window.addEventListener('keydown', (e) => this.key(e), true);
    window.addEventListener('pointerdown', () => { this.tabbed = false; }, true);
    document.addEventListener('focusin', (e) => { this.fieldWas = this.id && e.target instanceof HTMLInputElement ? { field: e.target, value: e.target.value } : null; });
    q<HTMLSelectElement>(this.anim, '[data-v="auto"]').addEventListener('change', (e) => {
      const to = AUTO_DRAWINGS.find((x) => x === (e.target as HTMLSelectElement).value);
      if (to) setAutoDrawingMode(to);
    });
    onAutoDrawing(() => { this.hold(); this.sync(); });
    this.lib.on('tool', () => this.idle());
    window.addEventListener('keyup', (e) => { if (e.code === 'Space') this.setSpace(false); if (e.key.toLowerCase() === 'q') this.stopFlip(); });
    window.addEventListener('blur', () => { this.setSpace(false); this.stopFlip(); });
    for (const ev of ['movie', 'projects'] as const) fm.on(ev, () => this.follow());
    for (const ev of ['time', 'playing'] as const) fm.on(ev, () => this.hold());
    fm.on('selection', () => this.goTo());
    for (const ev of ['movie', 'time', 'selection', 'projects', 'playing'] as const) fm.on(ev, () => this.sync());
    for (const k of ['tool', 'selection', 'doc'] as const) this.lib.on(k, () => this.changed());
    this.lib.on('selection', () => this.sync());
    this.lib.on('doc', () => loadFaces(this.lib.doc));
    window.addEventListener('fm:fonts', () => { if (this.isOpen) this.lib.reflowAll(); });
    this.lib.on('notice', (n) => toast(t(n.text), n.kind === 'error' ? 'error' : 'info', { ms: 2400 }));
    onLanguage(() => { this.sync(); this.lib.emit('options', null); });
  }

  private stageHost(): KitStageHost {
    return {
      local: (e) => this.hooks.point(e),
      matrix: () => (this.id ? this.host.matrix(this.id) : null),
      zoomAt: (k, sx, sy) => this.host.zoomAt(k, sx, sy),
      panBy: (dx, dy) => this.host.panBy(dx, dy),
      rotateBy: (rad) => this.host.rotateBy(rad),
      undo: () => this.fm.undo(),
      redo: () => this.fm.redo(),
      underlay: (g) => this.underlay(g),
      blocked: (tool) => {
        const fit = fitOf(this.lib, tool);
        if (fit.ok) return false;
        this.options.flashHint();
        toast(fit.hint, 'info', { ms: 2600 });
        return true;
      },
    };
  }

  /** The drawings bar's controls scroll when the bar is too narrow for them (a long language, a small window); an edge
   *  shows on each side there is more, in the reading direction, and the wheel scrolls across. */
  private scrollEdges(strip: HTMLElement): void {
    const [start, end] = [q<HTMLButtonElement>(this.anim, '.fm-vs-edge.is-start'), q<HTMLButtonElement>(this.anim, '.fm-vs-edge.is-end')];
    const rtl = (): boolean => getComputedStyle(strip).direction === 'rtl';
    const sync = (): void => {
      const max = strip.scrollWidth - strip.clientWidth, at = Math.abs(strip.scrollLeft);
      setHidden(start, !(max > 1 && at > 1));
      setHidden(end, !(max > 1 && at < max - 1));
    };
    const step = (dir: 1 | -1): void => strip.scrollBy({ left: dir * (rtl() ? -1 : 1) * strip.clientWidth * 0.7, behavior: 'smooth' });
    start.addEventListener('click', () => step(-1));
    end.addEventListener('click', () => step(1));
    strip.addEventListener('wheel', (e) => {
      if (strip.scrollWidth <= strip.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      strip.scrollLeft += rtl() ? -e.deltaY : e.deltaY;
    }, { passive: false });
    strip.addEventListener('scroll', sync, { passive: true });
    new ResizeObserver(sync).observe(strip);
  }

  /** Properties, Color, Swatches, Stroke and Gradient as FormPath has them (the same panels, from the library's kit),
   *  the library's registered panels (Linked Palette), and Objects. */
  private panels(): void {
    const pick = (c: Parameters<ColorPicker['pick']>[0]): ReturnType<ColorPicker['pick']> => this.picker.pick(c);
    const panel = (id: string, title: string, name: string): HTMLElement => {
      return this.dock.panel(id, title, name);
    };
    const quick = this.quickActions();
    panel('vs-props', 'Properties', 'panelProps').appendChild(new PropertiesPanel(this.lib, { run: (cmd) => quick[cmd]?.(), has: (cmd) => cmd in quick, document: false }).body);
    panel('vs-color', 'Color', 'paintColor').appendChild(new ColorPanel(this.lib).body);
    let libP: SwatchLibraryPanel | null = null;
    const libMenu = new SwatchLibraryMenu(this.lib, (l) => { this.pops?.close(); libP?.show(l); this.dock.reveal('vs-swatch-lib'); });
    const pops = this.pops = new PaintPops(this.lib, { pick, libraries: (a) => libMenu.openAt(a), info: (ids) => swatchInfo(this.lib, ids) });
    // on the document: with the dock collapsed the Properties panel sits in the overlay layer, outside the Studio
    document.addEventListener('cv-paint-menu', (e) => pops.openPaint((e as CustomEvent<{ anchor: HTMLElement }>).detail.anchor));
    document.addEventListener('cv-stroke-menu', (e) => pops.openStroke((e as CustomEvent<HTMLElement>).detail));
    const swP: SwatchesPanel = new SwatchesPanel(this.lib, pick, (a) => libMenu.openAt(a), () => swatchInfo(this.lib, swP.pickedIds()));
    panel('vs-swatches', 'Swatches', 'swatchGrid').appendChild(swP.body);
    libP = new SwatchLibraryPanel(this.lib, (a) => libMenu.openAt(a));
    panel('vs-swatch-lib', 'Swatch Libraries', 'library').appendChild(libP.body);
    panel('vs-stroke', 'Stroke', 'pStroke').appendChild(new StrokePanel(this.lib).body);
    let brushLibP: BrushLibraryPanel | null = null;
    const brushMenu = new BrushLibraryMenu(this.lib, (l) => { brushLibP?.show(l); this.dock.reveal('vs-brush-lib'); }, vecBrushFiles);
    panel('vs-brushes', 'Brushes', 'vPaintbrush').appendChild(new BrushesPanel(this.lib, (a) => brushMenu.openAt(a)).body);
    brushLibP = new BrushLibraryPanel(this.lib, (a) => brushMenu.openAt(a));
    panel('vs-brush-lib', 'Brush Libraries', 'library').appendChild(brushLibP.body);
    const showPattern = (): void => this.dock.reveal('vs-pattern');
    const patternRun: Record<string, () => void> = {
      'make-pattern': () => { if (!this.lib.current?.selection.size) { this.lib.notice('Select the artwork to make a pattern from.'); return; } if (this.lib.enterPatternEdit(null)) showPattern(); },
      'pattern-done': () => { if (this.lib.exitPatternEdit(true)) toast(t('The pattern is in the Swatches panel.')); },
      'pattern-copy': () => { if (this.lib.exitPatternEdit(true, true)) toast(t('The copy is in the Swatches panel.')); },
      'pattern-cancel': () => { this.lib.exitPatternEdit(false); },
    };
    panel('vs-pattern', 'Pattern Options', 'swatchGrid').appendChild(new PatternOptionsPanel(this.lib, (c) => patternRun[c]?.()).body);
    hostToolCommands(this.lib, { 'panel-pattern-options': showPattern });
    panel('vs-gradient', 'Gradient', 'paintGradient').appendChild(new GradientPanel(this.lib, pick).body);
    const boil: BoilKeys = {
      at: () => (this.id ? this.host.boilAt(this.id, this.lib.targetIds()) : null),
      set: (start) => { if (this.id) { this.host.boilKey(this.id, start, this.lib.targetIds()); this.sync(); } },
    };
    for (const p of panelList().map((m) => ({ ...m, body: registeredPanel(this.lib, this.options, m.id === 'styles' ? studioStylePanel(m, boil) : m) }))) panel(`vs-${p.id}`, p.label, p.icon).appendChild(p.body);
    panel('vs-objects', 'Objects', 'layers').appendChild(new LayersPanel(this.lib).body);
  }

  /** The Properties panel's Quick Actions the drawing's engine can run here; the panel shows only these. */
  private quickActions(): Record<string, () => void> {
    const e = this.lib;
    return {
      group: () => { e.group(); },
      ungroup: () => { e.ungroup(); },
      'make-clip': () => { e.makeClip(); },
      'release-clip': () => { e.releaseClip(); },
      'pf-unite': () => { e.pathfinder('unite'); },
      'pf-minus_front': () => { e.pathfinder('minus_front'); },
      'pf-intersect': () => { e.pathfinder('intersect'); },
      'pf-exclude': () => { e.pathfinder('exclude'); },
      'compound-make': () => { e.makeCompound(); },
      'compound-release': () => { e.releaseCompound(); },
      'compound-shape-expand': () => { e.expandCompoundShape(); },
      'compound-shape-release': () => { e.releaseCompoundShape(); },
      'blend-make': () => { e.makeBlend(); },
      'expand-object': () => { e.expand('object'); },
      'release-live': () => { e.releaseLive(); },
      'expand-appearance': () => { e.expand('appearance'); },
      'expand-shape': () => { e.applyToSelection('Expand Shape', (n) => (n.kind === 'path' ? { ...n, live: undefined } : n)); },
      'outline-stroke': () => { e.pathOp('outline_stroke'); },
      simplify: () => { e.pathOp('simplify'); },
      'bring-to-front': () => { e.arrange('bring_to_front'); },
      'break-symbol': () => { e.breakSymbolLink(); },
      'live-paint-expand': () => { e.expandLivePaint(); },
      'live-paint-release': () => { e.releaseLivePaint(); },
      'trace-expand': () => { e.expandTrace(); },
      'shaper-expand': () => { e.expandShaper(); },
    };
  }

  private paintKind(k: string): void {
    const e = this.lib, cur = e.activeSlot === 'fill' ? e.fillPaint : e.strokePaint;
    if (k === 'none') e.setActivePaint(NONE);
    else if (k === 'gradient') { e.setActivePaint(cur.type === 'gradient' ? cur : { type: 'gradient', gradient: defaultGradient() }); this.dock.reveal('vs-gradient'); }
    else e.setActivePaint(cur.type === 'color' ? cur : solid(cur.type === 'gradient' ? cur.gradient.stops[0].color : { kind: 'rgb', r: 0, g: 0, b: 0 }));
  }

  get isOpen(): boolean { return this.id !== null; }

  /** Opens drawing `id` with its Objects panel in view: the one Objects panel of a Vector drawing. */
  openObjects(id: string): void {
    this.open(id, 'select');
    if (this.id === id) this.dock.reveal('vs-objects');
  }

  /** The tool rail floating in its own panel, or docked at the Stage's left edge (Window > Float Tools, Dock Tools). */
  get toolsFloating(): boolean { return this.railDock.floating; }
  floatTools(on: boolean): void { this.railDock.setFloating(on); }
  get editing(): string | null { return this.id; }

  /** Runs `fn` whenever the Studio opens, closes, or its selection or tool change. */
  onChange(fn: () => void): void { this.watchers.push(fn); }

  /** What keeps the open drawing from being edited: it, or a layer around it at any depth, is hidden or locked. */
  private heldBy(): ReturnType<typeof heldBack> {
    const m = this.fm.movie;
    return m && this.id ? heldBack(m, this.id) : null;
  }

  /** With the Playhead before or after the open drawing's block: the nearest frame that shows it. */
  private away(): number | null {
    const m = this.fm.movie;
    return m && this.id ? nearestShown(m, this.id, this.fm.frame) : null;
  }

  /** Hidden or locked in the Layers panel, or with the Playhead outside its block, the drawing stays open, in a group or
   *  not: it leaves the Stage or cannot be changed, and the note over the Stage says why and undoes it. Outside the block,
   *  where a mark would add a drawing, the bars and the drawing tools go on working. */
  private hold(): void {
    if (!this.id) return;
    const away = this.away() !== null, h = this.heldBy() ?? (away ? { why: 'away' as const, name: pathTo(this.fm.movie?.tracks ?? [], this.id).pop()?.track.name ?? '' } : null);
    // what was being typed or dragged ends in the drawing it was begun in
    if (away && !this.gone) { typing.editor?.end(); this.stage.cancelTool(); }
    this.gone = away;
    this.room = h?.why === 'away' && !this.fm.playing && this.host.autoRoom(this.id);
    const still = !!h && !this.room, boil = q<HTMLElement>(this.anim, '.fm-vs-boil');
    setHidden(this.held, !h || (h.why === 'away' && this.fm.playing));
    this.idle(still);
    setClass(this.wrap, 'is-vs-gone', away || h?.why === 'hidden');
    for (const n of [q<HTMLElement>(this.root, '.fm-vs-opts'), q<HTMLElement>(this.anim, '.fm-vs-strip'), this.dock.root, q<HTMLElement>(this.side, '.fm-vs-rail')]) if (n.inert !== still) n.inert = still;
    if (boil.inert !== !!h) boil.inert = !!h;
    if (!h) return;
    if (h.why === 'away') {
      setText(q(this.held, 'span'), tf(this.room ? 'No drawing here on {name}. Draw to add one.' : 'The Playhead is outside this drawing on {name}.', { name: t(h.name) }));   // the Layers panel shows a default name ("Layer 1") translated too
      setText(q(this.held, 'button'), t('Go to Drawing'));
      return;
    }
    setText(q(this.held, 'span'), tf(h.why === 'hidden' ? '{name} is hidden. Show the layer to edit its drawing.' : '{name} is locked. Unlock the layer to edit its drawing.', { name: t(h.name) }));
    setText(q(this.held, 'button'), t(h.why === 'hidden' ? 'Show Layer' : 'Unlock Layer'));
  }

  /** The Studio's Stage takes the pointer unless nothing can be drawn; with no drawing here, only for the tools that make marks. */
  private idle(still = this.gone && !this.room): void {
    if (this.id) setClass(this.wrap, 'is-vs-held', still || (this.room && !makesMarks(this.lib.tool)) || !!this.heldBy());
  }

  private setSpace(on: boolean): void {
    this.space = on;
    this.stage.setSpace(on);
  }

  /** A press that starts a new mark first adds the drawing it goes onto, where the frame has none of its own. */
  private press(e: PointerEvent): void {
    // a second finger pans and zooms: the drawing the first one added goes again
    if (!e.isPrimary) { this.unmake(); return; }
    this.made = null;
    const id = this.id, tool = getTool(this.lib.tool), on = e.target as Element;
    if (!id || !tool || e.button !== 0 || this.space || this.stage.busy || this.fm.playing || !on.classList.contains('cv-overlay-canvas')) return;
    if (!makesMarks(tool.id) || !fitOf(this.lib, tool).ok) return;
    this.stage.syncView();
    const [x, y] = this.hooks.point(e), doc = this.stage.sv.toDoc(x, y);
    if (tool.continues?.(this.stage.ctx, { doc, raw: doc, screen: { x, y }, button: 0, shift: e.shiftKey, alt: e.altKey, mod: e.ctrlKey || e.metaKey, clicks: e.detail, pressure: 1 })) return;
    // text being typed ends in the drawing it was begun in
    if (typing.editor?.active && this.host.autoRoom(id)) typing.editor.end();
    if (this.host.autoDraw(id) !== 'added' || !this.fm.movie) return;
    this.made = { movie: this.fm.movie, pointer: e.pointerId };
    this.stage.syncView();
  }

  /** Takes back the drawing the press under way added with the point the pen put on it; one with nothing on it goes by itself. */
  private unmake(): void {
    const made = this.made;
    this.made = null;
    if (!made) return;
    this.stage.cancelTool();
    if (this.fm.movie !== made.movie) this.fm.undo();
  }

  private unhold(): void {
    const h = this.heldBy(), to = this.away();
    if (!h) { if (to !== null) this.fm.seek(to); return; }
    if (h.block) { const id = h.block; this.fm.run('Show Content', (m) => updateAny(m, id, (c) => { const n = { ...c }; delete n.hidden; return n; })); return; }
    const tr = h.track as string;
    this.fm.run(h.why === 'hidden' ? 'Show Layer' : 'Unlock Layer', (m) => (h.why === 'hidden' ? setLayerHidden(m, tr, false) : setLayerLocked(m, tr, false)));
  }

  /** The Studio belongs to one movie: it closes when that movie closes or another opens, and when the drawing is gone. */
  private follow(): void {
    if (!this.id) return;
    const m = this.fm.movie;
    if (!m || m.id !== this.movieId || findContent(m, this.id)?.kind !== 'vector') { this.close(); return; }
    this.hold();
  }

  /** The Studio goes where the pick goes: another Vector drawing opens in place, and any other block shows the Stage. */
  private goTo(): void {
    const m = this.fm.movie;
    if (!this.id || !m || m.id !== this.movieId || this.fm.selection.content.length !== 1) return;
    const id = groupCtx.picked ?? this.fm.selection.content[0];
    if (id === this.id) return;
    const c = findContent(m, id);
    if (c?.kind === 'vector') this.open(id);
    // the group around the open drawing is not another block: a click on its bar keeps the drawing open
    else if (c && !pathTo(m.tracks, this.id).some((p) => p.c.id === id)) this.close();
  }

  /** Lays the pictures: the Studio's own with the rest of the movie under and over it, or, with the look on, the Stage's
   *  whole picture under the handles. */
  private layer(): void {
    if (!this.id) return;
    const whole = this.look && !this.working && !this.light;
    setClass(this.wrap, 'is-vs-look', whole);
    this.host.skip(whole ? null : this.id, whole ? null : this.over);
  }

  open(id: string, tool?: VecTool): void {
    const m = this.fm.movie, block = m ? findContent(m, id) : null;
    if (!m || block?.kind !== 'vector') return;
    this.movieId = m.id;
    // opened from the Timeline (a double-click on a block): the keys are the Studio's from here
    const from = this.id ? null : document.activeElement;
    if (!this.id && (!from || from === document.body || from.closest(TIMELINE))) this.wrap.querySelector<HTMLElement>('.fm-stage')?.focus({ preventScroll: true });
    if (this.id !== id) {
      if (this.id) { typing.editor?.end(); this.stage.cancelTool(); this.stopFlip(); }
      this.unbind?.();
      this.id = id;
      this.skins.clear();
      this.unbind = this.host.bind(this.lib, id);
      this.lookLanes = block.keys.length;
      const count = this.host.drawings(id)?.count ?? 1;
      this.look = hasLook(block) && !block.keys.some((l) => BENDS.has(l.kind)) && !(this.onion && count > 1);
      this.layer();
      // the drawing on show is the one picked, so the Timeline, Layers and Properties follow it
      if ((groupCtx.picked ?? this.fm.selection.content[0]) !== id) this.fm.select([id]);
    }
    this.hold();
    if (tool) this.setTool(tool);
    followLanguage();
    setHidden(this.root, false);
    setHidden(this.side, false);
    setHidden(this.stageEl, false);
    setClass(this.wrap, 'is-vs-open', true);
    setClass(this.wrap, 'is-vec-docked', true);
    this.railDock.setShown(true);
    this.startLoop();
    this.sync();
    this.changed();
  }

  close(): void {
    if (!this.id) return;
    typing.editor?.end();
    this.stage.cancelTool();
    this.stopFlip();
    this.unbind?.();
    this.unbind = null;
    this.id = null;
    this.look = this.gone = false;
    for (const k of ['is-vs-held', 'is-vs-gone', 'is-vs-look']) setClass(this.wrap, k, false);
    holdBoil(null, 0);
    this.host.skip(null);
    this.skins.clear();
    this.pops?.close();
    this.dock.closeFly();
    setHidden(this.root, true);
    setHidden(this.side, true);
    setHidden(this.stageEl, true);
    setClass(this.wrap, 'is-vs-open', false);
    setClass(this.wrap, 'is-vec-docked', false);
    this.railDock.setShown(false);
    cancelAnimationFrame(this.loop);
    this.loop = 0;
    this.changed();
  }

  setTool(tool: VecTool): void {
    const id = TOOL_OF[tool] ?? tool;
    if (getTool(id)) this.lib.setTool(id);
  }

  /** The Frames shape bar's view of the Studio: how many objects are picked and how many are brush strokes. */
  state(): { shapes: number; strokes: number; point: boolean } {
    const sel = this.lib.selected();
    return { shapes: sel.length, strokes: sel.filter(strokeLike).length, point: false };
  }

  shapesOf(id: string): ShapeRef[] {
    const doc = id === this.id ? this.lib.doc : this.host.docAt(id, 0);
    if (!doc) return [];
    const out: ShapeRef[] = [];
    const dig = (n: VNode): void => {
      if (n.kind === 'layer' || n.kind === 'group') { for (const c of n.children) dig(c); return; }
      out.push({ kind: strokeLike(n) ? 'stroke' : 'path', id: n.id });
    };
    for (const l of doc.layers) dig(l);
    return out;
  }

  opOnAll(id: string, op: ShapeOp): void {
    this.open(id, 'select');
    this.lib.selectAll();
    this.shapeOp(op);
  }

  pickRefs(id: string, refs: ReadonlyArray<{ id: string }>): void {
    this.open(id, 'select');
    this.lib.select(refs.map((r) => r.id));
  }

  /** The Frames shape bar's operations, done by the library's own: Pathfinder, the clipping mask, Blend and Arrange. */
  shapeOp(op: ShapeOp): void {
    const e = this.lib;
    if (!e.hasSelection) { toast(t('Pick two or more shapes first.'), 'info', { ms: 2200 }); return; }
    const run: Record<ShapeOp, () => unknown> = {
      union: () => e.shapeMode('add'), subtract: () => e.shapeMode('subtract'), intersect: () => e.shapeMode('intersect'), exclude: () => e.shapeMode('exclude'),
      clip: () => e.makeClip(), blend: () => e.makeBlend(), merge: () => extras.mergeSelected(e), weld: () => extras.weldSelected(e), split: () => extras.splitSelected(e),
      raise: () => e.arrange('bring_forward'), lower: () => e.arrange('send_backward'),
    };
    run[op]();
    this.changed();
  }

  private changed(): void { for (const fn of this.watchers) fn(); }

  private sync(): void {
    if (!this.id) return;
    const d = this.host.drawings(this.id);
    setText(q(this.anim, '.fm-vs-readout'), d ? tf('Drawing {n} of {count}', { n: d.index + 1, count: d.count }) : t('Outside the block'));
    setText(q(this.anim, '.fm-vs-holdn'), d ? tf('{n} fr', { n: d.hold }) : '');
    for (const act of ['prev', 'next', 'blank', 'copy', 'holdless', 'holdmore', 'reverse', 'tween', 'unkey']) setDisabled(q<HTMLButtonElement>(this.anim, `[data-act="${act}"]`), !d);
    const auto = q<HTMLSelectElement>(this.anim, '[data-v="auto"]');
    setValue(auto, autoDrawingMode());
    setClass(auto.parentElement as HTMLElement, 'is-on', autoDrawingMode() !== 'off');
    const mo = this.fm.movie?.onion;
    if (mo) { setValue(q<HTMLSelectElement>(this.anim, '[data-v="oback"]'), String(Math.min(5, mo.backFrames))); setValue(q<HTMLSelectElement>(this.anim, '[data-v="ofore"]'), String(Math.min(5, mo.foreFrames))); }
    const open = this.fm.movie ? findContent(this.fm.movie, this.id) : null;
    const looks = !!open && hasLook(open), lanes = open?.keys.length ?? 0;
    // an effect just added shows at once; with none left there is nothing to show
    if (looks !== this.look && (!looks || lanes > this.lookLanes)) { this.look = looks; this.layer(); }
    this.lookLanes = lanes;
    setHidden(q(this.anim, '[data-act="look"]'), !looks);
    const bk = this.host.boilAt(this.id, this.lib.targetIds());
    if (bk !== this.boilWas) { this.boilWas = bk; this.lib.emit('options', null); }
    for (const [act, on] of [['onion', this.onion], ['light', this.light], ['look', this.look], ['animpts', this.host.animPoints], ['dock', this.dock.isOpen], ['boilstart', bk === 'start'], ['boilstop', bk === 'stop']] as const) {
      const b = q(this.anim, `[data-act="${act}"]`);
      setClass(b, 'is-on', on);
      if (b.getAttribute('aria-pressed') !== String(on)) b.setAttribute('aria-pressed', String(on));
    }
    for (const n of Array.from(this.anim.querySelectorAll<HTMLElement>('[data-g="onion"]'))) setHidden(n, !this.onion);
    this.boil();
    this.queueScene();
  }

  /** Line boil on the Studio's canvas at the block's own frame, so it boils as the movie plays. With Line boil keys the
   *  canvas shows what is keyed; a change to the Style Palette, or to which style the picked objects use, shows at once
   *  on those objects (on all with none picked), also while the movie plays, until a Start or Stop is set, playback
   *  starts or stops, the Playhead is moved by hand or something else is picked. */
  private boil(): void {
    const m = this.fm.movie, c = this.id && m ? findContent(m, this.id) : null;
    if (!m || !c?.vec) { this.seen = null; holdBoil(null, 0); return; }
    const ids = this.lib.targetIds(), nodes = ids.map((x) => this.lib.nodeById(x));
    const now = { id: c.id, styles: c.vec.styles, keys: c.keys, frame: this.fm.frame, playing: this.fm.playing, picked: ids.join(' '), uses: JSON.stringify(nodes.map((n) => n && usesOf(n))) }, was = this.seen;
    if (!was || was.id !== now.id || was.keys !== now.keys || was.playing !== now.playing || was.picked !== now.picked || (!now.playing && was.frame !== now.frame)) this.draft = false;
    else if (was.styles !== now.styles || was.uses !== now.uses) this.draft = true;
    this.seen = now;
    holdBoil(c, blockLocal(m, c.id, now.frame), this.draft ? { ids: ids.length ? new Set(ids) : null } : null);
  }

  private animClick(e: MouseEvent): void {
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act, id = this.id;
    if (!act || !id) return;
    const h = this.host;
    if (act === 'prev' || act === 'next') h.step(id, act === 'prev' ? -1 : 1);
    else if (act === 'blank' || act === 'copy') h.newDrawing(act === 'copy');
    else if (act === 'holdless' || act === 'holdmore') h.hold(id, act === 'holdless' ? -1 : 1);
    else if (act === 'reverse') h.reverse(id);
    else if (act === 'tween') h.inbetween(id, Number(q<HTMLSelectElement>(this.anim, '[data-v="tweens"]').value), q<HTMLSelectElement>(this.anim, '[data-v="tease"]').value);
    else if (act === 'onion') { this.onion = !this.onion; this.skins.clear(); }
    else if (act === 'light') { this.light = !this.light; this.layer(); }
    else if (act === 'look') { this.look = !this.look; if (this.look) this.light = false; this.layer(); }
    else if (act === 'animpts') h.animPoints = !h.animPoints;
    else if (act === 'unkey') h.unkey(id, this.lib.selectedIds());
    else if (act === 'boilstart' || act === 'boilstop') h.boilKey(id, act === 'boilstart', this.lib.targetIds());
    else if (act === 'dock') this.dock.toggle();
    else if (act === 'done') { this.close(); return; }
    this.sync();
  }

  private queueScene(): void { this.stage.restyle(); }

  /** Under the drawing: the Light Table's wash, then the onion skins of the drawings around it in the movie's colors. */
  private underlay(g: CanvasRenderingContext2D): void {
    const id = this.id, m = this.fm.movie;
    if (!id || !m) return;
    if (this.light) {
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 0.7; g.fillStyle = m.background; g.fillRect(0, 0, g.canvas.width, g.canvas.height); g.restore();
    }
    if (!this.onion) return;
    const o = m.onion, cs = getComputedStyle(this.root);
    const back = o.backColor ?? (cs.getPropertyValue('--danger').trim() || '#ef4444'), fore = o.foreColor ?? (cs.getPropertyValue('--accent-color').trim() || '#7c6cff');
    const base = Math.max(0.1, Math.min(0.8, (o.opacity ?? 0.4) * 0.75)), tr = g.getTransform(), pen = this.lib.pen, key =`${pen?.key ?? ''},${tr.a},${tr.b},${tr.c},${tr.d},${tr.e},${tr.f},${g.canvas.width},${g.canvas.height}`;
    const keep = new Map<Doc, { key: string; bmp: HTMLCanvasElement }>();
    const draw = (offset: number, color: string): void => {
      const doc = this.host.docAt(id, offset);
      if (!doc) return;
      let skin = this.skins.get(doc);
      if (!skin || skin.key !== `${key}|${color}`) {
        const bmp = skin?.bmp ?? document.createElement('canvas');
        bmp.width = g.canvas.width; bmp.height = g.canvas.height;
        const c = bmp.getContext('2d');
        if (!c) return;
        c.setTransform(tr);
        try { renderDocument(c, { doc, scale: tr.a, outline: false, assets: () => null, pixelRatio: 1, pen }); } catch { return; }
        if (o.tint !== false) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-atop'; c.fillStyle = color; c.fillRect(0, 0, bmp.width, bmp.height); c.globalCompositeOperation = 'source-over'; }
        skin = { key: `${key}|${color}`, bmp };
      }
      keep.set(doc, skin);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = base / Math.max(1, Math.abs(offset)); g.drawImage(skin.bmp, 0, 0); g.restore();
    };
    for (let k = Math.min(5, o.backFrames); k >= 1; k--) draw(-k, back);
    for (let k = Math.min(5, o.foreFrames); k >= 1; k--) draw(k, fore);
    this.skins = keep;
  }

  private startLoop(): void {
    const tick = (): void => {
      if (!this.id) return;
      this.stage.syncView();
      this.loop = requestAnimationFrame(tick);
    };
    cancelAnimationFrame(this.loop);
    this.loop = requestAnimationFrame(tick);
  }

  private startFlip(): void {
    const id = this.id;
    if (!id || this.flip) return;
    const d = this.host.drawings(id);
    if (!d || d.index === 0) return;
    const home = d.index, back = Math.min(2, home);
    let at = 0;
    const go = (to: number): void => { while (at < to) { this.host.step(id, 1); at++; } while (at > to) { this.host.step(id, -1); at--; } };
    this.flip = { home, timer: window.setInterval(() => go(at === 0 ? -back : at + 1), 160) };
  }

  private stopFlip(): void {
    const f = this.flip, id = this.id;
    if (!f) return;
    window.clearInterval(f.timer);
    this.flip = null;
    if (!id) return;
    for (let d = this.host.drawings(id); d && d.index < f.home; d = this.host.drawings(id)) this.host.step(id, 1);
  }

  /** Runs the object command of the library's object menu whose keys `e` presses (Group, Make Clipping Mask, Arrange and
   *  the rest); the clipboard and Undo stay the Studio's and the movie's own. */
  private objectKey(e: KeyboardEvent): boolean {
    const code = /^(Digit|Key)(.)$/.exec(e.code)?.[2] ?? ({ BracketLeft: '[', BracketRight: ']' } as Record<string, string>)[e.code] ?? e.key.toUpperCase();
    const combo = [e.altKey ? 'Alt' : '', e.shiftKey ? 'Shift' : '', 'Mod', code].filter(Boolean).join('+');
    const own = new Set(['undo', 'redo', 'cut', 'copy', 'paste', 'paste-in-place']);
    const walk = (items: ReturnType<typeof layerMenuItems>): boolean => items.some((it) => {
      if (it === '-') return false;
      if ('items' in it) return walk(it.items);
      if (own.has(it.id) || it.keys !== combo || it.enabled === false) return false;
      it.run();
      return true;
    });
    return walk(layerMenuItems(this.lib));
  }

  /** The Studio's keys while it is open, ahead of the app's: the library's tool keys, exactly as in FormPath, and its own. */
  private key(e: KeyboardEvent): void {
    if (!this.id || (e.defaultPrevented && !isReloadOrBack(e)) || anyDialogOpen()) return;
    if (e.key === 'Escape' && (this.pops?.isOpen || document.querySelector('.cv-flyout:not([hidden]), .cv-menu:not([hidden]), .fm-pop:not([hidden])'))) return;
    if (menuTakes(e)) return;
    const target = e.target instanceof Element ? e.target : null;
    const press = e.key === 'Enter' || e.key === ' ', works = CONTROL_KEYS.has(e.key);
    if (e.key === 'Tab') this.tabbed = true;
    const field = target?.closest('input, textarea, select, [contenteditable="true"]');
    if (field && !field.matches(NO_TYPING)) { if (e.key === 'Enter' || e.key === 'Escape') this.leaveField(field, e); return; }
    if (field && (works || (press && this.tabbed))) return;
    if (target?.closest(TIMELINE)) { this.timelineKey(e); return; }
    if (works && target?.closest('[role="slider"]')) return;
    // the arrows, Enter and Space work an open list, and the button a person reached with Tab
    const list = target?.closest('.cv-dd-pop, .cv-menu, .cv-flyout, .fm-pop');
    if (list && (works || press)) { if (press && !list.matches('.cv-dd-pop')) e.stopPropagation(); return; }
    if (press && this.tabbed && target?.closest('button, a[href], summary')) { e.stopPropagation(); return; }
    const stop = (): void => { e.preventDefault(); e.stopPropagation(); };
    const mod = e.ctrlKey || e.metaKey, ed = typing.editor;
    // hidden or locked: only leaving works on the drawing; the app keeps its own keys (Undo, Play, the frames)
    if (this.heldBy() || (this.gone && (!this.room || mod || ['Escape', 'Enter', 'Delete', 'Backspace'].includes(e.key)))) {
      if (e.key === 'Escape' || e.key === 'Enter') { stop(); this.close(); }
      // aimed at shapes that are out of sight, it would remove the whole block
      else if (this.gone && (e.key === 'Delete' || e.key === 'Backspace')) stop();
      return;
    }
    if (ed?.active && !mod) { stop(); (ed as TextEditor).take(e); return; }
    if (e.code === 'Space' && !mod) { stop(); if (!e.repeat) this.setSpace(true); return; }
    if (this.stage.toolKeydown(e)) { stop(); return; }
    if (mod && this.objectKey(e)) { stop(); return; }
    if (mod && !e.altKey && !e.shiftKey) {
      const k = e.key.toLowerCase();
      if (k === 'c') { this.lib.copy(); stop(); return; }
      if (k === 'x') { this.lib.copy(); this.lib.deleteSelection(); stop(); return; }
      if (k === 'v') { this.lib.paste('in_place'); stop(); return; }
      if (k === 'a') { this.lib.selectAll(); stop(); return; }
      return;
    }
    if (mod) return;
    const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (arrows[e.key] && this.lib.hasSelection) { const [dx, dy] = arrows[e.key], k = e.shiftKey ? 10 : 1; this.lib.transform([1, 0, 0, 1, dx * k, dy * k], { name: 'Nudge' }); stop(); return; }
    if (e.key === 'Escape') {
      stop();
      if (this.stage.busy) this.stage.cancelTool();
      else if (this.lib.current?.isolation) this.lib.isolate(null);
      else { this.stage.cancelTool(); if (this.lib.hasSelection) this.lib.deselect(); }
      return;
    }
    if (e.key === 'Enter') { stop(); this.close(); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (this.lib.hasSelection) { this.lib.deleteSelection(); stop(); }
      // with nothing picked on the drawing it would remove the whole block; in the Layers it still does
      else if (!target || target === document.body || this.wrap.contains(target) || this.side.contains(target)) stop();
      return;
    }
    if (e.key === 'F7' || e.key === 'F6') { this.host.newDrawing(e.key === 'F6'); stop(); return; }
    if (e.altKey && (e.key === ',' || e.key === '.' || e.code === 'Comma' || e.code === 'Period')) { this.host.step(this.id, e.code === 'Comma' || e.key === ',' ? -1 : 1); this.sync(); stop(); return; }
    if (e.altKey) return;
    if (e.shiftKey && e.code === 'KeyQ') { if (!e.repeat) this.startFlip(); stop(); return; }
    if (e.shiftKey && e.code === 'KeyX') { this.lib.swapFillStroke(); stop(); return; }
    if (e.shiftKey && e.code === 'KeyD') { const m = this.lib.options.shapeMode; this.lib.update({ shapeMode: m === 'normal' ? 'behind' : m === 'behind' ? 'inside' : 'normal' }); stop(); return; }
    if (!e.shiftKey && e.code === 'KeyD') { this.lib.defaultFillStroke(); stop(); return; }
    if (e.key === ',' || e.key === '.' || e.key === '/') { this.paintKind(e.key === ',' ? 'color' : e.key === '.' ? 'gradient' : 'none'); stop(); return; }
    if (e.repeat) return;
    const tool = toolForCombo(comboOfTool(e));
    if (!tool) return;
    stop();
    this.pickTool(tool);
  }

  private pickTool(tool: NonNullable<ReturnType<typeof toolForCombo>>): void {
    this.lib.setTool(tool.id);
    const fit = fitOf(this.lib, tool);
    if (!fit.ok) toast(fit.hint, 'info', { ms: 2400 });
  }

  /** In the Timeline its own keys come first; a tool key it has no use for (V, B, N, T) still picks the tool. */
  private timelineKey(e: KeyboardEvent): void {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || !/^Key/.test(e.code) || this.heldBy() || (this.gone && !this.room) || typing.editor?.active) return;
    const tool = toolForCombo(comboOfTool(e));
    // P and U are the Stage's own shape tools, not the Timeline's: they would leave the Studio
    if (tool && !e.shiftKey && (e.code === 'KeyP' || e.code === 'KeyU')) { e.preventDefault(); e.stopPropagation(); this.pickTool(tool); return; }
    if (tool) window.setTimeout(() => { if (!e.defaultPrevented && this.id && !anyDialogOpen()) this.pickTool(tool); }, 0);
  }

  /** Enter and Escape finish a field of the Studio's bars and panels, so the next key is the Studio's; Escape puts back
   *  what a text field held. */
  private leaveField(field: Element, e: KeyboardEvent): void {
    if (!(field instanceof HTMLInputElement) || !field.closest('.cv-kit') || field.closest('.cv-gdw, .cv-text-editor') || e.isComposing) return;
    if (e.key === 'Escape' && !field.matches('[type="number"], [data-numtext]') && this.fieldWas?.field === field) field.value = this.fieldWas.value;
    window.setTimeout(() => { if (document.activeElement === field) field.blur(); }, 0);
  }
}
