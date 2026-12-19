// The Board interface (#44 part 4): the movie's story panels as cards, and the picked panel's sketch pad, note,
// dialogue and length. Cards are kept by panel id and only what changed is written; a thumbnail is redrawn only when
// its panel changed. The pad draws with a steadied pen, an eraser, the shape tools and camera directions.
import type { Engine } from '../engine/engine';
import { BOARD_CAMS, addCam, addSketchItem, boardOf, eraseSketch, panelStarts, patchPanel, placePanel, setBoardRef, setPanelCut, setPanelFrames, setPanelSound, sketchShape, type SketchShape as ShapeKind } from '../engine/board';
import { uid } from '../engine/model';
import type { BoardCam, BoardCamKind, BoardCut, BoardPanel, Movie } from '../engine/types';
import { cachedPath } from '@formai/vector/engine/render';
import { fill as fillItem, parseColor, stroke as strokeItem } from '@formai/vector/engine/paint';
import type { PathData, PathNode } from '@formai/vector/engine/types';
import { finishStroke } from '@formai/vector/extras/vbrush/outline';
import { makeVStroke } from '@formai/vector/extras/vbrush/node';
import { drawLayers } from '../engine/vector-render';
import { newVectorDoc } from '../engine/vector-doc';
import { isSteadyMode, steadyStep, type SteadyMode } from '../engine/steady';
import { boardImage, boardImageSettled, onBoardImage } from './board-images';
import { el, isMac, q, setHidden, setText } from './dom';
import { t } from './i18n';
import { icon } from './icons';
import { swatchInPlace } from './colour';

const r2 = (v: number): number => Math.round(v * 100) / 100;
const seconds = (frames: number, fps: number): string => `${Math.round((frames / Math.max(1, fps)) * 10) / 10} s`;

type Ctx2 = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** The shape tools of the pad, as the Frames toolbar names them: kind, icon, label (its words before the colon are the short name). */
const SHAPE_TOOLS: Array<[ShapeKind, string, string]> = [
  ['line', 'shLine', 'Line: drag its two ends (Shift in 45 degree steps)'],
  ['rect', 'shRect', 'Rectangle: drag a box (Shift square, Alt from the centre)'],
  ['ellipse', 'shEllipse', 'Ellipse: drag a box (Shift circle, Alt from the centre)'],
  ['polygon', 'shPolygon', 'Polygon: drag from the centre (Shift upright)'],
  ['star', 'shStar', 'Star: drag from the centre (Shift upright)'],
];
type BoardTool = 'pen' | 'eraser' | 'camera' | ShapeKind;
const BOARD_TOOLS: readonly BoardTool[] = ['pen', 'eraser', 'camera', ...SHAPE_TOOLS.map(([k]) => k)];
const isShape = (tool: BoardTool): tool is ShapeKind => SHAPE_TOOLS.some(([k]) => k === tool);

/** The pad's tool settings, kept for the next start: the tool, the color, each tool's own size, the pen's steadying, and the polygon's sides and the star's points. */
const TOOLS_KEY = 'formmorpheus.board.tools';
interface ToolPrefs { tool: BoardTool; color: string; size: Partial<Record<BoardTool, number>>; smooth: number; steady: SteadyMode; sides: number; points: number }
function loadToolPrefs(): ToolPrefs {
  const out: ToolPrefs = { tool: 'pen', color: '#1b1b1f', size: {}, smooth: 45, steady: 'smooth', sides: 6, points: 5 };
  try {
    const raw = JSON.parse(localStorage.getItem(TOOLS_KEY) ?? '{}') as Record<string, unknown>;
    const num = (v: unknown, lo: number, hi: number): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : null);
    if (BOARD_TOOLS.includes(raw.tool as BoardTool)) out.tool = raw.tool as BoardTool;
    if (typeof raw.color === 'string' && /^#[0-9a-f]{6}$/i.test(raw.color)) out.color = raw.color;
    if (raw.size && typeof raw.size === 'object') for (const k of BOARD_TOOLS) { const v = num((raw.size as Record<string, unknown>)[k], 1, 10); if (v !== null) out.size[k] = v; }
    out.smooth = num(raw.smooth, 0, 100) ?? out.smooth;
    if (isSteadyMode(raw.steady)) out.steady = raw.steady;
    out.sides = num(raw.sides, 3, 64) ?? out.sides;
    out.points = num(raw.points, 3, 64) ?? out.points;
  } catch { /* the defaults */ }
  return out;
}

/** One panel's sketch over its picture (fitted inside, centred) and the movie's background, fitted to a canvas `w` wide. */
export function drawPanel(ctx: Ctx2, p: BoardPanel, m: Movie, x: number, y: number, w: number, img: CanvasImageSource | null = null): void {
  const h = (w * m.height) / m.width;
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = m.transparent ? '#ffffff' : m.background;
  ctx.fillRect(x, y, w, h);
  if (img) {
    const iw = (img as ImageBitmap).width, ih = (img as ImageBitmap).height;
    if (iw > 0 && ih > 0) {
      const k = Math.min(w / iw, h / ih);
      ctx.drawImage(img, x + (w - iw * k) / 2, y + (h - ih * k) / 2, iw * k, ih * k);
    }
  }
  ctx.translate(x, y);
  ctx.scale(w / m.width, w / m.width);
  drawLayers(ctx, SKETCH_DOC, p.sketch.layers, { movie: m });
  ctx.restore();
}

/** The block-level parts a sketch is drawn with (no palette of its own). */
const SKETCH_DOC = newVectorDoc();

const paintOf = (hex: string) => ({ type: 'color' as const, color: parseColor(hex) ?? { kind: 'rgb' as const, r: 0, g: 0, b: 0 } });

const CAM_INK = '#e8590c';
export const CAM_LABEL: Record<BoardCamKind, string> = { pan: 'Pan', zoomIn: 'Zoom In', zoomOut: 'Zoom Out', truck: 'Truck', shake: 'Shake', frame: 'Frame' };

/** A panel's camera directions over it: arrows for moves, a zigzag for a shake, a dashed box for a frame, each labelled. */
export function drawCams(ctx: Ctx2, cams: readonly BoardCam[] | undefined, m: Movie, x: number, y: number, w: number): void {
  if (!cams?.length) return;
  const s = w / m.width, lw = Math.max(1.5, w / 260), head = Math.max(6, w / 50);
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = CAM_INK; ctx.fillStyle = CAM_INK; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.font = `600 ${Math.max(10, Math.round(w / 40))}px Inter, sans-serif`; ctx.textBaseline = 'bottom';
  for (const c of cams) {
    const x1 = c.x1 * s, y1 = c.y1 * s, x2 = c.x2 * s, y2 = c.y2 * s;
    ctx.beginPath();
    if (c.kind === 'frame') {
      ctx.setLineDash([lw * 4, lw * 3]);
      ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
      ctx.setLineDash([]);
    } else {
      if (c.kind === 'shake') {
        const len = Math.hypot(x2 - x1, y2 - y1), n = Math.max(2, Math.round(len / (head * 1.5))), nx = -(y2 - y1) / (len || 1), ny = (x2 - x1) / (len || 1);
        ctx.moveTo(x1, y1);
        for (let i = 1; i < n; i++) { const t = i / n, side = i % 2 ? head / 1.6 : -head / 1.6; ctx.lineTo(x1 + (x2 - x1) * t + nx * side, y1 + (y2 - y1) * t + ny * side); }
        ctx.lineTo(x2, y2);
      } else { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }
      ctx.stroke();
      const a = Math.atan2(y2 - y1, x2 - x1);
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - head * Math.cos(a - 0.45), y2 - head * Math.sin(a - 0.45));
      ctx.lineTo(x2 - head * Math.cos(a + 0.45), y2 - head * Math.sin(a + 0.45));
      ctx.closePath(); ctx.fill();
    }
    ctx.fillText(t(CAM_LABEL[c.kind]).toUpperCase(), Math.min(x1, x2) + lw, Math.min(y1, y2) - lw);
  }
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
  private readonly clipById = new Map<string, HTMLElement>();
  private readonly drawn = new WeakMap<HTMLCanvasElement, BoardPanel>();
  private readonly strip: HTMLElement;
  private readonly clips: HTMLElement;
  private readonly ins: HTMLElement;
  private readonly camKind: HTMLSelectElement;
  private readonly trim: HTMLInputElement;
  private readonly vol: HTMLInputElement;
  private readonly cut: HTMLSelectElement;
  private readonly refOp: HTMLInputElement;
  current: string | null = null;
  private live: number[] | null = null;
  private cam: { x1: number; y1: number; x2: number; y2: number } | null = null;
  private erasing: string | null = null;
  private readonly prefs = loadToolPrefs();
  private tool: BoardTool = this.prefs.tool;
  /** The pen's drawn point as the steadying moves it after the pen. */
  private steadyAt = { x: 0, y: 0 };
  /** A shape tool's drag: Shift and Alt are read as it moves. */
  private shape: { kind: ShapeKind; from: [number, number]; to: [number, number]; shift: boolean; alt: boolean } | null = null;
  private readonly smoothIn: HTMLInputElement;
  private readonly steadyIn: HTMLSelectElement;
  private readonly sidesIn: HTMLInputElement;
  private readonly pointsIn: HTMLInputElement;
  /** Panels picked together with Ctrl or Shift (the current one among them), for Duplicate and Delete. */
  private readonly chosen = new Set<string>();
  private focused = false;
  private clipDrag: { id: string; mode: 'move' | 'edge'; x0: number; w0: number; moved: boolean; to: number; frames: number; ppf: number } | null = null;
  private queued = 0;

  constructor(private readonly engine: Engine) {
    const cams = BOARD_CAMS.map((k) => `<option value="${k}">${t(CAM_LABEL[k])}</option>`).join('');
    this.root = el(`<section class="fm-bd" aria-label="${t('Board')}">
<div class="fm-bd-bar">
<span class="fm-bd-title">${t('Board')}</span>
<span class="fm-bd-sum"></span>
<span class="fm-fr-gap"></span>
<button class="fm-fr-txt" type="button" data-cmd="board-add">${icon('plus', 13)}${t('Add Panel')}</button>
<button class="fm-fr-txt" type="button" data-cmd="board-import">${icon('image', 13)}${t('Import Pictures')}</button>
<button class="fm-fr-txt" type="button" data-cmd="board-sound">${icon('audio', 13)}<span class="fm-bd-music">${t('Board Sound')}</span></button>
<button class="fm-fr-txt" type="button" data-cmd="board-sheet">${t('Contact Sheet')}</button>
<button class="fm-fr-txt" type="button" data-cmd="board-play">${icon('play', 13)}${t('Play Animatic')}</button>
<button class="cv-btn cv-btn-primary fm-bd-go" type="button" data-cmd="board-scenes">${t('Make Scenes')}</button>
</div>
<div class="fm-bd-body">
<div class="fm-bd-main">
<div class="fm-bd-cards"></div>
<div class="fm-bd-strip" aria-label="${t('Board timeline')}"><div class="fm-bd-clips"></div><span class="fm-bd-ins" hidden></span></div>
</div>
<aside class="fm-bd-edit">
<p class="fm-fr-note fm-bd-pick">${t('Pick a panel to sketch on it.')}</p>
<div class="fm-bd-form">
<div class="fm-bd-head"><p class="fm-fr-k" data-v="title"></p><span class="fm-fr-gap"></span>
<button class="fm-fr-txt fm-bd-open" type="button" data-act="focus">${t('Drawing Layout')}</button>
<button class="fm-fr-txt fm-bd-back" type="button" data-act="back">${icon('chevronLeft', 13)}${t('Back to Board')}</button></div>
<div class="fm-bd-stage"><canvas class="fm-bd-pad"></canvas></div>
<div class="fm-bd-tools">
<span class="fm-bd-seg" role="group" aria-label="${t('Tool')}">
<button class="fm-fr-ic" type="button" data-tool="pen" title="${t('Pen')}" aria-label="${t('Pen')}">${icon('brush', 14)}</button>
<button class="fm-fr-ic" type="button" data-tool="eraser" title="${t('Eraser')}" aria-label="${t('Eraser')}">${icon('eraser', 14)}</button>
${SHAPE_TOOLS.map(([k, ic, label]) => `<button class="fm-fr-ic" type="button" data-tool="${k}" title="${t(label)}" aria-label="${t(label).split(/[:：]/)[0].trim()}">${icon(ic, 14)}</button>`).join('')}
<button class="fm-fr-ic" type="button" data-tool="camera" title="${t('Camera Direction')}" aria-label="${t('Camera Direction')}">${icon('camera', 14)}</button>
</span>
<select class="fm-fr-in fm-bd-camkind" aria-label="${t('Camera Direction')}">${cams}</select>
<label class="fm-bd-swatch" title="${t('Color')}"><input data-swatch value="#1b1b1f" aria-label="${t('Color')}"></label>
<label class="fm-bd-size" data-opt="size"><span>${t('Size')}</span><input data-f="size" type="range" min="1" max="10" step="1" value="3"></label>
<label class="fm-bd-size" data-opt="smooth" title="${t('Smoothing')}"><span>${t('Smooth')}</span><input data-f="smooth" type="range" min="0" max="100" step="1" value="45"></label>
<select class="fm-fr-in fm-bd-steady" data-opt="steady" data-f="steady" title="${t('Steadying: Smooth eases the line after the pen, Rope lets the pen move a rope length before the line follows')}" aria-label="${t('Smoothing')}"><option value="smooth">${t('Smooth')}</option><option value="rope">${t('Rope')}</option><option value="off">${t('Off')}</option></select>
<label class="fm-bd-num" data-opt="sides" title="${t('Sides of new polygons')}"><span>${t('Sides')}</span><input class="fm-fr-in" data-f="sides" type="number" min="3" max="64" step="1" value="6"></label>
<label class="fm-bd-num" data-opt="points" title="${t('Points of new stars')}"><span>${t('Points')}</span><input class="fm-fr-in" data-f="points" type="number" min="3" max="64" step="1" value="5"></label>
<button class="fm-fr-txt" type="button" data-act="undo">${t('Undo Stroke')}</button>
<button class="fm-fr-txt" type="button" data-act="clear">${t('Clear Sketch')}</button>
<button class="fm-fr-txt" type="button" data-act="cam-undo">${t('Undo Direction')}</button>
<button class="fm-fr-txt" type="button" data-act="cam-clear">${t('Clear Directions')}</button>
</div>
<div class="fm-bd-row"><span class="fm-bd-k">${t('Picture')}</span><span class="fm-bd-val" data-v="image"></span>
<button class="fm-fr-txt" type="button" data-act="image">${t('Import Picture')}</button>
<button class="fm-fr-ic" type="button" data-act="image-off" title="${t('Remove Picture')}" aria-label="${t('Remove Picture')}">${icon('close', 13)}</button></div>
<div class="fm-bd-row"><span class="fm-bd-k">${t('Sound')}</span><span class="fm-bd-val" data-v="sound"></span>
<button class="fm-fr-txt" type="button" data-act="sound">${t('Attach Sound')}</button>
<button class="fm-fr-ic" type="button" data-act="sound-off" title="${t('Remove Sound')}" aria-label="${t('Remove Sound')}">${icon('close', 13)}</button></div>
<div class="fm-bd-row fm-bd-snd">
<label class="fm-fr-field"><span>${t('Start in sound (seconds)')}</span><input class="fm-fr-in" data-f="trim" type="number" min="0" step="0.1"></label>
<label class="fm-fr-field"><span>${t('Volume')}</span><input data-f="vol" type="range" min="0" max="1" step="0.05"></label>
</div>
<label class="fm-fr-field fm-fr-full"><span>${t('Length (seconds)')}</span><input class="fm-fr-in" data-f="len" type="number" min="0.1" step="0.1"></label>
<label class="fm-fr-field fm-fr-full"><span>${t('Into this panel')}</span><select class="fm-fr-in" data-f="cut"><option value="cut">${t('Cut')}</option><option value="dissolve">${t('Dissolve')}</option><option value="wipe">${t('Wipe')}</option></select></label>
<div class="fm-bd-row"><span class="fm-bd-k">${t('Scene')}</span><button class="fm-fr-txt fm-bd-scene" type="button" data-act="scene"></button><span class="fm-bd-val" data-v="noscene">${t('Make Scenes links each panel to its scene.')}</span></div>
<div class="fm-bd-row">
<button class="fm-fr-txt" type="button" data-act="ref" aria-pressed="false">${t('Use as Reference')}</button>
<label class="fm-bd-size" data-v="refop"><span>${t('Opacity')}</span><input data-f="refop" type="range" min="0.1" max="1" step="0.05"></label>
</div>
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
    this.color = swatchInPlace(q<HTMLInputElement>(this.root, '.fm-bd-swatch input[data-swatch]')).input;
    this.size = q<HTMLInputElement>(this.root, '[data-f="size"]');
    this.smoothIn = q<HTMLInputElement>(this.root, '[data-f="smooth"]');
    this.steadyIn = q<HTMLSelectElement>(this.root, '[data-f="steady"]');
    this.sidesIn = q<HTMLInputElement>(this.root, '[data-f="sides"]');
    this.pointsIn = q<HTMLInputElement>(this.root, '[data-f="points"]');
    this.color.value = this.prefs.color;
    this.smoothIn.value = String(this.prefs.smooth);
    this.steadyIn.value = this.prefs.steady;
    this.sidesIn.value = String(this.prefs.sides);
    this.pointsIn.value = String(this.prefs.points);
    for (const inp of [this.color, this.size, this.smoothIn, this.steadyIn, this.sidesIn, this.pointsIn]) inp.addEventListener('change', () => this.savePrefs());
    this.strip = q(this.root, '.fm-bd-strip');
    this.clips = q(this.root, '.fm-bd-clips');
    this.ins = q(this.root, '.fm-bd-ins');
    this.camKind = q<HTMLSelectElement>(this.root, '.fm-bd-camkind');
    this.trim = q<HTMLInputElement>(this.root, '[data-f="trim"]');
    this.vol = q<HTMLInputElement>(this.root, '[data-f="vol"]');
    this.cut = q<HTMLSelectElement>(this.root, '[data-f="cut"]');
    this.refOp = q<HTMLInputElement>(this.root, '[data-f="refop"]');
    for (const ev of ['movie', 'projects'] as const) engine.on(ev, () => this.schedule());
    new ResizeObserver(() => this.paintPad()).observe(this.pad);
    new ResizeObserver(() => this.schedule()).observe(this.strip);
    onBoardImage(() => this.schedule());
    this.markTool();

    this.cards.addEventListener('dblclick', (e) => {
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-panel]')?.dataset.panel;
      if (id && !(e.target as HTMLElement).closest('[data-act]')) { this.pick(id); this.setFocus(true); }
    });
    this.root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.focused && !(e.target as HTMLElement).closest('input, textarea, select')) { this.setFocus(false); e.stopPropagation(); }
    });
    q(this.root, '.fm-bd-seg').addEventListener('click', (e) => {
      const tool = (e.target as HTMLElement).closest<HTMLElement>('[data-tool]')?.dataset.tool as BoardTool | undefined;
      if (tool && BOARD_TOOLS.includes(tool)) { this.tool = tool; this.markTool(); this.savePrefs(); }
    });
    this.cards.addEventListener('contextmenu', (e) => {
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-panel]')?.dataset.panel;
      if (!id || !this.onMenu) return;
      e.preventDefault();
      // a right-click outside the pick picks that panel alone; inside it keeps the pick, so the menu works on all of them
      if (!this.pickedIds().includes(id)) { this.chosen.clear(); this.pick(id); }
      this.onMenu(e.clientX, e.clientY);
    });
    q(this.root, '.fm-bd-head').addEventListener('click', (e) => {
      const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
      if (act === 'focus' || act === 'back') this.setFocus(act === 'focus');
    });
    this.form().addEventListener('click', (e) => {
      const act = (e.target as HTMLElement).closest<HTMLElement>('.fm-bd-row [data-act]')?.dataset.act;
      if (act) this.onAct?.(act);
    });
    const sound = (): void => {
      const id = this.current, p = this.panel(), tr = Number(this.trim.value), v = Number(this.vol.value);
      if (id && p?.sound) this.engine.run('Panel Sound', (m) => setPanelSound(m, id, { ...p.sound!, trim: Number.isFinite(tr) ? tr : p.sound!.trim, volume: Number.isFinite(v) ? v : p.sound!.volume }), `board-sound:${id}`);
    };
    this.trim.addEventListener('change', sound);
    this.vol.addEventListener('input', sound);
    this.vol.addEventListener('change', () => this.engine.endGesture());
    this.cut.addEventListener('change', () => {
      const id = this.current, v = this.cut.value;
      if (id) this.engine.run('Panel Transition', (m) => setPanelCut(m, id, v === 'dissolve' || v === 'wipe' ? v as BoardCut : null));
    });
    this.refOp.addEventListener('input', () => {
      const ref = this.engine.movie?.board?.ref, v = Number(this.refOp.value);
      if (ref && Number.isFinite(v)) this.engine.run('Reference Opacity', (m) => setBoardRef(m, ref.panel, v), 'board-refop');
    });
    this.refOp.addEventListener('change', () => this.engine.endGesture());
    this.clips.addEventListener('pointerdown', (e) => this.clipDown(e));
    this.clips.addEventListener('pointermove', (e) => this.clipMove(e));
    this.clips.addEventListener('pointerup', (e) => this.clipUp(e));
    this.clips.addEventListener('pointercancel', () => this.clipCancel());
    this.clips.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-cut]');
      const id = b?.closest<HTMLElement>('[data-panel]')?.dataset.panel;
      const p = id ? boardOf(this.engine.movie as Movie).panels.find((x) => x.id === id) : undefined;
      if (!id || !p) return;
      const next: BoardCut | null = !p.cut ? 'dissolve' : p.cut === 'dissolve' ? 'wipe' : null;
      this.engine.run('Panel Transition', (m) => setPanelCut(m, id, next));
    });
    for (const zone of [this.cards, this.pad]) {
      zone.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); e.stopPropagation(); } });
      zone.addEventListener('drop', (e) => {
        const files = [...(e.dataTransfer?.files ?? [])];
        if (!files.length) return;
        e.preventDefault(); e.stopPropagation();
        const card = (e.target as HTMLElement).closest<HTMLElement>('[data-panel]')?.dataset.panel;
        this.onFiles?.(files, zone === this.pad ? this.current : card ?? null);
      });
    }

    this.cards.addEventListener('click', (e) => {
      const card = (e.target as HTMLElement).closest<HTMLElement>('[data-panel]');
      if (!card?.dataset.panel) return;
      const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
      const id = card.dataset.panel;
      if (act === 'earlier' || act === 'later' || act === 'delete') { this.chosen.clear(); this.current = id; this.onAct?.(act); return; }
      this.choose(id, isMac ? e.metaKey : e.ctrlKey, e.shiftKey);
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
    this.pad.addEventListener('pointercancel', () => { this.live = null; this.cam = null; this.shape = null; if (this.erasing) { this.erasing = null; this.engine.endGesture(); } this.paintPad(); });
  }

  /** Runs the card and pad buttons (move, delete, undo stroke, clear, picture, sound, directions, scene, reference) on the current panel. */
  onAct: ((act: string) => void) | null = null;
  /** Files dropped on a card or the pad (`panel`), or on the board's free space (null). */
  onFiles: ((files: File[], panel: string | null) => void) | null = null;
  /** Thumbnails drawn while their picture was still decoding, drawn again once it is ready. */
  private readonly early = new WeakSet<HTMLCanvasElement>();

  /** A panel card's right-click menu, at client pixels. */
  onMenu: ((x: number, y: number) => void) | null = null;

  pick(id: string | null): void {
    this.current = id;
    if (!id) this.chosen.clear();
    this.schedule();
  }

  /** A card clicked: alone, with Ctrl or Cmd in or out of the pick, or with Shift every panel from the current one to it. */
  private choose(id: string, toggle: boolean, range: boolean): void {
    const ids = this.engine.movie ? boardOf(this.engine.movie).panels.map((p) => p.id) : [];
    if (range && this.current && ids.includes(this.current)) {
      const a = ids.indexOf(this.current), b = ids.indexOf(id);
      this.chosen.clear();
      for (const x of ids.slice(Math.min(a, b), Math.max(a, b) + 1)) this.chosen.add(x);
    } else if (toggle) {
      if (!this.chosen.size && this.current) this.chosen.add(this.current);
      if (this.chosen.has(id) && this.chosen.size > 1) {
        this.chosen.delete(id);
        if (this.current === id) id = ids.find((x) => this.chosen.has(x)) ?? id;
      } else this.chosen.add(id);
    } else this.chosen.clear();
    this.pick(id);
  }

  /** The picked panels in board order: the Ctrl or Shift pick, else the current panel. */
  pickedIds(): string[] {
    const m = this.engine.movie;
    if (!m) return [];
    const ids = boardOf(m).panels.map((p) => p.id);
    if (this.chosen.size > 1) return ids.filter((x) => this.chosen.has(x));
    return this.current && ids.includes(this.current) ? [this.current] : [];
  }

  /** Picks several panels at once (the copies a duplicate made), the first of them current. */
  pickMany(ids: string[]): void {
    this.chosen.clear();
    if (ids.length > 1) for (const x of ids) this.chosen.add(x);
    this.pick(ids[0] ?? null);
  }

  private savePrefs(): void {
    const p = this.prefs;
    p.tool = this.tool;
    p.color = this.color.value;
    const n = (inp: HTMLInputElement, d: number): number => { const v = Number(inp.value); return Number.isFinite(v) ? v : d; };
    p.size[this.tool] = Math.max(1, Math.min(10, Math.round(n(this.size, 3))));
    p.smooth = Math.max(0, Math.min(100, Math.round(n(this.smoothIn, 45))));
    if (isSteadyMode(this.steadyIn.value)) p.steady = this.steadyIn.value;
    p.sides = Math.max(3, Math.min(64, Math.round(n(this.sidesIn, 6))));
    p.points = Math.max(3, Math.min(64, Math.round(n(this.pointsIn, 5))));
    try { localStorage.setItem(TOOLS_KEY, JSON.stringify(p)); } catch { /* this visit only */ }
  }

  /** The large drawing layout: the pad over the whole board, the cards and the timeline put away. */
  setFocus(on: boolean): void {
    if (on && !this.panel()) return;
    if (this.focused === on) return;
    this.focused = on;
    this.root.classList.toggle('is-focus', on);
    if (on) (this.root.querySelector<HTMLElement>('.fm-bd-back'))?.focus({ preventScroll: true });
    this.paintPad();
  }

  get focusOn(): boolean { return this.focused; }

  private form(): HTMLElement { return q(this.edit, '.fm-bd-form'); }

  private markTool(): void {
    for (const b of this.root.querySelectorAll<HTMLElement>('.fm-bd-seg [data-tool]')) {
      const on = b.dataset.tool === this.tool;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', String(on));
    }
    setHidden(this.camKind, this.tool !== 'camera');
    // each tool shows its own options: the pen its steadying, the polygon its sides, the star its points
    const opt = (name: string, on: boolean): void => setHidden(q(this.root, `.fm-bd-tools [data-opt="${name}"]`), !on);
    opt('size', this.tool !== 'camera');
    opt('smooth', this.tool === 'pen');
    opt('steady', this.tool === 'pen');
    opt('sides', this.tool === 'polygon');
    opt('points', this.tool === 'star');
    const size = String(this.prefs.size[this.tool] ?? 3);
    if (this.size.value !== size) this.size.value = size;
    if (this.pad.dataset.tool !== this.tool) this.pad.dataset.tool = this.tool;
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
    e.preventDefault();
    if (this.tool === 'camera') { this.cam = { x1: x, y1: y, x2: x, y2: y }; return; }
    if (this.tool === 'eraser') { this.erasing = `board-erase:${uid('g')}`; this.eraseAt(x, y); return; }
    if (isShape(this.tool)) { this.shape = { kind: this.tool, from: [x, y], to: [x, y], shift: e.shiftKey, alt: e.altKey }; return; }
    this.steadyAt = { x, y };
    this.live = [x, y, e.pointerType === 'pen' ? e.pressure || 0.5 : 1];
  }

  /** Movie pixels per screen pixel on the pad. */
  private padPx(): number {
    const m = this.engine.movie;
    return m ? m.width / Math.max(1, this.pad.getBoundingClientRect().width) : 1;
  }

  /** Line width in movie pixels for a size of 1 to 10, as the pen has always drawn. */
  private lineWidth(m: Movie): number { return (Math.max(m.width, m.height) / 640) * Number(this.size.value); }

  private eraseAt(x: number, y: number): void {
    const id = this.current, m = this.engine.movie, tag = this.erasing;
    if (!id || !m || !tag) return;
    const r = (Math.max(m.width, m.height) / 640) * Number(this.size.value) * 2;
    this.engine.run('Erase Strokes', (mm) => eraseSketch(mm, id, x, y, r) ?? mm, tag);
  }

  private moveTo(e: PointerEvent): void {
    if (this.cam) { const [x, y] = this.toMovie(e); this.cam.x2 = x; this.cam.y2 = y; this.paintPad(); return; }
    if (this.erasing) { const [x, y] = this.toMovie(e); this.eraseAt(x, y); return; }
    if (this.shape) { const [x, y] = this.toMovie(e); this.shape.to = [x, y]; this.shape.shift = e.shiftKey; this.shape.alt = e.altKey; this.paintPad(); return; }
    if (!this.live) return;
    // every sample the pointer gave since the last event, each steadied after the pen by the Smooth strength
    const px = this.padPx(), strength = Number(this.smoothIn.value) / 100, mode = isSteadyMode(this.steadyIn.value) ? this.steadyIn.value : 'smooth';
    const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
    for (const ev of events.length ? events : [e]) {
      const [x, y] = this.toMovie(ev);
      steadyStep(this.steadyAt, x, y, strength, mode, px);
      const n = this.live.length;
      if (Math.hypot(this.steadyAt.x - this.live[n - 3], this.steadyAt.y - this.live[n - 2]) < 0.75 * px) continue;
      this.live.push(Math.round(this.steadyAt.x * 10) / 10, Math.round(this.steadyAt.y * 10) / 10, ev.pointerType === 'pen' ? ev.pressure || 0.5 : 1);
    }
    this.paintPad();
  }

  private up(): void {
    if (this.erasing) { this.erasing = null; this.engine.endGesture(); return; }
    const cam = this.cam, cid = this.current, mv = this.engine.movie;
    if (cam) {
      this.cam = null;
      const kind = this.camKind.value as BoardCamKind;
      if (cid && mv && Math.hypot(cam.x2 - cam.x1, cam.y2 - cam.y1) > mv.width / 80) this.engine.run('Camera Direction', (m) => addCam(m, cid, { kind, ...cam }));
      else this.paintPad();
      return;
    }
    const sh = this.shape;
    if (sh) {
      this.shape = null;
      if (!cid || !mv || Math.hypot(sh.to[0] - sh.from[0], sh.to[1] - sh.from[1]) < 3 * this.padPx()) { this.paintPad(); return; }
      const d: PathData = sketchShape(sh.kind, sh.from, sh.to, sh.shift, sh.alt, this.shapeOpts()).map((sp) => ({ closed: sp.closed, pts: sp.pts.map((a) => ({ x: r2(a.x), y: r2(a.y), ix: r2(a.ix), iy: r2(a.iy), ox: r2(a.ox), oy: r2(a.oy), ...(a.smooth ? { smooth: true } : {}) })) }));
      const path: PathNode = { id: uid('vn'), kind: 'path', d, rule: 'nonzero', opacity: 1, blend: 'normal', ap: { items: [strokeItem(paintOf(this.color.value), Math.round(this.lineWidth(mv) * 100) / 100, { cap: 'round', join: 'round' })], effects: [] } };
      const label = SHAPE_TOOLS.find(([k]) => k === sh.kind)?.[2].split(':')[0] ?? 'Shape';
      this.engine.run(label, (mm) => addSketchItem(mm, cid, path));
      return;
    }
    const pts = this.live, id = this.current, m = this.engine.movie;
    this.live = null;
    if (!pts || !id || !m || pts.length < 6) { this.paintPad(); return; }
    const size = this.lineWidth(m), px = this.padPx();
    // fewer samples where the line runs straight and steady, as the Vector Brush keeps when the pen lifts
    const done = finishStroke(pts, size, Math.max(0.35 * px, size * 0.04), false);
    const stroke = makeVStroke({ pts: done.pts.map((v) => Math.round(v * 100) / 100), size }, { id: uid('vn'), opacity: 1, blend: 'normal', ap: { items: [fillItem(paintOf(this.color.value))], effects: [] } }, null);
    this.engine.run('Sketch', (mm) => addSketchItem(mm, id, stroke));
  }

  /** The shape tools' options: the polygon's sides and the star's points. */
  private shapeOpts(): { sides: number; points: number; inner: number; radius: number } {
    const n = (inp: HTMLInputElement, d: number): number => { const v = Math.round(Number(inp.value)); return Number.isFinite(v) ? Math.max(3, Math.min(64, v)) : d; };
    return { sides: n(this.sidesIn, 6), points: n(this.pointsIn, 5), inner: 0.5, radius: 0 };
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
    drawPanel(ctx, p, m, 0, 0, w, boardImage(this.engine.assets, p.image));
    const cams: BoardCam[] = this.cam ? [...(p.camera ?? []), { id: '', kind: this.camKind.value as BoardCamKind, ...this.cam }] : p.camera ?? [];
    drawCams(ctx, cams, m, 0, 0, w);
    if (this.live && this.live.length >= 6) {
      const s = w / m.width;
      ctx.strokeStyle = this.color.value;
      ctx.lineWidth = Math.max(1, (Math.max(m.width, m.height) / 640) * Number(this.size.value) * s);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < this.live.length; i += 3) { const x = this.live[i] * s, y = this.live[i + 1] * s; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.stroke();
    }
    const sh = this.shape;
    if (sh) {
      // the shape as it will be drawn, in the pen's color and width
      const shp = sketchShape(sh.kind, sh.from, sh.to, sh.shift, sh.alt, this.shapeOpts());
      const s = w / m.width;
      ctx.save();
      ctx.scale(s, s);
      ctx.strokeStyle = this.color.value;
      ctx.lineWidth = Math.max(1 / s, this.lineWidth(m));
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.stroke(cachedPath(shp));
      ctx.restore();
    }
  }

  private patch(): void {
    const m = this.engine.movie;
    if (!m) return;
    const b = boardOf(m);
    const { starts, total } = panelStarts(b);
    setText(q(this.root, '.fm-bd-sum'), b.panels.length ? `${b.panels.length === 1 ? t('1 panel') : t('{n} panels').replace('{n}', String(b.panels.length))} · ${seconds(total, m.fps)}` : '');
    setText(q(this.root, '.fm-bd-music'), b.sound ? m.assets[b.sound.asset]?.name ?? t('Board Sound') : t('Board Sound'));
    const ar = `${m.width} / ${m.height}`;
    if (this.root.style.getPropertyValue('--bd-ar') !== ar) { this.root.style.setProperty('--bd-ar', ar); this.root.style.setProperty('--bd-k', String(m.width / m.height)); }
    if (this.current && !b.panels.some((p) => p.id === this.current)) this.current = null;
    for (const id of this.chosen) if (!b.panels.some((p) => p.id === id)) this.chosen.delete(id);
    if (this.focused && !this.current) this.setFocus(false);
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
<span class="fm-bd-tag" data-tag="sound" title="${t('Sound')}">${icon('audio', 12)}</span><span class="fm-bd-tag" data-tag="scene" title="${t('Scene')}">${icon('link', 12)}</span>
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
      card.classList.toggle('is-picked', this.chosen.size > 1 && this.chosen.has(p.id));
      setHidden(q(card, '[data-tag="sound"]'), !p.sound);
      setHidden(q(card, '[data-tag="scene"]'), !p.scene || !(m.scenes ?? []).some((s) => s.id === p.scene));
      const cv = q<HTMLCanvasElement>(card, '.fm-bd-thumb');
      if (this.drawn.get(cv) !== p || (this.early.has(cv) && boardImageSettled(p.image))) {
        const w = 320, h = Math.round((w * m.height) / m.width);
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
        const ctx = cv.getContext('2d') as CanvasRenderingContext2D;
        drawPanel(ctx, p, m, 0, 0, w, boardImage(this.engine.assets, p.image));
        drawCams(ctx, p.camera, m, 0, 0, w);
        this.drawn.set(cv, p);
        if (boardImageSettled(p.image)) this.early.delete(cv); else this.early.add(cv);
      }
    });
    for (const [id, card] of this.byId) if (!seen.has(id)) { card.remove(); this.byId.delete(id); }
    this.patchStrip(m, b.panels, starts, total);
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
      const put = (input: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, v: string): void => { if (document.activeElement !== input && input.value !== v) input.value = v; };
      put(this.note, p.note);
      put(this.dialogue, p.dialogue);
      put(this.length, String(Math.round((p.frames / m.fps) * 10) / 10));
      setText(q(this.edit, '[data-v="image"]'), p.image ? m.assets[p.image]?.name ?? t('Picture') : t('None'));
      setHidden(q(this.edit, '[data-act="image-off"]'), !p.image);
      setText(q(this.edit, '[data-v="sound"]'), p.sound ? m.assets[p.sound.asset]?.name ?? t('Sound') : t('None'));
      setHidden(q(this.edit, '[data-act="sound-off"]'), !p.sound);
      setHidden(q(this.edit, '.fm-bd-snd'), !p.sound);
      if (p.sound) { put(this.trim, String(Math.round(p.sound.trim * 100) / 100)); put(this.vol, String(p.sound.volume)); }
      put(this.cut, p.cut ?? 'cut');
      this.cut.disabled = n === 1;
      const scene = p.scene ? (m.scenes ?? []).find((s) => s.id === p.scene) : undefined;
      const sceneBtn = q(this.edit, '[data-act="scene"]');
      setHidden(sceneBtn, !scene);
      if (scene) setText(sceneBtn, scene.name);
      setHidden(q(this.edit, '[data-v="noscene"]'), !!scene);
      const isRef = b.ref?.panel === p.id;
      const refBtn = q(this.edit, '[data-act="ref"]');
      if (refBtn.getAttribute('aria-pressed') !== String(isRef)) refBtn.setAttribute('aria-pressed', String(isRef));
      refBtn.classList.toggle('is-on', isRef);
      setHidden(q(this.edit, '[data-v="refop"]'), !isRef);
      if (isRef && b.ref) put(this.refOp, String(b.ref.opacity));
      setHidden(q(this.edit, '[data-act="cam-undo"]'), !p.camera?.length);
      setHidden(q(this.edit, '[data-act="cam-clear"]'), !p.camera?.length);
      this.paintPad();
    }
  }

  /** The board timeline: one clip per panel as wide as its length, kept by panel id, with the way into it at its start. */
  private patchStrip(m: Movie, panels: readonly BoardPanel[], starts: number[], total: number): void {
    const room = Math.max(1, this.strip.clientWidth - 16);
    const ppf = Math.min(6, room / Math.max(1, total));
    const seen = new Set<string>();
    let prev: HTMLElement | null = null;
    panels.forEach((p, i) => {
      seen.add(p.id);
      let clip = this.clipById.get(p.id);
      if (!clip) {
        clip = el(`<div class="fm-bd-clip" data-panel="${p.id}"><button class="fm-bd-cut" type="button" data-cut></button><span class="fm-bd-cn"></span><span class="fm-bd-cl"></span><span class="fm-bd-edge" data-edge title="${t('Drag to change the length')}"></span></div>`);
        this.clipById.set(p.id, clip);
      }
      const want: ChildNode | null = prev ? prev.nextSibling : this.clips.firstChild;
      if (want !== clip) this.clips.insertBefore(clip, want);
      prev = clip;
      const drag = this.clipDrag?.id === p.id && this.clipDrag.mode === 'edge';
      const w = `${Math.max(18, Math.round((drag ? this.clipDrag!.frames : p.frames) * ppf))}px`;
      if (clip.style.width !== w) clip.style.width = w;
      setText(q(clip, '.fm-bd-cn'), String(i + 1));
      setText(q(clip, '.fm-bd-cl'), seconds(drag ? this.clipDrag!.frames : p.frames, m.fps));
      clip.classList.toggle('is-on', p.id === this.current);
      const cutBtn = q<HTMLButtonElement>(clip, '[data-cut]');
      setHidden(cutBtn, i === 0);
      const kind = p.cut ?? 'cut';
      if (cutBtn.dataset.cut !== kind) {
        cutBtn.dataset.cut = kind;
        const label = kind === 'dissolve' ? t('Dissolve') : kind === 'wipe' ? t('Wipe') : t('Cut');
        cutBtn.title = `${t('Into this panel')}: ${label}`;
        cutBtn.setAttribute('aria-label', cutBtn.title);
        setText(cutBtn, kind === 'dissolve' ? 'D' : kind === 'wipe' ? 'W' : '|');
      }
      clip.dataset.start = String(starts[i]);
    });
    for (const [id, clip] of this.clipById) if (!seen.has(id)) { clip.remove(); this.clipById.delete(id); }
    setHidden(this.strip, !panels.length);
  }

  private clipDown(e: PointerEvent): void {
    const clip = (e.target as HTMLElement).closest<HTMLElement>('[data-panel]');
    const m = this.engine.movie;
    if (!clip?.dataset.panel || !m || e.button !== 0 || (e.target as HTMLElement).closest('[data-cut]')) return;
    const p = boardOf(m).panels.find((x) => x.id === clip.dataset.panel);
    if (!p) return;
    const { total } = panelStarts(boardOf(m));
    const ppf = Math.min(6, Math.max(1, this.strip.clientWidth - 16) / Math.max(1, total));
    const edge = !!(e.target as HTMLElement).closest('[data-edge]');
    try { this.clips.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer has no capture */ }
    this.clipDrag = { id: p.id, mode: edge ? 'edge' : 'move', x0: e.clientX, w0: clip.getBoundingClientRect().width, moved: false, to: -1, frames: p.frames, ppf };
    e.preventDefault();
  }

  private clipMove(e: PointerEvent): void {
    const d = this.clipDrag, m = this.engine.movie;
    if (!d || !m) return;
    const dx = e.clientX - d.x0;
    if (!d.moved && Math.abs(dx) < 4) return;
    d.moved = true;
    const clip = this.clipById.get(d.id);
    if (!clip) return;
    if (d.mode === 'edge') {
      const step = e.shiftKey ? m.fps : 1;
      d.frames = Math.max(1, Math.round(((d.w0 + dx) / d.ppf) / step) * step);
      const w = `${Math.max(18, Math.round(d.frames * d.ppf))}px`;
      if (clip.style.width !== w) clip.style.width = w;
      setText(q(clip, '.fm-bd-cl'), seconds(d.frames, m.fps));
      return;
    }
    clip.classList.add('is-drag');
    clip.style.transform = `translateX(${dx}px)`;
    const others = [...this.clipById.values()].filter((c) => c !== clip && c.isConnected).sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
    let to = 0;
    for (const o of others) { const r = o.getBoundingClientRect(); if (e.clientX > r.left + r.width / 2) to++; }
    d.to = to;
    const host = this.strip.getBoundingClientRect();
    const at = to < others.length ? others[to].getBoundingClientRect().left : (others.length ? others[others.length - 1].getBoundingClientRect().right : host.left);
    this.ins.style.transform = `translateX(${Math.round(at - host.left - 1)}px)`;
    setHidden(this.ins, false);
  }

  private clipUp(e: PointerEvent): void {
    const d = this.clipDrag;
    if (!d) return;
    const clip = this.clipById.get(d.id);
    this.clipCancel();
    if (!d.moved) {
      if (!(e.target as HTMLElement).closest('[data-cut]')) this.pick(d.id);
      return;
    }
    if (d.mode === 'edge') this.engine.run('Panel Length', (m) => setPanelFrames(m, d.id, d.frames));
    else if (d.to >= 0) this.engine.run('Move Panel', (m) => placePanel(m, d.id, d.to));
    if (clip) this.schedule();
  }

  private clipCancel(): void {
    const d = this.clipDrag;
    this.clipDrag = null;
    setHidden(this.ins, true);
    const clip = d ? this.clipById.get(d.id) : undefined;
    if (clip) { clip.classList.remove('is-drag'); clip.style.transform = ''; }
    this.schedule();
  }
}
