import type { Engine } from '../engine/engine';
import type { View } from '../engine/render';
import { animate } from '../engine/keys';
import { srcFrame } from '../engine/retime';
import { apply, invert, mul, topMatrix, viewMat, worldMatrix, type Mat } from '../engine/transform';
import { uid } from '../engine/model';
import {
  addFill, addStroke, bendStroke, colorItems, combine, editFrame, fillBounds, insertDrawing, moveItems, removeItems, strokeBounds,
  strokeNodes, vecIndexAt, vecStarts, withDoc, type AreaOp,
} from '../engine/vector';
import type { VecAnchor, VecFill, VecFrame, VecGradient, VecPath, VecRef, VecStroke } from '../engine/vector-types';
import { hasObjLayers, objOf, objState, onLayer } from '../engine/vector-objects';
import { vecObjects } from './vector-objects-state';
import { drawVectorFrame, pathOf } from '../engine/vector-draw';
import { BRUSH_PRESETS, centreRing, finishStroke, strokeRings } from '../engine/vector-brush';
import { SNAP_LEVELS, SNAP_REACH, isSnapLevel, snapOnFrame, type SnapLevel } from '../engine/vector-snap';
import { ringsToD } from '../engine/vector-path';
import { blendShapes, clipShapes, mergeShapes, restack, splitStroke, weldStrokes } from '../engine/vector-shape-ops';
import type { Content, Track } from '../engine/types';
import { fillAllIn, fillAt } from './vector-fill';
import { eraseFrame, gapLine, type EraseMode } from '../engine/vector-erase';
import { onionPlan, reverseDrawings, setHold } from '../engine/vector-fbf';
import { insertInbetweens, type TweenEase } from '../engine/vector-tween';
import { SkinCache } from './vector-skin-cache';
import { VecWorkspace } from './vector-workspace';
import { directMerged } from './workflow-prefs';
import { affineAbout, bendWidth, copyItems, lassoPick, pasteItems, scaleWidth, smoothStrokes, transformItems, widthReady, type Affine, type VecClip } from '../engine/vector-xform';

/** What Copy or Cut last kept from a drawing; Paste lays it into whichever drawing is open. */
let vecClip: VecClip | null = null;
import { PATH_TOOLS, PathTools, type PathTool } from './vector-path-tools';
import { MAGNET_MAX, MAGNET_MIN, MagnetTool } from './vector-magnet';
import { addPath, drawPaths, newPath, pathBox, pathsOf, tracePath, updatePath } from '../engine/vector-paths';
import { fillToPaths, reversePts, strokeToPath } from '../engine/vector-path-ops';
import { alignMoves, offsetPts, type AlignHow } from '../engine/vector-arrange';
import { keyAt, pathAt, removeKey, sortedKeys, writePoints } from '../engine/vector-path-keys';
import { el, q, setClass, setHidden, setText, setValue } from './dom';
import { tf } from './i18n-fill';
import { t } from './i18n';
import { icon } from './icons';
import { toast } from './toast';
import { roundCorners, shapeFromDrag, type ShapeKind, type ShapeOpts } from '../engine/vector-shapes';
import type { VectorDoc } from '../engine/vector-types';
import {
  PALETTE_KIND, colorChannels, colorKeyed, deleteStyle, dropColorKeys, duplicateStyle, ensurePalette, hexRgb, linkItems, paletteAt, patchStyle,
  refsUsing, styleMap,
} from '../engine/vector-palette';
import { styleKind } from '../engine/vector-style-kinds';
import { fillBox, gradInBox, strokeGeo, type Box } from '../engine/vector-style-draw';
import { artOf } from '../engine/vector-style-stamps';
import { isSteadyMode, steadyStep } from '../engine/steady';
import { pathBoxOf } from '../engine/vector-paths';
import { laneOf as keyLaneOf } from '../engine/keys';
import * as keyOps from '../engine/key-ops';
import { updateAny } from '../engine/group-inner-ops';
import { findContent } from '../engine/transform';
import { tn } from './i18n';
import { promptName } from './dialogs';
import { Popover, popRow } from './popover';
import { PalettePanel, type PaletteHost } from './vector-palette-panel';
import { StylePanel } from './vector-style-panel';
import { ObjectsPanel } from './vector-objects-panel';
import { GradStops } from './vector-grad-editor';
import { swatchInPlace } from './colour';

export type VecTool = 'brush' | 'eraser' | 'select' | 'points' | 'magnet' | 'width' | 'fill' | 'gap' | 'eyedropper' | ShapeKind | PathTool;
const SHAPE_TOOLS = new Set<string>(['rect', 'ellipse', 'polygon', 'star', 'line']);

/** Nothing drawn in any of the block's drawings. */
const isBlank = (c: Content): boolean => !c.vec || c.vec.frames.every((f) => !f.strokes.length && !f.fills.length && !(f.paths?.length));
export type ShapeOp = AreaOp | 'clip' | 'merge' | 'blend' | 'weld' | 'split' | 'raise' | 'lower';

export interface VectorEditorHooks {
  view(): View | null;
  /** The pointer in Stage pixels. */
  point(e: { clientX: number; clientY: number }): [number, number];
}

const TOOLS: Array<[VecTool, string, string, string]> = [
  ['brush', 'tBrush', 'Vector Brush', 'B'],
  ['eraser', 'tEraser', 'Eraser', 'E'],
  ['select', 'selectStrokes', 'Select Strokes', 'V'],
  ['points', 'tDirectSelect', 'Edit Points', 'A'],
  ['magnet', 'vMagnet', 'Magnet: drag to pull every point inside the circle, most at the centre and none at the edge', 'T'],
  ['width', 'vWidth', 'Line Width: drag along a line up to widen it there, down to narrow it', 'W'],
  ['fill', 'tBucket', 'Fill: click an area, Shift-drag a lasso to fill every closed area in it', 'K'],
  ['gap', 'vGap', 'Close Gap: an invisible line across an opening, so Fill can close it', 'G'],
  ['pen', 'tPen', 'Pen', 'P'],
  ['curve', 'tCurvaturePen', 'Curvature', 'U'],
  ['direct', 'directSelectTool', 'Direct Selection: points, handles and the lines between them', 'D'],
  ['addpt', 'add', 'Add Point', '='],
  ['delpt', 'remove', 'Delete Point', '-'],
  ['convert', 'tConvertPoint', 'Convert Point', 'X'],
  ['pencil', 'tPencil', 'Pencil: a freehand path', 'N'],
  ['smooth', 'vSmooth', 'Smooth Path', 'M'],
  ['join', 'vJoin', 'Join: two ends into one path', 'J'],
  ['scissors', 'unlink', 'Scissors: cut a path', 'C'],
  ['knife', 'vKnife', 'Knife: cut across paths', 'Y'],
  ['patherase', 'tMagicEraser', 'Path Eraser', 'R'],
  ['rect', 'shRect', 'Rectangle: drag a box (Shift square, Alt from the centre)', 'S'],
  ['ellipse', 'shEllipse', 'Ellipse: drag a box (Shift circle, Alt from the centre)', 'O'],
  ['polygon', 'shPolygon', 'Polygon: drag from the centre (Shift upright)', ''],
  ['star', 'shStar', 'Star: drag from the centre (Shift upright)', ''],
  ['line', 'shLine', 'Line: drag its two ends (Shift in 45 degree steps)', '\\'],
  ['eyedropper', 'tEyedropper', 'Eyedropper: takes the colors and style of what you click', 'I'],
];
const arrIc = (body: string): string => `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">${body}</svg>`;
/** Align, Distribute and the quarter turns, as in FormPath's Align panel: a line where the items meet, the items as bars. */
const ARRANGE: Array<[string, string, string]> = [
  ['al-left', 'Align left edges', arrIc('<path d="M2.5 2v12"/><rect x="4.5" y="4" width="8" height="3" rx=".5"/><rect x="4.5" y="9" width="5" height="3" rx=".5"/>')],
  ['al-hcenter', 'Align centers across', arrIc('<path d="M8 2v12"/><rect x="3.5" y="4" width="9" height="3" rx=".5"/><rect x="5" y="9" width="6" height="3" rx=".5"/>')],
  ['al-right', 'Align right edges', arrIc('<path d="M13.5 2v12"/><rect x="3.5" y="4" width="8" height="3" rx=".5"/><rect x="6.5" y="9" width="5" height="3" rx=".5"/>')],
  ['al-top', 'Align top edges', arrIc('<path d="M2 2.5h12"/><rect x="4" y="4.5" width="3" height="8" rx=".5"/><rect x="9" y="4.5" width="3" height="5" rx=".5"/>')],
  ['al-vcenter', 'Align middles', arrIc('<path d="M2 8h12"/><rect x="4" y="3.5" width="3" height="9" rx=".5"/><rect x="9" y="5" width="3" height="6" rx=".5"/>')],
  ['al-bottom', 'Align bottom edges', arrIc('<path d="M2 13.5h12"/><rect x="4" y="3.5" width="3" height="8" rx=".5"/><rect x="9" y="6.5" width="3" height="5" rx=".5"/>')],
  ['al-hspace', 'Distribute: equal gaps across (three or more)', arrIc('<path d="M2 3v10M14 3v10"/><rect x="6.5" y="5" width="3" height="6" rx=".5"/>')],
  ['al-vspace', 'Distribute: equal gaps down (three or more)', arrIc('<path d="M3 2h10M3 14h10"/><rect x="5" y="6.5" width="6" height="3" rx=".5"/>')],
  ['rotl', 'Turn 90 degrees left', arrIc('<path d="M5 3.5H3.5V5M3.8 4.2A5 5 0 1 1 3 8"/>')],
  ['rotr', 'Turn 90 degrees right', arrIc('<path d="M11 3.5h1.5V5M12.2 4.2A5 5 0 1 0 13 8"/>')],
];
const OPS: Array<[AreaOp, string]> = [['union', 'Add'], ['subtract', 'Subtract'], ['intersect', 'Intersect'], ['exclude', 'Exclude']];
const GAPS: Array<[number, string]> = [[0, 'No gap'], [3, 'Small gaps'], [8, 'Medium gaps'], [16, 'Large gaps']];

const BRUSH_KEY = 'formmorpheus.vector.brush';

type Drag =
  /** `straight`: Shift was held, the line runs from the press to the pen. `mouse`: no pressure, so speed thins the line; `vt`, `vp` are the last time and the eased speed pressure. */
  | { kind: 'stroke'; pts: number[]; sx: number; sy: number; pointer: number; straight: boolean; mouse: boolean; vt: number; vp: number }
  | { kind: 'erase'; hits: Set<string>; pointer: number; at: [number, number] }
  /** The area eraser's trail (x, y pairs), cut on release. */
  | { kind: 'cut'; trail: number[]; pointer: number }
  /** A Close Gap line being drawn, and a Fill lasso. */
  | { kind: 'gap'; from: [number, number]; to: [number, number]; pointer: number }
  /** A shape tool's drag: Shift and Alt are read as it moves. */
  | { kind: 'shape'; shape: ShapeKind; from: [number, number]; to: [number, number]; shift: boolean; alt: boolean; pointer: number }
  | { kind: 'lasso'; pts: number[]; pointer: number }
  /** A lasso pick, a drag of the transform box (handle 0 to 7 scales, 8 turns) from the drawing as it was, and the width tool. */
  | { kind: 'lassoPick'; pts: number[]; pointer: number; add: boolean }
  | { kind: 'xform'; handle: number; box: { x: number; y: number; w: number; h: number }; orig: VecFrame; refs: VecRef[]; from: [number, number]; pointer: number }
  | { kind: 'width'; stroke: VecStroke; at: number; from: [number, number]; reach: number; pointer: number }
  | { kind: 'move'; from: [number, number]; moved: [number, number]; pointer: number }
  | { kind: 'marquee'; from: [number, number]; to: [number, number]; pointer: number; add: boolean }
  | { kind: 'bend'; stroke: VecStroke; at: number; reach: number; from: [number, number]; pointer: number }
  /** A gradient handle on the Stage: the start or centre (`a`), the end or radius (`b`), a radial one's focus (`f`). */
  | { kind: 'grad'; which: 'a' | 'b' | 'f'; target: GradTarget; pointer: number; merge: string; off: [number, number] };

/** The gradient the on-Stage handles edit: a palette style's (in fractions of the item's box) or a path's own. */
type GradTarget = { mode: 'style'; n: number; grad: VecGradient; box: Box } | { mode: 'path'; id: string; grad: VecGradient; box: Box };
let gradSeq = 0;

/**
 * Edits a Vector block on the Stage: brush strokes with pressure, a stroke eraser, picking and moving strokes and
 * fills, bending a stroke by its points, filling a closed area, and the area operations. An overlay canvas over the
 * Stage shows the stroke being drawn, the onion skins and the picked items; every change is one engine step, and
 * the Stage draws the result.
 */
export class VectorEditor {
  private readonly overlay: HTMLCanvasElement;
  private readonly bar: HTMLElement;
  private readonly layout: VecWorkspace;
  private readonly colorIn: HTMLInputElement;
  private readonly fillIn: HTMLInputElement;
  private readonly sizeIn: HTMLInputElement;
  private readonly smoothIn: HTMLInputElement;
  private readonly gapIn: HTMLSelectElement;
  private readonly readout: HTMLElement;
  private readonly presetIn: HTMLSelectElement;
  private readonly steadyIn: HTMLSelectElement;
  private readonly taperIn: HTMLInputElement;
  private readonly eraseIn: HTMLSelectElement;
  /** Brush switches: draw under the other lines, close a line that ends near its start, fill a closed line. */
  private brushOpt = { behind: false, close: true, autofill: false };
  private id: string | null = null;
  private tool: VecTool = 'brush';
  private picked: VecRef[] = [];
  /** The drawing opened while empty, and the movie's revision then: Done with nothing drawn takes its Add back. */
  private fresh: { id: string; rev: number } | null = null;
  private pointsOf: string | null = null;
  private drag: Drag | null = null;
  private onion = true;
  /** The light table: the rest of the Stage washed out while drawing. */
  private light = false;
  /** The onion skins, each drawn once and copied while it does not change. */
  private readonly skinCache = new SkinCache();
  /** Flipping (Q held): the frame to come back to and the timer stepping through the drawings. */
  private flip: { home: number; timer: number; step: number } | null = null;
  /** Edits of paths that are not yet animated make their first point keys (paths with keys always key). */
  private animPts = false;
  private queued = 0;
  private viewKey = '';
  private loop = 0;
  private sizeSet = false;
  /** Pen, Curvature, Direct Selection and the point tools: they work on the drawing's editable paths. */
  readonly paths: PathTools;
  private readonly magnet: MagnetTool;
  /** The palette styles new lines and new fills link to; null paints the plain Stroke and Fill colors. */
  private lineN: number | null = null;
  private fillN: number | null = null;
  /** Each drawing's last styles, for the next visit. */
  private readonly usedStyles = new Map<string, { line: number | null; fill: number | null }>();
  private readonly palPanel: PalettePanel;
  private readonly stylePanel: StylePanel;
  private readonly objPanel: ObjectsPanel;
  /** The stops of a picked path's own gradient (a shape drawn with Linear or Radial gradient), in the Stroke panel. */
  private readonly pathStops = new GradStops((stops, live) => this.editPathStops(stops, live), () => this.engine.endGesture());
  private readonly artPop = new Popover('fm-pal-menu', 260, true);

  constructor(private readonly host: HTMLElement, private readonly engine: Engine, private readonly hooks: VectorEditorHooks) {
    this.overlay = el<HTMLCanvasElement>('<canvas class="fm-vec-overlay" hidden></canvas>');
    this.bar = el(`<div class="fm-vec-bar" role="toolbar" aria-label="${t('Vector Drawing')}" hidden>
<div class="fm-vec-row fm-vec-row1">
<div class="fm-vec-group" data-g="tools"></div>
<div class="fm-vec-swatches" role="group" aria-label="${t('Fill and Stroke')}">
<label class="fm-vec-color fm-vec-fillsw" title="${t('Fill color')}"><input data-swatch value="#5b7cfa" data-v="fill" aria-label="${t('Fill color')}"></label>
<label class="fm-vec-color fm-vec-strokesw" title="${t('Stroke color')}"><input data-swatch value="#1b1b1f" aria-label="${t('Stroke color')}"></label>
<button class="fm-vec-swap" type="button" data-act="swapcolors" title="${t('Swap Fill and Stroke')} (Shift+X)" aria-label="${t('Swap Fill and Stroke')}">${icon('swap', 12)}</button>
</div>
</div>
<div class="fm-vec-row fm-vec-row2">
<button class="fm-vec-btn fm-vec-build" type="button" data-cmd="frames-build" aria-label="${t('Build')}">${icon('character', 16)}</button>
<span class="fm-vec-current" role="status" aria-live="polite"><span class="fm-vec-current-ic" aria-hidden="true"></span><span class="fm-vec-current-name"></span></span>
<label class="fm-vec-num" title="${t('Brush size')}"><span>${t('Size')}</span><input type="range" min="1" max="120" value="8" data-v="size"></label>
<label class="fm-vec-num" title="${t('Smoothing')}"><span>${t('Smooth')}</span><input type="range" min="0" max="100" value="45" data-v="smooth"></label>
<button class="fm-vec-btn fm-vec-snap" type="button" data-act="snap" aria-pressed="true" title="${t('Snap to path points, line ends and the frame edges')} (;)" aria-label="${t('Snap')}"><svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4 2.5v5a4 4 0 0 0 8 0v-5M4 5h2.5M9.5 5H12"/></svg></button>
<select class="fm-vec-sel fm-vec-snaplvl" data-v="snaplvl" title="${t('Snap reach: how close a line end must come to join a point or another line')}" aria-label="${t('Snap reach')}">${SNAP_LEVELS.map((l) => `<option value="${l}">${t(l === 'low' ? 'Low' : l === 'medium' ? 'Medium' : 'High')}</option>`).join('')}</select>
<div class="fm-vec-sec" data-sec="tool">
<div class="fm-vec-group fm-vec-brush" data-g="brush">
<select class="fm-vec-sel" data-v="preset" title="${t('Brush preset: how the pressure thins the line and how its ends taper')}"></select>
<select class="fm-vec-sel" data-v="steady" title="${t('Steadying: Smooth eases the line after the pen, Rope lets the pen move a rope length before the line follows')}"><option value="smooth">${t('Smooth')}</option><option value="rope">${t('Rope')}</option><option value="off">${t('Off')}</option></select>
<label class="fm-vec-num" title="${t('Taper: how far each end narrows to a point')}"><span>${t('Taper')}</span><input type="range" min="0" max="50" value="15" data-v="taper"></label>
<button class="fm-vec-txt" type="button" data-opt="behind" aria-pressed="false" title="${t('Draw Behind: new lines go under the lines already drawn')}">${t('Behind')}</button>
<button class="fm-vec-txt" type="button" data-opt="close" aria-pressed="true" title="${t('Auto Close: a line that ends near where it began closes into a loop')}">${t('Auto Close')}</button>
<button class="fm-vec-txt" type="button" data-opt="autofill" aria-pressed="false" title="${t('Auto Fill: a closed loop is filled with the color')}">${t('Auto Fill')}</button>
</div>
<div class="fm-vec-group fm-vec-brush" data-g="select">
<select class="fm-vec-sel" data-v="pick" title="${t('How a drag on an empty spot picks: a box, or a lasso drawn around the items')}"><option value="box">${t('Box')}</option><option value="lasso">${t('Lasso')}</option></select>
<button class="fm-vec-txt" type="button" data-xact="fliph" title="${t('Flip the picked items left to right')}">${t('Flip H')}</button>
<button class="fm-vec-txt" type="button" data-xact="flipv" title="${t('Flip the picked items top to bottom')}">${t('Flip V')}</button>
<button class="fm-vec-txt" type="button" data-xact="smooth" title="${t('Smooth Lines: takes the wobble out of the picked lines')}">${t('Smooth Lines')}</button>
<button class="fm-vec-txt" type="button" data-xact="thicker" title="${t('Thicker: the picked lines a quarter wider')}">${t('Thicker')}</button>
<button class="fm-vec-txt" type="button" data-xact="thinner" title="${t('Thinner: the picked lines a fifth narrower')}">${t('Thinner')}</button>
</div>
<div class="fm-vec-group fm-vec-brush" data-g="erase"><select class="fm-vec-sel" data-v="erase" title="${t('What the eraser cuts')}"><option value="all">${t('Cut Everything')}</option><option value="lines">${t('Cut Lines')}</option><option value="fills">${t('Cut Fills')}</option><option value="picked">${t('Cut Picked')}</option><option value="whole">${t('Whole Lines')}</option></select></div>
<div class="fm-vec-group fm-vec-brush" data-g="shape">
<label class="fm-vec-num" data-sh="radius" title="${t('Corner radius of new rectangles, in movie pixels')}"><span>${t('Corners')}</span><input class="fm-vec-numin" type="number" min="0" max="4000" step="1" value="0" data-v="radius"></label>
<label class="fm-vec-num" data-sh="sides" title="${t('Sides of new polygons')}"><span>${t('Sides')}</span><input class="fm-vec-numin" type="number" min="3" max="64" step="1" value="6" data-v="sides"></label>
<label class="fm-vec-num" data-sh="points" title="${t('Points of new stars')}"><span>${t('Points')}</span><input class="fm-vec-numin" type="number" min="3" max="64" step="1" value="5" data-v="points"></label>
<label class="fm-vec-num" data-sh="inner" title="${t('How deep a star dips between its points')}"><span>${t('Inner')}</span><input type="range" min="10" max="95" value="50" data-v="inner"></label>
</div>
<div class="fm-vec-group fm-vec-brush" data-g="gap"><select class="fm-vec-gap" title="${t('Fill gaps')}"></select></div>
<label class="fm-vec-num" data-g="magnet" title="${t('Magnet radius in movie pixels: [ and ] or an Alt-drag on the Stage change it')}"><span>${t('Radius')}</span><input class="fm-vec-numin" type="number" min="${MAGNET_MIN}" max="${MAGNET_MAX}" step="1" value="80" data-v="magnet"></label>
<label class="fm-vec-num" data-g="falloff" title="${t('Falloff: when you move points with Direct Select, the points around them follow, less the further away they are')}"><span>${t('Falloff')}</span><input type="range" min="0" max="1500" step="10" value="0" data-v="falloff"></label>
<div class="fm-vec-group fm-vec-brush" data-g="keys"><button class="fm-vec-txt" type="button" data-act="animpts" aria-pressed="false" title="${t('Edits of paths make point keys at the Playhead (Shift+K)')}">${t('Animate Points')}</button>
<button class="fm-vec-btn" type="button" data-act="unkey" title="${t('Removes the point keys of the picked paths at the Playhead')}">${icon('remove', 16)}</button></div>
</div>
<div class="fm-vec-sec" data-sec="shapes">
<div class="fm-vec-group" data-g="ops"></div>
<button class="fm-vec-txt" type="button" data-act="topath" title="${t('Turns the picked brush strokes and fills into editable paths')}">${t('To Path')}</button>
<button class="fm-vec-btn" type="button" data-act="delete" title="${t('Delete')}">${icon('delete', 16)}</button>
</div>
<div class="fm-vec-sec" data-sec="arrange" role="group" aria-label="${t('Arrange')}">
${ARRANGE.map(([act, label, glyph]) => `<button class="fm-vec-btn" type="button" data-xact="${act}" title="${t(label)}" aria-label="${t(label)}">${glyph}</button>`).join('')}
<button class="fm-vec-txt" type="button" data-xact="round" title="${t('Round Corners: by the Corners value, or twice the Size')}">${t('Round')}</button>
<button class="fm-vec-txt" type="button" data-xact="grow" title="${t('Grow: offsets the picked paths outward by the Size')}">${t('Grow')}</button>
<button class="fm-vec-txt" type="button" data-xact="shrink" title="${t('Shrink: offsets the picked paths inward by the Size')}">${t('Shrink')}</button>
<button class="fm-vec-txt" type="button" data-xact="reverse" title="${t('Reverse Path: runs the path the other way')}">${t('Reverse Path')}</button>
</div>
<div class="fm-vec-sec" data-sec="stroke" role="group" aria-label="${t('Stroke')}">
<select class="fm-vec-sel" data-v="cap" title="${t('Line ends of paths and shapes')}"><option value="round">${t('Round ends')}</option><option value="butt">${t('Flat ends')}</option><option value="square">${t('Square ends')}</option></select>
<select class="fm-vec-sel" data-v="join" title="${t('Corners of paths and shapes')}"><option value="round">${t('Round corners')}</option><option value="miter">${t('Sharp corners')}</option><option value="bevel">${t('Beveled corners')}</option></select>
<select class="fm-vec-sel" data-v="dash" title="${t('Dashes along the line')}"><option value="">${t('Solid')}</option><option value="dash">${t('Dashed')}</option><option value="dot">${t('Dotted')}</option><option value="long">${t('Long dashes')}</option></select>
<select class="fm-vec-sel" data-v="align" title="${t('Where the line sits on the edge of a closed shape')}"><option value="center">${t('Line on the edge')}</option><option value="inside">${t('Line inside')}</option><option value="outside">${t('Line outside')}</option></select>
<select class="fm-vec-sel" data-v="grad" title="${t('Fill closed shapes with a gradient')}"><option value="">${t('Plain fill')}</option><option value="linear">${t('Linear gradient')}</option><option value="radial">${t('Radial gradient')}</option></select>
<label class="fm-vec-color" data-g="grad2" title="${t('Second gradient color')}"><input data-swatch value="#ffffff" data-v="grad2" aria-label="${t('Second gradient color')}"></label>
</div>
<div class="fm-vec-sec" data-sec="drawings">
<button class="fm-vec-btn" type="button" data-act="prev" title="${t('Previous drawing')}">${icon('chevronLeft', 16)}</button>
<span class="fm-vec-readout"></span>
<button class="fm-vec-btn" type="button" data-act="next" title="${t('Next drawing')}">${icon('chevronRight', 16)}</button>
<button class="fm-vec-txt" type="button" data-act="blank" title="F7">${t('New Drawing')}</button>
<button class="fm-vec-txt" type="button" data-act="copy" title="F6">${t('Copy Drawing')}</button>
<span class="fm-vec-hold" title="${t('How many frames this drawing holds')}"><button class="fm-vec-btn" type="button" data-act="holdless" aria-label="${t('Hold one frame less')}">${icon('minus', 14)}</button><span class="fm-vec-holdn"></span><button class="fm-vec-btn" type="button" data-act="holdmore" aria-label="${t('Hold one frame more')}">${icon('plus', 14)}</button></span>
<button class="fm-vec-txt" type="button" data-act="reverse" title="${t('Reverse Drawings: the drawings in the opposite order, so the action plays backward')}">${t('Reverse')}</button>
</div>
<div class="fm-vec-sec" data-sec="tween">
<div class="fm-vec-group fm-vec-brush" data-g="tween">
<button class="fm-vec-txt" type="button" data-act="tween" title="${t('In-between: drawings worked out between this drawing and the next one, put after this one')}">${t('In-between')}</button>
<select class="fm-vec-sel" data-v="tweens" title="${t('How many in-betweens')}"><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select>
<select class="fm-vec-sel" data-v="tease" title="${t('Spacing of the in-betweens: even, closer to this drawing, closer to the next one, or closer to both')}"><option value="linear">${t('Even')}</option><option value="in">${t('Ease Out of This')}</option><option value="out">${t('Ease Into Next')}</option><option value="inout">${t('Ease Both')}</option></select>
</div>
<button class="fm-vec-btn" type="button" data-act="onion" title="${t('Onion skin')}">${icon('layers', 16)}</button>
<div class="fm-vec-group fm-vec-brush" data-g="onion">
<label class="fm-vec-num" title="${t('Drawings shown before this one')}"><span>${t('Before')}</span><select class="fm-vec-sel" data-v="oback"><option>0</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></label>
<label class="fm-vec-num" title="${t('Drawings shown after this one')}"><span>${t('After')}</span><select class="fm-vec-sel" data-v="ofore"><option>0</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></label>
</div>
<button class="fm-vec-txt" type="button" data-act="light" aria-pressed="false" title="${t('Light Table: everything else on the Stage washed out while you draw. Hold Q to flip through the drawings before this one.')}">${t('Light Table')}</button>
</div>
<button class="fm-vec-btn fm-vec-docktg" type="button" data-act="dock" aria-pressed="true" title="${t('Show or hide the drawing panels')}" aria-label="${t('Drawing panels')}">${icon('panelProps', 16)}</button>
<button class="fm-vec-done" type="button" data-act="done">${t('Done')}</button>
</div>
</div>`);
    const tools = q(this.bar, '[data-g="tools"]');
    for (const [id, ic, label, key] of TOOLS) {
      const b = el<HTMLButtonElement>(`<button class="fm-vec-btn" type="button" data-tool="${id}">${icon(ic, 16)}</button>`);
      b.title = key ? `${t(label)} (${key})` : t(label);
      b.setAttribute('aria-label', t(label));
      tools.appendChild(b);
    }
    const opsBox = q(this.bar, '[data-g="ops"]');
    for (const [op, label] of OPS) opsBox.appendChild(el(`<button class="fm-vec-txt" type="button" data-op="${op}">${t(label)}</button>`));
    for (const slot of Array.from(this.bar.querySelectorAll<HTMLInputElement>('input[data-swatch]'))) swatchInPlace(slot, 'fm-vec-sw');
    this.colorIn = q<HTMLInputElement>(this.bar, '.fm-vec-strokesw input');
    this.fillIn = q<HTMLInputElement>(this.bar, '[data-v="fill"]');
    this.sizeIn = q<HTMLInputElement>(this.bar, '[data-v="size"]');
    this.smoothIn = q<HTMLInputElement>(this.bar, '[data-v="smooth"]');
    this.gapIn = q<HTMLSelectElement>(this.bar, '.fm-vec-gap');
    for (const [v, label] of GAPS) { const o = document.createElement('option'); o.value = String(v); o.textContent = t(label); this.gapIn.appendChild(o); }
    this.gapIn.value = '3';
    this.readout = q(this.bar, '.fm-vec-readout');
    this.presetIn = q<HTMLSelectElement>(this.bar, '[data-v="preset"]');
    for (const p of BRUSH_PRESETS) { const o = document.createElement('option'); o.value = p.id; o.textContent = t(p.label); this.presetIn.appendChild(o); }
    this.steadyIn = q<HTMLSelectElement>(this.bar, '[data-v="steady"]');
    this.taperIn = q<HTMLInputElement>(this.bar, '[data-v="taper"]');
    this.eraseIn = q<HTMLSelectElement>(this.bar, '[data-v="erase"]');
    this.loadBrush();
    this.presetIn.addEventListener('change', () => { const p = BRUSH_PRESETS.find((x) => x.id === this.presetIn.value); if (p) this.taperIn.value = String(Math.round(Math.max(p.taper[0], p.taper[1]) * 100)); this.saveBrush(); });
    for (const inp of [this.steadyIn, this.taperIn, this.smoothIn]) inp.addEventListener('change', () => this.saveBrush());
    q<HTMLSelectElement>(this.bar, '[data-v="snaplvl"]').addEventListener('change', (e) => this.setSnapLevel((e.target as HTMLSelectElement).value));
    for (const [v, field] of [['oback', 'backFrames'], ['ofore', 'foreFrames']] as const) {
      q<HTMLSelectElement>(this.bar, `[data-v="${v}"]`).addEventListener('change', (e) => {
        const n = Number((e.target as HTMLSelectElement).value);
        this.engine.view((mv) => (mv.onion[field] === n ? mv : { ...mv, onion: { ...mv.onion, [field]: n } }));
        this.schedule();
      });
    }
    q<HTMLInputElement>(this.bar, '[data-v="falloff"]').addEventListener('input', (e) => { this.paths.falloff = Number((e.target as HTMLInputElement).value); this.schedule(); });
    for (const v of ['cap', 'join', 'dash', 'align', 'grad', 'grad2']) q(this.bar, `[data-v="${v}"]`).addEventListener('change', () => this.restyle());
    window.addEventListener('keyup', (e) => { if (e.key.toLowerCase() === 'q') this.stopFlip(); });
    window.addEventListener('blur', () => this.stopFlip());
    host.append(this.overlay, this.bar);
    this.layout = new VecWorkspace(this.bar, host, (e) => this.barClick(e));
    const pal = this.palHost();
    this.palPanel = new PalettePanel(pal);
    this.stylePanel = new StylePanel({ ...pal, focus: () => this.palPanel.focus ?? this.lineN ?? this.fillN, pickArt: (n, anchor) => this.pickArt(n, anchor), refreshArt: (n) => this.refreshArt(n) });
    this.palPanel.onFocus = () => this.patchBar();
    this.objPanel = new ObjectsPanel(() => this.content(), (label, fn) => { const c = this.content(); return !!c && this.engine.run(label, (mv) => withDoc(mv, c.id, fn)); });
    const dock = this.layout.dock;
    dock.panel('palette', 'Palette', 'swatchGrid').appendChild(this.palPanel.root);
    dock.panel('style', 'Style', 'gradient').appendChild(this.stylePanel.root);
    const strokeBody = dock.panel('stroke', 'Stroke', 'vWidth');
    strokeBody.append(q(this.bar, '[data-sec="stroke"]'), this.pathStops.root);
    dock.panel('shapes', 'Shapes', 'merge').appendChild(q(this.bar, '[data-sec="shapes"]'));
    dock.panel('arrange', 'Arrange', 'alignLeftEdge').appendChild(q(this.bar, '[data-sec="arrange"]'));
    dock.panel('drawings', 'Drawings', 'film').appendChild(q(this.bar, '[data-sec="drawings"]'));
    dock.panel('onion', 'Onion Skin and In-betweens', 'layers').appendChild(q(this.bar, '[data-sec="tween"]'));
    dock.panel('objects', 'Objects', 'folder').appendChild(this.objPanel.root);

    this.bar.addEventListener('click', (e) => this.barClick(e));
    this.colorIn.addEventListener('change', () => this.recolor());
    this.fillIn.addEventListener('change', () => this.refill());
    this.sizeIn.addEventListener('input', () => { this.sizeSet = true; });
    this.overlay.addEventListener('pointerdown', (e) => this.down(e));
    window.addEventListener('pointermove', (e) => this.moveEv(e));
    window.addEventListener('pointerup', (e) => this.up(e));
    window.addEventListener('pointercancel', (e) => this.up(e));
    window.addEventListener('keydown', (e) => this.key(e), true);
    for (const ev of ['movie', 'time', 'selection', 'projects'] as const) engine.on(ev, () => this.sync());
    this.paths = new PathTools(engine, {
      content: () => this.content(),
      index: (c) => this.index(c),
      // Pen and Curvature points snap (when Snap is on), as the shape tools do
      local: (c, e) => { const p = this.local(c, e); return p && (this.tool === 'pen' || this.tool === 'curve') ? this.snapped(c, p) : p; },
      pixel: (c) => this.pixel(c),
      style: () => {
        const c = this.content(), obj = c ? this.onObj<VecPath>(c, { id: '', pts: [], closed: false }).obj : undefined;
        const line = this.paint('line');
        return { color: line.color, width: Number(this.sizeIn.value), extra: { ...this.strokeStyle(), ...(obj ? { obj } : {}), ...(line.style !== undefined ? { lineStyle: line.style } : {}) } };
      },
      schedule: () => { this.patchBar(); this.schedule(); },
      setPicked: (refs) => { this.picked = refs; },
      shown: (c, p) => this.pathPoints(c, p),
      write: (label, c, i, id, pts, merge) => this.writePath(label, c, i, id, pts, merge),
      blocked: (item) => this.blocked(item),
    });
    const magnetIn = q<HTMLInputElement>(this.bar, '[data-v="magnet"]');
    this.magnet = new MagnetTool(engine, {
      content: () => this.content(),
      index: (c) => this.index(c),
      local: (c, e) => this.local(c, e),
      pixel: (c) => this.pixel(c),
      shown: (c, p) => this.pathPoints(c, p),
      frameAt: (c, i) => this.drawLocal(c, i),
      animate: () => this.animPts,
      blocked: (item) => this.blocked(item),
      radiusChanged: (r) => setValue(magnetIn, String(r)),
      schedule: () => this.schedule(),
    });
    magnetIn.value = String(this.magnet.radius);
    magnetIn.addEventListener('change', () => { const r = Number(magnetIn.value); if (Number.isFinite(r) && r > 0) this.magnet.setRadius(r); if (magnetIn.value !== String(this.magnet.radius)) magnetIn.value = String(this.magnet.radius); });
    this.overlay.addEventListener('pointerleave', () => { this.magnet.leave(); this.paths.leave(); });
  }

  /** The points of a path as the Stage shows them at the Playhead. */
  pathPoints(c: Content, p: VecPath): VecAnchor[] { return pathAt(p, this.drawLocal(c, this.index(c))); }

  /** New points for a path, one engine step (merged into a gesture with `merge`): a point key at the Playhead when it is animated. */
  writePath(label: string, c: Content, i: number, id: string, pts: VecAnchor[] | ((now: VecAnchor[]) => VecAnchor[]), merge: string | null): boolean {
    const at = this.drawLocal(c, i);
    return this.engine.run(label, (mv) => editFrame(mv, c.id, i, (fr) => updatePath(fr, id, (p) => writePoints(p, pts, at, this.animPts))), merge);
  }

  /** The frame of drawing `i` at the Playhead, counted from the drawing's start; -1 outside it. */
  drawLocal(c: Content, i: number): number {
    const local = this.localOf(c);
    if (!c.vec || i < 0 || local < 0 || local >= c.duration) return -1;
    return Math.max(0, Math.floor(srcFrame(c, local)) - (vecStarts(c.vec)[i] ?? 0));
  }

  /** Animate Points on or off. */
  toggleAnimPoints(): void { this.animPts = !this.animPts; this.patchBar(); }

  /** The drawing under the Playhead held one frame more or less. */
  nudgeHold(dir: 1 | -1): void {
    const c = this.content();
    const i = c ? this.index(c) : -1;
    if (!c?.vec || i < 0) return;
    const now = c.vec.frames[i].hold;
    if (dir < 0 && now <= 1) return;
    this.engine.run('Drawing Hold', (mv) => withDoc(mv, c.id, (doc) => setHold(doc, i, now + dir)));
  }

  /** In-betweens from the drawing under the Playhead to the next one, as many and spaced as the bar says. */
  inbetween(): void {
    const c = this.content();
    const i = c ? this.index(c) : -1;
    if (!c?.vec || i < 0) return;
    if (i >= c.vec.frames.length - 1) { toast(t('In-between needs a next drawing to blend towards.'), 'info', { ms: 1800 }); return; }
    const n = Number(q<HTMLSelectElement>(this.bar, '[data-v="tweens"]').value) || 1;
    const ease = q<HTMLSelectElement>(this.bar, '[data-v="tease"]').value as TweenEase;
    this.engine.run('In-between', (mv) => withDoc(mv, c.id, (doc) => insertInbetweens(doc, i, n, ease) ?? doc));
  }

  /** Q held: the Playhead steps through the two drawings before this one and this one, over and over, until Q is let go. */
  private startFlip(): void {
    const c = this.content();
    if (!c?.vec || this.flip) return;
    const i = this.index(c);
    if (i < 1) return;
    const starts = vecStarts(c.vec);
    const seq = [Math.max(0, i - 2), Math.max(0, i - 1), i].filter((v, k, a) => a.indexOf(v) === k).map((k) => Math.max(c.start, c.start + starts[k] - c.offset));
    const home = this.engine.frame;
    const flip = { home, step: 0, timer: 0 };
    flip.timer = window.setInterval(() => { flip.step = (flip.step + 1) % seq.length; this.engine.seek(seq[flip.step]); }, 120);
    this.flip = flip;
    this.engine.seek(seq[0]);
  }

  private stopFlip(): void {
    if (!this.flip) return;
    clearInterval(this.flip.timer);
    this.engine.seek(this.flip.home);
    this.flip = null;
  }

  /** The bounds of everything picked, in movie pixels, or null. */
  /** One picked item's box. */
  private itemBox(c: Content, f: VecFrame, r: VecRef): { x: number; y: number; w: number; h: number } | null {
    const ph = r.kind === 'path' ? pathsOf(f).find((x) => x.id === r.id) : null;
    const st = r.kind === 'stroke' ? f.strokes.find((x) => x.id === r.id) : null;
    const fl = r.kind === 'fill' ? f.fills.find((x) => x.id === r.id) : null;
    return ph ? PathTools.box({ ...ph, pts: this.pathPoints(c, ph) }) : st ? strokeBounds(st) : fl ? fillBounds(fl) : null;
  }

  private pickBox(c: Content, f: VecFrame): { x: number; y: number; w: number; h: number } | null {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const r of this.picked) {
      const ph = r.kind === 'path' ? pathsOf(f).find((x) => x.id === r.id) : null;
      const st = r.kind === 'stroke' ? f.strokes.find((x) => x.id === r.id) : null;
      const fl = r.kind === 'fill' ? f.fills.find((x) => x.id === r.id) : null;
      const b = ph ? PathTools.box({ ...ph, pts: this.pathPoints(c, ph) }) : st ? strokeBounds(st) : fl ? fillBounds(fl) : null;
      if (!b) continue;
      x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h);
    }
    return x1 >= x0 ? { x: x0, y: y0, w: Math.max(1e-3, x1 - x0), h: Math.max(1e-3, y1 - y0) } : null;
  }

  /** The transform box's handles: four corners, four edge middles, and the turn knob above the top. */
  private boxHandles(b: { x: number; y: number; w: number; h: number }, px: number): Array<[number, number]> {
    const { x, y, w, h } = b;
    return [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x + w / 2, y], [x + w, y + h / 2], [x + w / 2, y + h], [x, y + h / 2], [x + w / 2, y - 24 * px]];
  }

  /** The transform from a drag of handle `k` of box `b` from `from` to `at`: Shift keeps the proportions, or snaps a turn
   *  or a skew to 15 degrees. With `skew` (Ctrl or Cmd) a side handle slants the pick along that side about the opposite one. */
  private boxAffine(k: number, b: { x: number; y: number; w: number; h: number }, from: [number, number], at: [number, number], shift: boolean, skew = false): Affine {
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    if (k === 8) {
      let turn = Math.atan2(at[1] - cy, at[0] - cx) - Math.atan2(from[1] - cy, from[0] - cx);
      if (shift) turn = Math.round(turn / (Math.PI / 12)) * (Math.PI / 12);
      return affineAbout(cx, cy, 1, 1, turn);
    }
    const hs = this.boxHandles(b, 1);
    const opp = hs[k < 4 ? (k + 2) % 4 : 4 + ((k - 4 + 2) % 4)];
    if (skew && k >= 4) {
      const across = k === 4 || k === 6;
      const reach = across ? from[1] - opp[1] : from[0] - opp[0];
      let ang = Math.atan(Math.abs(reach) < 1e-6 ? 0 : (across ? at[0] - from[0] : at[1] - from[1]) / reach);
      if (shift) ang = Math.round(ang / (Math.PI / 12)) * (Math.PI / 12);
      const tn = Math.tan(Math.max(-1.48, Math.min(1.48, ang)));
      return across ? [1, 0, tn, 1, -tn * opp[1], 0] : [1, tn, 0, 1, 0, -tn * opp[0]];
    }
    const horiz = k !== 4 && k !== 6, vert = k !== 5 && k !== 7;
    const span = (v: number, o: number, f: number): number => (Math.abs(f - o) < 1e-6 ? 1 : (v - o) / (f - o));
    let sx = horiz ? span(at[0], opp[0], from[0]) : 1, sy = vert ? span(at[1], opp[1], from[1]) : 1;
    if (shift && horiz && vert) { const s = Math.abs(sx) > Math.abs(sy) ? sx : sy; sx = s; sy = s; }
    if (Math.abs(sx) < 0.01) sx = 0.01 * Math.sign(sx || 1);
    if (Math.abs(sy) < 0.01) sy = 0.01 * Math.sign(sy || 1);
    return affineAbout(opp[0], opp[1], sx, sy, 0);
  }

  /** The picked items' actions in the bar: flip, smooth, thicker, thinner. */
  itemAction(act: string): void {
    const c = this.content();
    const i = c ? this.index(c) : -1;
    if (!c || !c.vec || i < 0 || !this.picked.length) return;
    const f = c.vec.frames[i], refs = this.picked, ids = new Set(refs.map((r) => r.id));
    const b = this.pickBox(c, f);
    if ((act === 'fliph' || act === 'flipv') && b) {
      const m = affineAbout(b.x + b.w / 2, b.y + b.h / 2, act === 'fliph' ? -1 : 1, act === 'flipv' ? -1 : 1, 0);
      this.engine.run(act === 'fliph' ? 'Flip Horizontal' : 'Flip Vertical', (mv) => editFrame(mv, c.id, i, (fr) => transformItems(fr, refs, m)));
    } else if ((act === 'rotl' || act === 'rotr') && b) {
      const m = affineAbout(b.x + b.w / 2, b.y + b.h / 2, 1, 1, act === 'rotr' ? Math.PI / 2 : -Math.PI / 2);
      this.engine.run('Turn 90 Degrees', (mv) => editFrame(mv, c.id, i, (fr) => transformItems(fr, refs, m)));
    } else if (act.startsWith('al-')) {
      // Align and Distribute: each picked item moves on its own, so the line-up is of the items, not of one box
      const how = act.slice(3) as AlignHow;
      const boxes = refs.map((r) => this.itemBox(c, f, r));
      const moves = alignMoves(boxes.map((x) => x ?? { x: 0, y: 0, w: 0, h: 0 }), how);
      if (moves.every(([dx, dy]) => Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6)) return;
      this.engine.run(how.endsWith('space') ? 'Distribute' : 'Align', (mv) => editFrame(mv, c.id, i, (fr) => refs.reduce((acc, r, k) => (boxes[k] ? transformItems(acc, [r], [1, 0, 0, 1, moves[k][0], moves[k][1]]) : acc), fr)));
    } else if (act === 'round' || act === 'grow' || act === 'shrink' || act === 'reverse') {
      // path edits: still paths only (a path with point keys would lose the match between its keys)
      const pids = new Set(refs.filter((r) => r.kind === 'path').map((r) => r.id));
      const still = pathsOf(f).filter((p) => pids.has(p.id) && !p.keys?.length);
      if (!still.length) { toast(t('Pick one or more paths without point keys.'), 'info', { ms: 2000 }); return; }
      const r = Math.max(1, Number(q<HTMLInputElement>(this.bar, '[data-v="radius"]').value) || Number(this.sizeIn.value) * 2);
      const d = Math.max(1, Number(this.sizeIn.value));
      const label = act === 'round' ? 'Round Corners' : act === 'reverse' ? 'Reverse Path' : 'Offset Path';
      const edit = (p: VecPath): VecPath => {
        if (act === 'round') return { ...p, pts: roundCorners(p.pts, p.closed, r) };
        if (act === 'reverse') return { ...p, pts: reversePts(p.pts) };
        return { ...p, pts: offsetPts(p.pts, p.closed, act === 'grow' ? d : -d) };
      };
      const keep = new Set(still.map((p) => p.id));
      this.engine.run(label, (mv) => editFrame(mv, c.id, i, (fr) => ({ ...fr, paths: (fr.paths ?? []).map((p) => (keep.has(p.id) ? edit(p) : p)) })));
    } else if (act === 'smooth') this.engine.run('Smooth Lines', (mv) => editFrame(mv, c.id, i, (fr) => smoothStrokes(fr, ids, 1)));
    else if (act === 'thicker' || act === 'thinner') this.engine.run(act === 'thicker' ? 'Thicker Lines' : 'Thinner Lines', (mv) => editFrame(mv, c.id, i, (fr) => scaleWidth(fr, ids, act === 'thicker' ? 1.25 : 0.8)));
    this.patchBar();
    this.schedule();
  }

  /** Copy, Cut, Paste (in place) and Duplicate of picked items; the clip outlives the drawing, so it pastes into another. */
  private clipAction(key: string): boolean {
    const c = this.content();
    const i = c ? this.index(c) : -1;
    if (!c || !c.vec || i < 0) return false;
    const f = c.vec.frames[i];
    if (key === 'c' || key === 'x' || key === 'd') {
      const clip = copyItems(f, this.picked);
      if (!clip) return false;
      if (key === 'd') {
        // a duplicate lands a little down and to the right, picked, so it can be dragged off at once
        const px = this.pixel(c), res = pasteItems(f, clip);
        const off = transformItems(res.frame, res.refs, [1, 0, 0, 1, 12 * px, 12 * px]);
        if (this.engine.run('Duplicate', (mv) => editFrame(mv, c.id, i, () => off))) this.picked = res.refs;
        return true;
      }
      vecClip = clip;
      if (key === 'x') { const refs = this.picked; this.picked = []; this.engine.run('Cut', (mv) => editFrame(mv, c.id, i, (fr) => removeItems(fr, refs))); }
      else toast(t('Copied. Paste puts it back in place, in this drawing or another.'), 'info', { ms: 1400 });
      return true;
    }
    if (key === 'v' && vecClip) {
      const res = pasteItems(f, vecClip);
      if (this.engine.run('Paste', (mv) => editFrame(mv, c.id, i, () => res.frame))) { this.picked = res.refs; this.setTool('select'); }
      return true;
    }
    return false;
  }

  /** The brush settings kept between sessions. */
  // ---- palette styles ----

  /** What a new line or fill is painted with: the current style (its color kept as the item's own), or the swatch. */
  private paint(role: 'line' | 'fill'): { color: string; style?: number } {
    const n = role === 'line' ? this.lineN : this.fillN;
    const s = n !== null ? styleMap(this.content()?.vec)?.get(n) : undefined;
    if (s && n !== null) return { color: s.color, style: n };
    return { color: role === 'line' ? this.colorIn.value : this.fillIn.value };
  }

  private docRun(label: string, fn: (doc: VectorDoc) => VectorDoc, merge: string | null = null): boolean {
    const c = this.content();
    return !!c?.vec && this.engine.run(label, (mv) => withDoc(mv, c.id, fn), merge);
  }

  /** Style `n`'s color set from a swatch: a key at the Playhead when its color is keyed. */
  private styleColor(n: number, hex: string): void {
    const c = this.content();
    if (!c) return;
    if (colorKeyed(c, n)) {
      const [r, g, b] = hexRgb(hex), ids = colorChannels(n);
      this.engine.run('Key Color', (mv) => updateAny(mv, c.id, (cc) => keyOps.setKeys(cc, PALETTE_KIND, this.localOf(cc), { [ids[0]]: r, [ids[1]]: g, [ids[2]]: b })));
    } else this.docRun('Style Color', (doc) => patchStyle(doc, n, { color: hex }));
  }

  /** The Palette and Style panels' way into the editor. */
  private palHost(): PaletteHost {
    return {
      content: () => this.content(),
      local: () => { const c = this.content(); return c ? Math.max(0, this.localOf(c)) : 0; },
      current: () => ({ line: this.lineN, fill: this.fillN }),
      use: (n, role) => this.useStyle(n, role),
      run: (label, fn, merge) => this.docRun(label, fn, merge ?? null),
      runContent: (label, fn, merge) => { const c = this.content(); return !!c && this.engine.run(label, (mv) => updateAny(mv, c.id, fn), merge ?? null); },
      endGesture: () => this.engine.endGesture(),
      selectUsing: (n) => this.selectUsing(n),
      keyColor: (n) => this.keyColor(n),
      rename: (n) => {
        const s = styleMap(this.content()?.vec)?.get(n);
        if (!s) return;
        void promptName(t('Rename Style'), s.name).then((name) => { if (name !== null) this.docRun('Rename Style', (doc) => patchStyle(doc, n, { name: name.trim().slice(0, 80) })); });
      },
      duplicate: (n) => {
        let made = 0;
        this.docRun('Duplicate Style', (doc) => { const r = duplicateStyle(doc, n); made = r?.n ?? 0; return r?.doc ?? doc; });
        if (made) { this.palPanel.focus = made; this.patchBar(); }
      },
      remove: (n, to) => {
        const c = this.content();
        if (!c?.vec) return;
        this.engine.run('Delete Style', (mv) => updateAny(mv, c.id, (cc) => (cc.vec ? dropColorKeys({ ...cc, vec: deleteStyle(cc.vec, n, to) }, n) : cc)));
        if (this.lineN === n) this.lineN = null;
        if (this.fillN === n) this.fillN = null;
        if (this.palPanel.focus === n) this.palPanel.focus = null;
        this.patchBar();
      },
      colors: () => ({ ink: this.colorIn.value, paint: this.fillIn.value }),
    };
  }

  /**
   * Style `n` becomes the one new lines, fills or both paint with, and every picked item (strokes, fills and paths
   * alike) takes it, in one step. A drawing without a palette gets one first, in the same step.
   */
  private useStyle(n: number, role: 'both' | 'line' | 'fill'): void {
    const c = this.content();
    if (!c?.vec) return;
    if (role !== 'fill') this.lineN = n;
    if (role !== 'line') this.fillN = n;
    const i = this.index(c), refs = this.picked;
    const ink = this.colorIn.value, paintC = this.fillIn.value;
    if (!c.vec.palette?.length || (refs.length && i >= 0)) {
      this.engine.run(refs.length ? 'Apply Style' : 'New Palette', (mv) => {
        let out = withDoc(mv, c.id, (doc) => ensurePalette(doc, ink, paintC));
        if (refs.length && i >= 0) {
          out = editFrame(out, c.id, i, (fr) => {
            const doc = findContent(out, c.id)?.vec;
            const s = styleMap(doc)?.get(n);
            return s ? linkItems(fr, refs, n, s.color, role) : fr;
          });
        }
        return out;
      });
    }
    this.patchBar();
    this.schedule();
  }

  /** Picks every item of the drawing at the Playhead that uses style `n`. */
  private selectUsing(n: number): void {
    const c = this.content();
    const i = c ? this.index(c) : -1;
    if (!c?.vec || i < 0) return;
    const refs = refsUsing(c.vec.frames[i], n);
    if (this.tool !== 'select') this.setTool('select');
    this.picked = refs;
    toast(refs.length ? tn(refs.length, '1 item picked.', '{n} items picked.') : t('Nothing in this drawing uses that style.'), 'info', { ms: 1600 });
    this.patchBar();
    this.schedule();
  }

  /** Keys style `n`'s color at the Playhead on the block's Palette lane, or takes that key out when one is there. */
  private keyColor(n: number): void {
    const c = this.content();
    if (!c?.vec) return;
    const local = Math.max(0, this.localOf(c)), ids = colorChannels(n);
    const lane = keyLaneOf(c, PALETTE_KIND);
    if (lane && ids.some((id) => lane.channels[id]?.some((k) => k.frame === local))) {
      this.engine.run('Remove Color Key', (mv) => updateAny(mv, c.id, (cc) => ids.reduce((acc, id) => keyOps.deleteKey(acc, PALETTE_KIND, local, id), cc)));
      return;
    }
    const s = paletteAt(c, local)?.get(n);
    if (!s) return;
    const [r, g, b] = hexRgb(s.color);
    this.engine.run('Key Color', (mv) => updateAny(mv, c.id, (cc) => keyOps.setKeys(cc, PALETTE_KIND, local, { [ids[0]]: r, [ids[1]]: g, [ids[2]]: b })));
  }

  /** The Vector drawings of the movie, listed next to `anchor`: the shapes of the pick's drawing at the Playhead become style `n`'s stamp. */
  private pickArt(n: number, anchor: HTMLElement): void {
    const m = this.engine.movie;
    if (!m) return;
    const list: Content[] = [];
    const walk = (tracks: Track[]): void => { for (const tr of tracks) for (const x of tr.content) { if (x.kind === 'vector' && x.vec) list.push(x); walk(x.tracks); } };
    walk(m.tracks);
    const rows = list.map((v) => {
      const r = popRow('penTool', v.name || t('Vector Drawing'));
      r.el.addEventListener('click', () => {
        this.artPop.hide();
        const i = Math.max(0, vecIndexAt(v.vec, srcFrame(v, Math.max(0, Math.min(v.duration - 1, this.engine.frame - v.start)))));
        const art = v.vec ? artOf(v.vec.frames[i]) : null;
        if (!art) { toast(t('That drawing is empty at the Playhead.'), 'info', { ms: 1800 }); return; }
        const from = v.vec ? { c: v.id, f: v.vec.frames[i].id } : undefined;
        this.docRun('Stamp From Drawing', (doc) => patchStyle(doc, n, { art, artFrom: from }));
      });
      return r.el;
    });
    this.artPop.body.replaceChildren(...rows);
    this.artPop.showFor(anchor, 'below');
  }

  /** Style `n`'s stamp copied again from the drawing it was taken from, as that drawing is now: one undo step. */
  private refreshArt(n: number): void {
    const m = this.engine.movie, from = styleMap(this.content()?.vec)?.get(n)?.artFrom;
    if (!m || !from) return;
    const fr = findContent(m, from.c)?.vec?.frames.find((x) => x.id === from.f);
    if (!fr) { toast(t('The drawing this stamp was taken from is no longer in the movie.'), 'info', { ms: 2200 }); return; }
    const art = artOf(fr);
    if (!art) { toast(t('The drawing this stamp was taken from is empty now.'), 'info', { ms: 2200 }); return; }
    this.docRun('Refresh Stamp', (doc) => patchStyle(doc, n, { art }));
  }

  /** The gradient the handles on the Stage edit: the first picked item's, through its style or its own. */
  private gradTarget(c: Content, f: VecFrame): GradTarget | null {
    if (this.tool !== 'select' && this.tool !== 'fill') return null;
    const r = this.picked[0];
    if (!r) return null;
    const pal = paletteAt(c, Math.max(0, this.localOf(c)));
    const fromStyle = (n: number | undefined, box: () => Box | null): GradTarget | null => {
      const s = n !== undefined ? pal?.get(n) : undefined;
      const p = s ? styleKind(s).paint?.(s) : undefined;
      const b = p && p.type === 'grad' ? box() : null;
      return s && p && p.type === 'grad' && b ? { mode: 'style', n: s.n, grad: p.grad, box: b } : null;
    };
    if (r.kind === 'stroke') { const st = f.strokes.find((x) => x.id === r.id); return st ? fromStyle(st.style, () => strokeGeo(st, pal?.get(st.style ?? -1) ?? null).box) : null; }
    if (r.kind === 'fill') { const x = f.fills.find((y) => y.id === r.id); return x ? fromStyle(x.style, () => fillBox(x)) : null; }
    const p = pathsOf(f).find((y) => y.id === r.id);
    if (!p) return null;
    const pts = this.pathPoints(c, p);
    const viaFill = fromStyle(p.fillStyle, () => pathBoxOf(p, pts)) ?? fromStyle(p.lineStyle, () => pathBoxOf(p, pts));
    if (viaFill) return viaFill;
    return p.closed && p.grad && p.fillStyle === undefined ? { mode: 'path', id: p.id, grad: p.grad, box: { x: 0, y: 0, w: 1, h: 1 } } : null;
  }

  /** The handles in movie pixels: start or centre, end or radius, and a radial gradient's focus. */
  private gradPoints(g: GradTarget): { a: [number, number]; b: [number, number]; f: [number, number] | null } {
    const q2 = gradInBox(g.grad, g.box);
    return { a: [q2.x1, q2.y1], b: [q2.x2, q2.y2], f: g.grad.type === 'radial' ? [q2.fx, q2.fy] : null };
  }

  /** Where the handles show: an end on a transform box handle moves 16 screen pixels inward along the line. */
  private gradShown(c: Content, f: VecFrame, g: GradTarget, px: number): { a: [number, number]; b: [number, number]; f: [number, number] | null; ta: [number, number]; tb: [number, number] } {
    const h = this.gradPoints(g);
    const box = this.tool === 'select' && this.picked.length ? this.pickBox(c, f) : null;
    const hs = box ? this.boxHandles(box, px) : [];
    const d = this.drag?.kind === 'grad' ? this.drag : null;
    const place = (p: [number, number], to: [number, number], which: 'a' | 'b'): [number, number] => {
      if (d && d.which === which) return [p[0] - d.off[0], p[1] - d.off[1]];
      if (!hs.some(([x, y]) => Math.hypot(x - p[0], y - p[1]) < 12 * px)) return p;
      const dx = to[0] - p[0], dy = to[1] - p[1], l = Math.hypot(dx, dy);
      if (l < 1e-6) return [p[0], p[1] + 16 * px];
      const k = Math.min(16 * px, l / 3) / l;
      return [p[0] + dx * k, p[1] + dy * k];
    };
    return { a: place(h.a, h.b, 'a'), b: place(h.b, h.a, 'b'), f: h.f, ta: h.a, tb: h.b };
  }

  private drawGradHandles(ctx: CanvasRenderingContext2D, c: Content, f: VecFrame, px: number, accent: string): void {
    const g = this.drag?.kind === 'grad' ? this.gradTarget(c, f) ?? this.drag.target : this.gradTarget(c, f);
    if (!g) return;
    const h = this.gradShown(c, f, g, px);
    ctx.save();
    ctx.lineWidth = 1.5 * px;
    ctx.strokeStyle = accent;
    if (g.grad.type === 'radial') {
      ctx.setLineDash([4 * px, 3 * px]);
      ctx.beginPath();
      ctx.arc(h.ta[0], h.ta[1], Math.hypot(h.tb[0] - h.ta[0], h.tb[1] - h.ta[1]), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.beginPath(); ctx.moveTo(h.ta[0], h.ta[1]); ctx.lineTo(h.tb[0], h.tb[1]); ctx.stroke();
    for (const [p, at] of [[h.a, h.ta], [h.b, h.tb]] as const) {
      if (p[0] === at[0] && p[1] === at[1]) continue;
      ctx.beginPath(); ctx.arc(at[0], at[1], 2.5 * px, 0, Math.PI * 2); ctx.fillStyle = accent; ctx.fill();
    }
    const dot = (p: [number, number], color: string, square: boolean): void => {
      const r = 6 * px;
      ctx.fillStyle = color;
      ctx.beginPath();
      if (square) { ctx.moveTo(p[0], p[1] - r); ctx.lineTo(p[0] + r, p[1]); ctx.lineTo(p[0], p[1] + r); ctx.lineTo(p[0] - r, p[1]); ctx.closePath(); } else ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2 * px;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.lineWidth = 1 * px;
      ctx.strokeStyle = accent;
      ctx.stroke();
    };
    const stops = g.grad.stops;
    dot(h.a, stops[0]?.color ?? '#000000', false);
    dot(h.b, stops[stops.length - 1]?.color ?? '#ffffff', false);
    if (h.f) dot(h.f, accent, true);
    ctx.restore();
  }

  /** A press on a gradient handle starts its drag. */
  private gradDown(c: Content, f: VecFrame, at: [number, number], px: number, pointer: number): boolean {
    const g = this.gradTarget(c, f);
    if (!g) return false;
    const h = this.gradShown(c, f, g, px), near = (p: [number, number] | null): boolean => !!p && Math.hypot(p[0] - at[0], p[1] - at[1]) <= 9 * px;
    const which = near(h.f) ? 'f' : near(h.b) ? 'b' : near(h.a) ? 'a' : null;
    if (!which) return false;
    const off: [number, number] = which === 'a' ? [h.ta[0] - h.a[0], h.ta[1] - h.a[1]] : which === 'b' ? [h.tb[0] - h.b[0], h.tb[1] - h.b[1]] : [0, 0];
    this.drag = { kind: 'grad', which, target: g, pointer, merge: `grad-${++gradSeq}`, off };
    return true;
  }

  /** A gradient handle dragged to `at`: live, one undo step for the whole drag. */
  private gradMove(c: Content, i: number, d: Extract<Drag, { kind: 'grad' }>, pointerAt: [number, number]): void {
    const t0 = d.target, b = t0.box, g0 = t0.grad;
    const at: [number, number] = [pointerAt[0] + d.off[0], pointerAt[1] + d.off[1]];
    const u = (b.w ? (at[0] - b.x) / b.w : 0), v = (b.h ? (at[1] - b.y) / b.h : 0);
    let g: VecGradient;
    if (d.which === 'a') {
      const dx = u - g0.x1, dy = v - g0.y1;
      g = g0.type === 'radial' ? { ...g0, x1: u, y1: v, x2: g0.x2 + dx, y2: g0.y2 + dy, ...(g0.fx !== undefined && g0.fy !== undefined ? { fx: g0.fx + dx, fy: g0.fy + dy } : {}) } : { ...g0, x1: u, y1: v };
    } else if (d.which === 'b') g = { ...g0, x2: u, y2: v };
    else {
      // the focus stays inside the circle
      const r = Math.hypot((g0.x2 - g0.x1) * b.w, (g0.y2 - g0.y1) * b.h), ox = (u - g0.x1) * b.w, oy = (v - g0.y1) * b.h, l = Math.hypot(ox, oy), k = l > r * 0.98 ? (r * 0.98) / l : 1;
      g = { ...g0, fx: g0.x1 + (ox * k) / (b.w || 1), fy: g0.y1 + (oy * k) / (b.h || 1) };
    }
    if (t0.mode === 'style') {
      const n = t0.n;
      this.docRun('Gradient', (doc) => { const s = styleMap(doc)?.get(n); return s ? patchStyle(doc, n, { grad: { ...g, stops: s.grad?.stops ?? g.stops } }) : doc; }, d.merge);
    } else {
      const id = t0.id;
      this.engine.run('Gradient', (mv) => editFrame(mv, c.id, i, (fr) => updatePath(fr, id, (p) => ({ ...p, grad: { ...g, stops: p.grad?.stops ?? g.stops } }))), d.merge);
    }
    d.target = { ...t0, grad: g } as GradTarget;
    this.schedule();
  }

  /** The stops of the picked path's own gradient changed in the Stroke panel. */
  private editPathStops(stops: Array<{ at: number; color: string }>, live: boolean): void {
    const c = this.content();
    const i = c ? this.index(c) : -1;
    const r = this.picked.find((x) => x.kind === 'path');
    if (!c || i < 0 || !r) return;
    this.engine.run('Gradient Stops', (mv) => editFrame(mv, c.id, i, (fr) => updatePath(fr, r.id, (p) => (p.grad ? { ...p, grad: { ...p.grad, stops }, fill: stops[0].color } : p))), live ? `pstops-${r.id}` : null);
  }

  /** The dock's panels follow the open drawing, the current styles and the pick. */
  private patchPanels(c: Content | null): void {
    const pal = styleMap(c?.vec);
    if (this.lineN !== null && !pal?.has(this.lineN)) this.lineN = null;
    if (this.fillN !== null && !pal?.has(this.fillN)) this.fillN = null;
    if (this.palPanel.focus !== null && !pal?.has(this.palPanel.focus)) this.palPanel.focus = null;
    if (c) this.usedStyles.set(c.id, { line: this.lineN, fill: this.fillN });
    this.palPanel.patch();
    this.stylePanel.patch();
    this.objPanel.patch();
    // the Stroke and Fill swatches show the current styles, and editing them edits those styles
    const live = c ? paletteAt(c, Math.max(0, this.localOf(c))) : undefined;
    if (this.lineN !== null) { const s = live?.get(this.lineN); if (s && this.lineN) setValue(this.colorIn, s.color); }
    if (this.fillN !== null) { const s = live?.get(this.fillN); if (s && this.fillN) setValue(this.fillIn, s.color); }
    const f = c ? this.frame(c) : null;
    const r = this.picked.find((x) => x.kind === 'path');
    const p = f && r ? pathsOf(f).find((x) => x.id === r.id) : null;
    const own = p?.closed && p.grad && p.fillStyle === undefined ? p.grad : null;
    setHidden(this.pathStops.root, !own);
    if (own) this.pathStops.set(own.stops);
    const tg = q(this.bar, '[data-act="dock"]');
    const on = this.layout.dock.isOpen;
    setClass(tg, 'is-on', on);
    if (tg.getAttribute('aria-pressed') !== String(on)) tg.setAttribute('aria-pressed', String(on));
  }

  private loadBrush(): void {
    try {
      const s = JSON.parse(localStorage.getItem(BRUSH_KEY) ?? '{}') as Record<string, unknown>;
      if (typeof s.preset === 'string' && BRUSH_PRESETS.some((p) => p.id === s.preset)) this.presetIn.value = s.preset;
      if (s.steady === 'smooth' || s.steady === 'rope' || s.steady === 'off') this.steadyIn.value = s.steady;
      if (typeof s.taper === 'number') this.taperIn.value = String(s.taper);
      if (typeof s.smooth === 'number') this.smoothIn.value = String(s.smooth);
      for (const k of ['behind', 'close', 'autofill'] as const) if (typeof s[k] === 'boolean') this.brushOpt[k] = s[k] as boolean;
    } catch { /* the defaults */ }
  }

  private saveBrush(): void {
    try {
      localStorage.setItem(BRUSH_KEY, JSON.stringify({ preset: this.presetIn.value, steady: this.steadyIn.value, taper: Number(this.taperIn.value), smooth: Number(this.smoothIn.value), ...this.brushOpt }));
    } catch { /* not kept */ }
  }

  /** What a new stroke carries from the brush settings: its thinning by pressure and its tapered ends. */
  private brushStyle(): { thin: number; taper?: [number, number] } {
    const p = BRUSH_PRESETS.find((x) => x.id === this.presetIn.value) ?? BRUSH_PRESETS[0];
    const want = Number(this.taperIn.value) / 100, top = Math.max(p.taper[0], p.taper[1]);
    // the Taper slider scales the preset's two ends together, keeping the preset's balance between them
    const taper: [number, number] = top > 0 ? [p.taper[0] * (want / top), p.taper[1] * (want / top)] : [want * 0.6, want];
    return { thin: p.thin, ...(want > 0 ? { taper } : {}) };
  }

  /** Takes out the point keys at the Playhead of the picked paths (or of every path in the drawing when none is picked). */
  removePointKeys(): void {
    const c = this.content();
    const i = c ? this.index(c) : -1;
    if (!c || !c.vec || i < 0) return;
    const at = this.drawLocal(c, i);
    const ids = new Set(this.picked.filter((r) => r.kind === 'path').map((r) => r.id));
    const hit = pathsOf(c.vec.frames[i]).filter((p) => (!ids.size || ids.has(p.id)) && keyAt(p, at));
    if (!hit.length) { toast(t('No point key here.'), 'info', { ms: 1400 }); return; }
    this.engine.run('Remove Point Key', (mv) => editFrame(mv, c.id, i, (fr) => hit.reduce((acc, p) => updatePath(acc, p.id, (q) => removeKey(q, at)), fr)));
  }

  get isOpen(): boolean { return this.id !== null; }
  get editing(): string | null { return this.id; }

  open(id: string, tool?: VecTool): void {
    const c = this.content(id);
    if (!c) return;
    if (this.id !== id) {
      this.fresh = isBlank(c) ? { id, rev: this.engine.revision } : null;
      const used = this.usedStyles.get(id);
      this.lineN = used?.line ?? null;
      this.fillN = used?.fill ?? null;
      this.palPanel.focus = null;
    }
    this.id = id;
    if (tool) this.tool = tool;
    // a brush width that reads at the movie's size, until the person sets one
    const m = this.engine.movie;
    if (m && !this.sizeSet) this.sizeIn.value = String(Math.max(2, Math.min(40, Math.round(Math.max(m.width, m.height) / 320))));
    this.picked = [];
    this.pointsOf = null;
    setHidden(this.overlay, false);
    setHidden(this.bar, false);
    this.layout.show(true);
    setClass(this.host, 'fm-vec-editing', true);
    this.patchBar();
    this.startLoop();
    this.schedule();
  }

  close(): void {
    if (!this.id) return;
    const was = this.content(), fresh = this.fresh;
    this.fresh = null;
    this.id = null;
    // a drawing added for this visit and left empty goes again with its Add step, so no empty layer and canvas-sized box stay
    if (was && fresh && fresh.id === was.id && fresh.rev === this.engine.revision && isBlank(was) && this.engine.history.undoLabel === `Add ${was.name}`) this.engine.undo();
    vecObjects.setPicked(null, []);
    this.drag = null;
    this.paths.reset();
    this.skinCache.clear();
    this.stopFlip();
    setHidden(this.overlay, true);
    setHidden(this.bar, true);
    this.layout.show(false);
    setClass(this.host, 'fm-vec-editing', false);
    cancelAnimationFrame(this.loop);
    this.loop = 0;
    for (const fn of this.watchers) fn();
  }

  private readonly watchers: Array<() => void> = [];
  /** The point of the stroke in Edit Points that was last pressed (a pen sample index), for Split. */
  private node: number | null = null;

  /** Runs `fn` whenever the editor opens, closes, or its picked shapes or tool change. */
  onChange(fn: () => void): void { this.watchers.push(fn); }

  /** What the shape bar can do now: the picked shapes and strokes, and whether a point of a stroke is pressed. */
  state(): { shapes: number; strokes: number; point: boolean } {
    return { shapes: this.picked.length, strokes: this.picked.filter((r) => r.kind === 'stroke').length, point: this.tool === 'points' && !!this.pointsOf && this.node !== null };
  }

  /** Every shape of Vector drawing `id` at the Playhead (guides left out), for the shape bar on the main Stage. */
  shapesOf(id: string): VecRef[] {
    const c = this.content(id);
    const i = c ? this.index(c) : -1;
    const f = c?.vec && i >= 0 ? c.vec.frames[i] : null;
    if (!f) return [];
    return [
      ...f.fills.map((x): VecRef => ({ kind: 'fill', id: x.id })),
      ...pathsOf(f).map((p): VecRef => ({ kind: 'path', id: p.id })),
      ...f.strokes.filter((s) => !s.guide).map((s): VecRef => ({ kind: 'stroke', id: s.id })),
    ];
  }

  /** Opens Vector drawing `id` with every shape at the Playhead picked and runs `op` on them (the main Stage's shape bar). */
  opOnAll(id: string, op: ShapeOp): void {
    const refs = this.shapesOf(id);
    if (!refs.length) return;
    this.open(id, 'select');
    this.picked = op === 'weld' ? refs.filter((r) => r.kind === 'stroke') : refs;
    this.shapeOp(op);
  }

  /** The shape bar's operations on the drawing under the Playhead; each is one step. */
  shapeOp(op: ShapeOp): void {
    const c = this.content();
    const i = c ? this.index(c) : -1;
    if (!c || !c.vec || i < 0) return;
    const f = c.vec.frames[i];
    if (op === 'union' || op === 'subtract' || op === 'intersect' || op === 'exclude') { this.areaOp(op); return; }
    if (op === 'raise' || op === 'lower') {
      if (!this.picked.length) return;
      const refs = this.picked;
      this.engine.run(op === 'raise' ? 'Raise' : 'Lower', (mv) => editFrame(mv, c.id, i, (fr) => restack(fr, refs, op === 'raise' ? 1 : -1)));
      this.patchBar();
      return;
    }
    const res = op === 'clip' ? clipShapes(f, this.picked)
      : op === 'merge' ? mergeShapes(f, this.picked)
        : op === 'blend' ? blendShapes(f, this.picked)
          : op === 'weld' ? weldStrokes(f, this.picked)
            : this.pointsOf !== null && this.node !== null ? splitStroke(f, this.pointsOf, this.node) : null;
    if (!res) {
      toast(t(op === 'weld' ? 'Pick two strokes to weld.' : op === 'split' ? 'In Edit Points, press a point inside a stroke to split it there.' : 'Pick two or more shapes first.'), 'info', { ms: 2200 });
      return;
    }
    const label = { clip: 'Clip', merge: 'Merge', blend: 'Blend', weld: 'Weld', split: 'Split' }[op];
    if (this.engine.run(label, (mv) => editFrame(mv, c.id, i, () => res.frame))) {
      this.picked = res.ids;
      if (op === 'split') { this.pointsOf = null; this.node = null; this.tool = 'select'; }
    }
    this.patchBar();
    this.schedule();
  }

  setTool(tool: VecTool): void {
    if (tool !== this.tool) this.paths.finish();
    this.tool = tool;
    if (tool !== 'points') this.pointsOf = null;
    this.patchBar();
    this.schedule();
  }

  private content(id = this.id): Content | null {
    const m = this.engine.movie;
    if (!m || !id) return null;
    const find = (tracks: typeof m.tracks): Content | null => {
      for (const tr of tracks) for (const c of tr.content) { if (c.id === id) return c; const inner = find(c.tracks); if (inner) return inner; }
      return null;
    };
    const c = find(m.tracks);
    return c && c.kind === 'vector' ? c : null;
  }

  /** The block's own frame at the Playhead: through the time of each group it sits in (a symbol's loop included). */
  private localOf(c: Content): number {
    const m = this.engine.movie;
    let f = this.engine.frame;
    const trail: Content[] = [];
    const dig = (tracks: Track[]): boolean => {
      for (const tr of tracks) for (const x of tr.content) {
        if (x.id === c.id) return true;
        trail.push(x);
        if (dig(x.tracks)) return true;
        trail.pop();
      }
      return false;
    };
    if (m) dig(m.tracks);
    for (const g of trail) f = Math.floor(srcFrame(g, f - g.start));
    return f - c.start;
  }

  /** Index of the drawing under the Playhead, or -1 when the Playhead is outside the block. */
  private index(c: Content): number {
    const local = this.localOf(c);
    if (local < 0 || local >= c.duration) return -1;
    return vecIndexAt(c.vec, srcFrame(c, local));
  }

  private frame(c: Content): VecFrame | null {
    const i = this.index(c);
    return i >= 0 && c.vec ? c.vec.frames[i] : null;
  }

  /** Movie pixels to Stage pixels for the block at the Playhead. */
  private matrix(c: Content): Mat | null {
    const v = this.hooks.view(), m = this.engine.movie;
    if (!v || !m) return null;
    const a = animate(c, Math.max(0, this.localOf(c)));
    // inside a group (a symbol edited in place) the groups' own moves come first
    const nested = !m.tracks.some((tr) => tr.content.some((x) => x.id === c.id));
    return nested ? mul(viewMat(v), worldMatrix(m, c, this.engine.frame, a)) : topMatrix(m, c, this.engine.frame, a, v);
  }

  private local(c: Content, e: { clientX: number; clientY: number }): [number, number] | null {
    const mat = this.matrix(c);
    const inv = mat ? invert(mat) : null;
    if (!inv) return null;
    const [x, y] = this.hooks.point(e);
    return apply(inv, x, y);
  }

  private pixel(c: Content): number {
    const mat = this.matrix(c);
    return mat ? 1 / Math.max(1e-6, Math.hypot(mat[0], mat[1])) : 1;
  }

  private sync(): void {
    if (!this.id) return;
    const c = this.content();
    if (!c) { this.close(); return; }
    const f = this.frame(c);
    if (f) {
      const keep = (r: VecRef): boolean => (r.kind === 'stroke' ? f.strokes.some((x) => x.id === r.id) : r.kind === 'path' ? pathsOf(f).some((x) => x.id === r.id) : f.fills.some((x) => x.id === r.id));
      if (this.paths.active && !pathsOf(f).some((x) => x.id === this.paths.active)) this.paths.reset();
      if (!this.picked.every(keep)) this.picked = this.picked.filter(keep);
      if (this.pointsOf && !f.strokes.some((x) => x.id === this.pointsOf)) this.pointsOf = null;
    }
    this.patchBar();
    this.schedule();
  }

  private patchBar(): void {
    for (const fn of this.watchers) fn();
    const c = this.content();
    vecObjects.setPicked(c ? c.id : null, this.picked);
    this.patchPanels(c);
    for (const b of Array.from(this.layout.tools.querySelectorAll<HTMLButtonElement>('[data-tool]'))) {
      setClass(b, 'is-on', b.dataset.tool === this.tool);
      const want = String(b.dataset.tool === this.tool);
      if (b.getAttribute('aria-pressed') !== want) b.setAttribute('aria-pressed', want);
    }
    this.layout.patch(this.tool);
    this.patchCurrent();
    const two = this.picked.length >= 2;
    for (const b of Array.from(this.bar.querySelectorAll<HTMLButtonElement>('[data-op]'))) if (b.disabled === two) b.disabled = !two;
    const del = q<HTMLButtonElement>(this.bar, '[data-act="delete"]');
    if (del.disabled === this.picked.length > 0) del.disabled = this.picked.length === 0;
    setClass(q(this.bar, '[data-act="onion"]'), 'is-on', this.onion);
    // the onion counts are the movie's onion settings, shown while the onion skin is on
    setHidden(q(this.bar, '[data-g="onion"]'), !this.onion);
    const mo = this.engine.movie?.onion;
    if (mo) { setValue(q<HTMLSelectElement>(this.bar, '[data-v="oback"]'), String(Math.min(5, mo.backFrames))); setValue(q<HTMLSelectElement>(this.bar, '[data-v="ofore"]'), String(Math.min(5, mo.foreFrames))); }
    const lt = q(this.bar, '[data-act="light"]');
    setClass(lt, 'is-on', this.light);
    if (lt.getAttribute('aria-pressed') !== String(this.light)) lt.setAttribute('aria-pressed', String(this.light));
    const hc = this.content(), hi = hc?.vec ? this.index(hc) : -1;
    setText(q(this.bar, '.fm-vec-holdn'), hc?.vec && hi >= 0 ? tf('{n} fr', { n: hc.vec.frames[hi].hold }) : '');
    const ap = q(this.bar, '[data-act="animpts"]');
    setClass(ap, 'is-on', this.animPts);
    if (ap.getAttribute('aria-pressed') !== String(this.animPts)) ap.setAttribute('aria-pressed', String(this.animPts));
    // the brush's own settings show while the brush is the tool, the eraser's while the eraser is
    setHidden(q(this.bar, '[data-g="brush"]'), this.tool !== 'brush');
    // the menu is a group: the app dresses a select in a dropdown of its own beside it, which hides with the group
    setHidden(q(this.bar, '[data-g="erase"]'), this.tool !== 'eraser');
    setHidden(q(this.bar, '[data-g="falloff"]'), this.tool !== 'direct');
    setHidden(q(this.bar, '[data-g="magnet"]'), this.tool !== 'magnet');
    setHidden(q(this.bar, '[data-g="select"]'), this.tool !== 'select');
    setHidden(q(this.bar, '[data-g="gap"]'), this.tool !== 'fill' && this.tool !== 'gap');
    setHidden(q(this.bar, '[data-g="shape"]'), !SHAPE_TOOLS.has(this.tool));
    setHidden(q(this.bar, '[data-g="grad2"]'), !this.sel('grad'));
    for (const lab of Array.from(this.bar.querySelectorAll<HTMLElement>('[data-sh]'))) {
      const k = lab.dataset.sh;
      setHidden(lab, !((k === 'radius' && this.tool === 'rect') || (k === 'sides' && this.tool === 'polygon') || ((k === 'points' || k === 'inner') && this.tool === 'star')));
    }
    setHidden(q(this.bar, '[data-g="keys"]'), !PATH_TOOLS.has(this.tool) && this.tool !== 'select' && this.tool !== 'points' && this.tool !== 'magnet');
    const lines = this.picked.some((r) => r.kind === 'stroke' || r.kind === 'path');
    for (const b of Array.from(this.bar.querySelectorAll<HTMLButtonElement>('[data-xact]'))) {
      const x = b.dataset.xact ?? '';
      const paths = this.picked.some((r) => r.kind === 'path');
      const off = x === 'fliph' || x === 'flipv' || x === 'rotl' || x === 'rotr' ? !this.picked.length
        : x === 'al-hspace' || x === 'al-vspace' ? this.picked.length < 3
          : x.startsWith('al-') ? this.picked.length < 2
            : x === 'round' || x === 'grow' || x === 'shrink' || x === 'reverse' ? !paths
              : !lines;
      if (b.disabled !== off) b.disabled = off;
    }
    const snapBtn = q(this.bar, '[data-act="snap"]');
    setClass(snapBtn, 'is-on', this.snapOn);
    if (snapBtn.getAttribute('aria-pressed') !== String(this.snapOn)) snapBtn.setAttribute('aria-pressed', String(this.snapOn));
    const lvl = q<HTMLSelectElement>(this.bar, '[data-v="snaplvl"]');
    setValue(lvl, this.snapLevel);
    if (lvl.disabled === this.snapOn) lvl.disabled = !this.snapOn;
    for (const b of Array.from(this.bar.querySelectorAll<HTMLElement>('[data-opt]'))) {
      const on = !!this.brushOpt[b.dataset.opt as keyof typeof this.brushOpt];
      setClass(b, 'is-on', on);
      if (b.getAttribute('aria-pressed') !== String(on)) b.setAttribute('aria-pressed', String(on));
    }
    if (!c || !c.vec) return;
    const i = this.index(c);
    setText(this.readout, i < 0 ? t('Outside the block') : t('Drawing {n} of {count}').replace('{n}', String(i + 1)).replace('{count}', String(c.vec.frames.length)));
  }

  private startLoop(): void {
    // the Stage can zoom or scroll at any time; the overlay follows it
    const tick = (): void => {
      if (!this.id) return;
      const v = this.hooks.view();
      const key = v ? `${v.scale}|${v.ox}|${v.oy}|${v.width}|${v.height}|${this.host.clientWidth}|${this.host.clientHeight}` : '';
      if (key !== this.viewKey) { this.viewKey = key; this.draw(); }
      this.loop = requestAnimationFrame(tick);
    };
    cancelAnimationFrame(this.loop);
    this.loop = requestAnimationFrame(tick);
  }

  private schedule(): void {
    if (this.queued || !this.id) return;
    this.queued = requestAnimationFrame(() => { this.queued = 0; this.draw(); });
  }

  private draw(): void {
    const c = this.content();
    const w = this.host.clientWidth, h = this.host.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    const pw = Math.max(1, Math.round(w * dpr)), ph = Math.max(1, Math.round(h * dpr));
    if (this.overlay.width !== pw || this.overlay.height !== ph) { this.overlay.width = pw; this.overlay.height = ph; }
    const ctx = this.overlay.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, pw, ph);
    if (!c || !c.vec) return;
    const mat = this.matrix(c);
    if (!mat) return;
    ctx.setTransform(mat[0] * dpr, mat[1] * dpr, mat[2] * dpr, mat[3] * dpr, mat[4] * dpr, mat[5] * dpr);
    const px = this.pixel(c);
    const cs = getComputedStyle(this.host);
    const accent = cs.getPropertyValue('--accent-color').trim() || '#7c6cff';
    const i = this.index(c);
    const m = this.engine.movie;
    const pal = paletteAt(c, this.localOf(c));
    if (this.light && m && i >= 0) {
      // the light table: everything else on the Stage washed out under the drawing being worked on, which is drawn again on top
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = m.background;
      ctx.fillRect(0, 0, pw, ph);
      ctx.restore();
    }
    if (this.onion && i >= 0) {
      // the movie's onion settings: how many drawings before and after, their colors and opacity, fading with distance
      const o = m?.onion;
      const plan = onionPlan(i, c.vec.frames.length, Math.min(5, o?.backFrames ?? 1), Math.min(5, o?.foreFrames ?? 1), Math.max(0.1, Math.min(0.8, (o?.opacity ?? 0.4) * 0.75)));
      this.skinCache.begin();
      for (const sk of plan) {
        const col = sk.side === 'back' ? (o?.backColor ?? (cs.getPropertyValue('--danger').trim() || '#ef4444')) : (o?.foreColor ?? accent);
        this.skinCache.draw(ctx, c.vec.frames[sk.index], o?.tint === false ? undefined : col, sk.alpha, pal);
      }
      this.skinCache.end();
      ctx.globalAlpha = 1;
    }
    if (this.light && i >= 0) drawVectorFrame(ctx, c.vec.frames[i], undefined, this.drawLocal(c, i), c.vec, pal);
    const f = i >= 0 ? c.vec.frames[i] : null;
    if (this.onion && f?.paths?.some((p) => p.keys?.length)) {
      // animated paths: their pose at the key before the Playhead and at the key after it, faintly
      const at = this.drawLocal(c, i);
      const before = cs.getPropertyValue('--danger').trim() || '#ef4444';
      ctx.globalAlpha = 0.28;
      for (const p of f.paths) {
        if (!p.keys?.length) continue;
        const ks = sortedKeys(p);
        const prev = [...ks].reverse().find((k) => k.frame < at), next = ks.find((k) => k.frame > at);
        if (prev) drawPaths(ctx, [p], before, () => prev.pts);
        if (next) drawPaths(ctx, [p], accent, () => next.pts);
      }
      ctx.globalAlpha = 1;
    }
    const d = this.drag;
    if (d?.kind === 'stroke' && d.pts.length) {
      // the line as it will be kept, its taper growing as it lengthens
      const live: VecStroke = { id: 'live', pts: d.pts, color: this.colorIn.value, size: Number(this.sizeIn.value), ...(d.straight ? { thin: 0 } : this.brushStyle()) };
      ctx.fillStyle = live.color;
      ctx.fill(new Path2D(ringsToD(strokeRings(live))), 'nonzero');
    }
    if (d?.kind === 'cut' && d.trail.length >= 2) {
      // the eraser's swept band, faintly, the width it cuts
      ctx.globalAlpha = 0.3;
      ctx.strokeStyle = accent;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = Number(this.sizeIn.value);
      ctx.beginPath();
      for (let k = 0; k + 1 < d.trail.length; k += 2) { if (k) ctx.lineTo(d.trail[k], d.trail[k + 1]); else ctx.moveTo(d.trail[k], d.trail[k + 1]); }
      if (d.trail.length === 2) ctx.lineTo(d.trail[0] + 0.01, d.trail[1]);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (!f) return;
    // gap lines: invisible on the Stage, shown here dashed so they can be seen, picked and erased
    const gaps = f.strokes.filter((s) => s.guide);
    if (gaps.length || d?.kind === 'gap' || d?.kind === 'lasso' || d?.kind === 'lassoPick') {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5 * px;
      ctx.setLineDash([5 * px, 4 * px]);
      ctx.beginPath();
      for (const s of gaps) { ctx.moveTo(s.pts[0], s.pts[1]); for (let k = 3; k + 1 < s.pts.length; k += 3) ctx.lineTo(s.pts[k], s.pts[k + 1]); }
      if (d?.kind === 'gap') { ctx.moveTo(d.from[0], d.from[1]); ctx.lineTo(d.to[0], d.to[1]); }
      if (d?.kind === 'lasso' || d?.kind === 'lassoPick') { for (let k = 0; k + 1 < d.pts.length; k += 2) { if (k) ctx.lineTo(d.pts[k], d.pts[k + 1]); else ctx.moveTo(d.pts[k], d.pts[k + 1]); } ctx.closePath(); }
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (d?.kind === 'shape') {
      // the shape as it will be made: its fill and outline, with a thin accent edge so a white shape still shows
      const s = shapeFromDrag(d.shape, d.from, d.to, d.shift, d.alt, this.shapeOpts());
      const p = new Path2D();
      tracePath(p, s.pts, s.closed);
      if (s.closed) { ctx.globalAlpha = 0.85; ctx.fillStyle = this.fillIn.value; ctx.fill(p); ctx.globalAlpha = 1; }
      ctx.strokeStyle = this.colorIn.value;
      ctx.lineWidth = Number(this.sizeIn.value);
      ctx.stroke(p);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1 * px;
      ctx.stroke(p);
    }
    // the point the drag snapped to
    if (this.snapHit && (d?.kind === 'shape' || d?.kind === 'stroke' || this.tool === 'pen' || this.tool === 'curve')) {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5 * px;
      ctx.beginPath();
      ctx.arc(this.snapHit[0], this.snapHit[1], 6 * px, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.lineWidth = 1.25 * px;
    ctx.strokeStyle = accent;
    ctx.setLineDash([4 * px, 3 * px]);
    for (const r of this.picked) {
      const ph = r.kind === 'path' ? pathsOf(f).find((x) => x.id === r.id) : null;
      const st = r.kind === 'stroke' ? f.strokes.find((x) => x.id === r.id) : null;
      const fl = r.kind === 'fill' ? f.fills.find((x) => x.id === r.id) : null;
      const b = ph ? PathTools.box({ ...ph, pts: this.pathPoints(c, ph) }) : st ? strokeBounds(st) : fl ? fillBounds(fl) : null;
      if (b) ctx.strokeRect(b.x - 2 * px, b.y - 2 * px, b.w + 4 * px, b.h + 4 * px);
    }
    ctx.setLineDash([]);
    this.drawGradHandles(ctx, c, f, px, accent);
    // the transform box: its frame, eight handles to scale and a knob above to turn
    const tb = this.tool === 'select' && this.picked.length && d?.kind !== 'move' ? this.pickBox(c, f) : null;
    if (tb) {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1 * px;
      ctx.strokeRect(tb.x, tb.y, tb.w, tb.h);
      const hs = this.boxHandles(tb, px);
      ctx.beginPath(); ctx.moveTo(tb.x + tb.w / 2, tb.y); ctx.lineTo(hs[8][0], hs[8][1]); ctx.stroke();
      ctx.fillStyle = cs.getPropertyValue('--bg-secondary').trim() || '#fff';
      hs.forEach(([hx, hy], k) => {
        ctx.beginPath();
        if (k === 8) ctx.arc(hx, hy, 4.5 * px, 0, Math.PI * 2); else ctx.rect(hx - 4 * px, hy - 4 * px, 8 * px, 8 * px);
        ctx.fill(); ctx.stroke();
      });
    }
    if (d?.kind === 'erase') {
      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.45;
      for (const s of f.strokes) if (d.hits.has(s.id)) ctx.fill(pathOf(s), 'nonzero');
      for (const x of f.fills) if (d.hits.has(x.id)) ctx.fill(pathOf(x), x.rule ?? 'evenodd');
      ctx.globalAlpha = 1;
    }
    if (d?.kind === 'marquee') {
      ctx.strokeStyle = accent;
      ctx.setLineDash([3 * px, 3 * px]);
      ctx.strokeRect(Math.min(d.from[0], d.to[0]), Math.min(d.from[1], d.to[1]), Math.abs(d.to[0] - d.from[0]), Math.abs(d.to[1] - d.from[1]));
      ctx.setLineDash([]);
    }
    if (this.tool === 'points' && this.pointsOf) {
      const s = f.strokes.find((x) => x.id === this.pointsOf);
      if (s) {
        ctx.beginPath();
        for (let k = 0; k < s.pts.length; k += 3) { if (k) ctx.lineTo(s.pts[k], s.pts[k + 1]); else ctx.moveTo(s.pts[k], s.pts[k + 1]); }
        ctx.strokeStyle = accent;
        ctx.stroke();
        for (const n of strokeNodes(s, 6 * px)) {
          ctx.fillStyle = cs.getPropertyValue('--bg-secondary').trim() || '#fff';
          ctx.fillRect(s.pts[n * 3] - 4 * px, s.pts[n * 3 + 1] - 4 * px, 8 * px, 8 * px);
          ctx.strokeRect(s.pts[n * 3] - 4 * px, s.pts[n * 3 + 1] - 4 * px, 8 * px, 8 * px);
        }
      }
    }
    this.paths.draw(ctx, c, f, px, accent, cs.getPropertyValue('--bg-secondary').trim() || '#fff', this.tool);
    if (this.tool === 'magnet') this.magnet.draw(ctx, px, accent);
  }

  /** A new stroke, fill or path goes on the object layer chosen in the Objects panel (none chosen: the base layer). */
  onObj<T extends VecStroke | VecFill | VecPath>(c: Content, item: T): T { return onLayer(c.vec, item, vecObjects.active(c.id)); }

  /** Opens with Select Strokes and picks `refs` (from the Objects panel). */
  pickRefs(id: string, refs: VecRef[]): void {
    this.open(id, 'select');
    const c = this.content();
    const i = c?.vec ? this.index(c) : -1;
    if (!c?.vec || i < 0) return;
    const f = c.vec.frames[i];
    this.picked = refs.filter((r) => (r.kind === 'stroke' ? f.strokes : r.kind === 'fill' ? f.fills : pathsOf(f)).some((x) => x.id === r.id));
    this.patchBar();
    this.schedule();
  }

  /** Whether an item's object layer, or a group above it, is hidden or locked: it cannot be picked or erased. */
  private blocked(item: { obj?: string }): boolean {
    const doc = this.content()?.vec;
    if (!doc || !hasObjLayers(doc)) return false;
    const st = objState(doc, objOf(doc, item));
    return st.hidden || st.locked;
  }

  /** The topmost stroke or fill under a point, strokes first as they are drawn over the fills. */
  private hit(f: VecFrame, x: number, y: number, slop: number): VecRef | null {
    const ctx = probe();
    if (!ctx) return null;
    ctx.lineWidth = slop * 2;
    for (let k = f.strokes.length - 1; k >= 0; k--) {
      if (this.blocked(f.strokes[k])) continue;
      const p = pathOf(f.strokes[k]);
      if (ctx.isPointInPath(p, x, y, 'nonzero') || ctx.isPointInStroke(p, x, y)) return { kind: 'stroke', id: f.strokes[k].id };
    }
    const ps = pathsOf(f);
    const c = this.content();
    for (let k = ps.length - 1; k >= 0; k--) {
      const ph = ps[k];
      if (this.blocked(ph)) continue;
      const path = new Path2D();
      tracePath(path, c ? this.pathPoints(c, ph) : ph.pts, ph.closed);
      ctx.lineWidth = Math.max(slop * 2, ph.width ?? 4);
      if ((((ph.closed && ph.fill) || (ph.fillStyle !== undefined && ph.fillStyle !== 0)) && ctx.isPointInPath(path, x, y, 'nonzero')) || ctx.isPointInStroke(path, x, y)) return { kind: 'path', id: ph.id };
    }
    for (let k = f.fills.length - 1; k >= 0; k--) {
      const fl = f.fills[k];
      if (this.blocked(fl)) continue;
      if (ctx.isPointInPath(pathOf(fl), x, y, fl.rule ?? 'evenodd')) return { kind: 'fill', id: fl.id };
    }
    return null;
  }

  private down(e: PointerEvent): void {
    const c = this.content();
    if (!c || !c.vec || (e.button !== 0 && e.pointerType === 'mouse')) return;
    e.preventDefault();
    e.stopPropagation();
    const at = this.local(c, e);
    if (!at) return;
    const i = this.index(c);
    if (i < 0) { toast(t('Move the Playhead into the block to draw on it.'), 'info', { ms: 1600 }); return; }
    const f = c.vec.frames[i];
    const px = this.pixel(c);
    try { this.overlay.setPointerCapture(e.pointerId); } catch { /* a pointer the browser no longer tracks: the window listeners still see it */ }
    // one Direct Selection tool (Settings): a press on a drawn line edits its points, anything else its path points
    if (directMerged() && (this.tool === 'direct' || this.tool === 'points')) {
      const r = this.hit(f, at[0], at[1], 4 * px);
      const want: VecTool = r?.kind === 'stroke' || (this.tool === 'points' && !!this.pointsOf && !r) ? 'points' : 'direct';
      if (want !== this.tool) { this.tool = want; if (want !== 'points') this.pointsOf = null; }
    }
    if (this.gradDown(c, f, at, px, e.pointerId)) { this.schedule(); return; }
    if (this.paths.handles(this.tool)) { this.paths.down(this.tool, e, c, i, f, at); this.patchBar(); this.schedule(); return; }
    if (this.tool === 'magnet') { this.magnet.down(e, c, i, at); return; }
    switch (this.tool) {
      case 'brush': {
        const mouse = e.pointerType === 'mouse' || (e.pointerType === 'pen' && !e.pressure);
        const p = mouse ? 1 : e.pressure || 0.5;
        const s0 = this.snappedLine(c, at) ?? at;
        this.drag = { kind: 'stroke', pts: [s0[0], s0[1], p], sx: s0[0], sy: s0[1], pointer: e.pointerId, straight: e.shiftKey, mouse, vt: e.timeStamp, vp: 1 };
        break;
      }
      case 'gap': {
        this.drag = { kind: 'gap', from: at, to: at, pointer: e.pointerId };
        break;
      }
      case 'rect': case 'ellipse': case 'polygon': case 'star': case 'line': {
        const from = this.snapped(c, at);
        this.drag = { kind: 'shape', shape: this.tool, from, to: from, shift: e.shiftKey, alt: e.altKey, pointer: e.pointerId };
        break;
      }
      case 'eyedropper': {
        this.sample(f, at, px);
        break;
      }
      case 'width': {
        const r = this.hit(f, at[0], at[1], 6 * px);
        const s = r?.kind === 'stroke' ? f.strokes.find((x) => x.id === r.id) : null;
        if (!s || s.guide) { toast(t('Press on a brush line, then drag up to widen it there or down to narrow it.'), 'info', { ms: 2000 }); break; }
        const ready = widthReady(s);
        let best = 0, bestD = Infinity;
        for (let k = 0; k + 2 < ready.pts.length; k += 3) { const dd = Math.hypot(ready.pts[k] - at[0], ready.pts[k + 1] - at[1]); if (dd < bestD) { bestD = dd; best = k / 3; } }
        this.drag = { kind: 'width', stroke: ready, at: best, from: at, reach: Math.max(ready.size * 3, 40 * px), pointer: e.pointerId };
        break;
      }
      case 'eraser': {
        if (this.eraseIn.value !== 'whole') { this.drag = { kind: 'cut', trail: [at[0], at[1]], pointer: e.pointerId }; break; }
        const hits = new Set<string>();
        const r = this.hit(f, at[0], at[1], Number(this.sizeIn.value) / 2 + 2 * px);
        if (r) hits.add(r.id);
        this.drag = { kind: 'erase', hits, pointer: e.pointerId, at };
        break;
      }
      case 'select': {
        // a handle of the transform box around the pick scales or turns it
        const box = this.picked.length ? this.pickBox(c, f) : null;
        if (box) {
          const k = this.boxHandles(box, px).findIndex(([hx, hy]) => Math.abs(hx - at[0]) <= 6 * px && Math.abs(hy - at[1]) <= 6 * px);
          if (k >= 0) { this.drag = { kind: 'xform', handle: k, box, orig: f, refs: this.picked, from: at, pointer: e.pointerId }; break; }
        }
        const r = this.hit(f, at[0], at[1], 4 * px);
        if (!r && (e.altKey || (this.bar.querySelector<HTMLSelectElement>('[data-v="pick"]')?.value === 'lasso'))) {
          this.drag = { kind: 'lassoPick', pts: [at[0], at[1]], pointer: e.pointerId, add: e.shiftKey };
          if (!e.shiftKey) this.picked = [];
          break;
        }
        if (!r) { this.drag = { kind: 'marquee', from: at, to: at, pointer: e.pointerId, add: e.shiftKey }; if (!e.shiftKey) this.picked = []; break; }
        const has = this.picked.some((x) => x.id === r.id);
        if (e.shiftKey) this.picked = has ? this.picked.filter((x) => x.id !== r.id) : [...this.picked, r];
        else if (!has) this.picked = [r];
        this.drag = { kind: 'move', from: at, moved: [0, 0], pointer: e.pointerId };
        break;
      }
      case 'points': {
        const s = this.pointsOf ? f.strokes.find((x) => x.id === this.pointsOf) : null;
        if (s) {
          const nodes = strokeNodes(s, 6 * px);
          let best = -1, bestD = 10 * px;
          for (const n of nodes) { const dd = Math.hypot(s.pts[n * 3] - at[0], s.pts[n * 3 + 1] - at[1]); if (dd < bestD) { bestD = dd; best = n; } }
          if (best >= 0) {
            this.node = best;
            const pos = nodes.indexOf(best);
            const gapTo = (o: number): number => (o >= 0 && o < nodes.length ? Math.hypot(s.pts[nodes[o] * 3] - s.pts[best * 3], s.pts[nodes[o] * 3 + 1] - s.pts[best * 3 + 1]) : 0);
            const reach = Math.max(gapTo(pos - 1), gapTo(pos + 1), 12 * px);
            this.drag = { kind: 'bend', stroke: s, at: best, reach, from: at, pointer: e.pointerId };
            break;
          }
        }
        const r = this.hit(f, at[0], at[1], 4 * px);
        this.pointsOf = r?.kind === 'stroke' ? r.id : null;
        this.node = null;
        // the stroke whose points show is also the picked one, so Raise, Lower and Weld reach it
        if (r?.kind === 'stroke') this.picked = e.shiftKey && !this.picked.some((p) => p.id === r.id) ? [...this.picked, r] : [r];
        break;
      }
      case 'fill': {
        const m = this.engine.movie;
        if (!m) break;
        // Shift: a lasso, and every closed area it reaches is filled
        if (e.shiftKey) { this.drag = { kind: 'lasso', pts: [at[0], at[1]], pointer: e.pointerId }; break; }
        // a click on a fill already there recolors it rather than laying a second one over it
        const onFill = this.hit(f, at[0], at[1], 0);
        if (onFill?.kind === 'fill') {
          const paint = this.paint('fill');
          this.engine.run('Fill', (mv) => editFrame(mv, c.id, i, (fr) => (paint.style !== undefined ? linkItems(fr, [onFill], paint.style, paint.color, 'fill') : colorItems(fr, [onFill], paint.color))));
          break;
        }
        // inside a closed path the path itself takes the fill
        const pctx = probe();
        const inPath = pctx ? [...pathsOf(f)].reverse().find((p) => { if (!p.closed) return false; const pp = new Path2D(); tracePath(pp, this.pathPoints(c, p), true); return pctx.isPointInPath(pp, at[0], at[1], 'nonzero'); }) : null;
        if (inPath) {
          const paint = this.paint('fill'), pid = inPath.id;
          this.engine.run('Fill', (mv) => editFrame(mv, c.id, i, (fr) => (paint.style !== undefined ? linkItems(fr, [{ kind: 'path', id: pid }], paint.style, paint.color, 'fill') : updatePath(fr, pid, ({ fillStyle: _f, ...p }) => ({ ...p, fill: paint.color })))));
          break;
        }
        const r = fillAt(f, m.width, m.height, at[0], at[1], Number(this.gapIn.value));
        if ('d' in r) {
          const paint = this.paint('fill');
          this.engine.run('Fill', (mv) => editFrame(mv, c.id, i, (fr) => addFill(fr, this.onObj(c, { id: uid('vp'), d: r.d, ...paint }))));
        } else if (r.error === 'line') {
          const hitLine = this.hit(f, at[0], at[1], 2 * px);
          const paint = this.paint('line');
          if (hitLine) this.engine.run('Color', (mv) => editFrame(mv, c.id, i, (fr) => (paint.style !== undefined ? linkItems(fr, [hitLine], paint.style, paint.color, 'line') : colorItems(fr, [hitLine], paint.color))));
        } else toast(t('No closed area under the click. Close the lines, or choose a larger gap.'), 'info', { ms: 2400 });
        break;
      }
      default: break;
    }
    this.patchBar();
    this.schedule();
  }

  /** Over a transform box handle: the cursor names what a drag does there (Ctrl or Cmd on a side handle skews). */
  private hoverCursor(e: PointerEvent): void {
    const c = this.tool === 'select' && this.picked.length && e.target === this.overlay ? this.content() : null;
    const i = c ? this.index(c) : -1;
    let cur = '';
    if (c?.vec && i >= 0) {
      const box = this.pickBox(c, c.vec.frames[i]), at = this.local(c, e), px = this.pixel(c);
      const k = box && at ? this.boxHandles(box, px).findIndex(([hx, hy]) => Math.abs(hx - at[0]) <= 6 * px && Math.abs(hy - at[1]) <= 6 * px) : -1;
      const skew = e.ctrlKey || e.metaKey;
      if (k === 8) cur = 'grab';
      else if (k === 0 || k === 2) cur = 'nwse-resize';
      else if (k === 1 || k === 3) cur = 'nesw-resize';
      else if (k === 4 || k === 6) cur = skew ? 'ew-resize' : 'ns-resize';
      else if (k === 5 || k === 7) cur = skew ? 'ns-resize' : 'ew-resize';
    }
    // Direct Selection over a segment: it lights up and the cursor says a drag moves or bends it
    if (this.tool === 'direct' && this.id && e.target === this.overlay) { const dc = this.content(); if (dc) cur = this.paths.hoverDirect(dc, this.local(dc, e)); }    if (this.overlay.style.cursor !== cur) this.overlay.style.cursor = cur;
  }

  private moveEv(e: PointerEvent): void {
    if (this.paths.move(e)) { this.schedule(); return; }
    if (this.magnet.move(e)) return;
    if (this.tool === 'magnet' && this.id && e.target === this.overlay) this.magnet.hoverAt(e);
    const d = this.drag;
    if (!d) this.hoverCursor(e);
    if (!d || e.pointerId !== d.pointer) return;
    const c = this.content();
    if (!c || !c.vec) return;
    const i = this.index(c);
    const f = i >= 0 ? c.vec.frames[i] : null;
    const px = this.pixel(c);
    if (d.kind === 'grad') { const at = this.local(c, e); if (at) this.gradMove(c, i, d, at); return; }
    const events = d.kind === 'stroke' && typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [e];
    for (const ev of events.length ? events : [e]) {
      const at = this.local(c, ev);
      if (!at) continue;
      if (d.kind === 'stroke') {
        if (d.straight) {
          // Shift: a straight line from the press to the pen, even in width
          d.pts = [d.pts[0], d.pts[1], 1, at[0], at[1], 1];
          continue;
        }
        const strength = Number(this.smoothIn.value) / 100;
        const mode = this.steadyIn.value;
        const prevX = d.sx, prevY = d.sy;
        const sp = { x: d.sx, y: d.sy };
        steadyStep(sp, at[0], at[1], strength, isSteadyMode(mode) ? mode : 'smooth', px);
        d.sx = sp.x;
        d.sy = sp.y;
        const n = d.pts.length;
        if (Math.hypot(d.sx - d.pts[n - 3], d.sy - d.pts[n - 2]) < 0.75 * px) continue;
        let pr = ev.pressure || 0.5;
        if (d.mouse) {
          // no pen pressure: a quick move draws thinner, a slow one full width, eased so the width does not jitter
          const dt = Math.max(1, ev.timeStamp - d.vt);
          const speed = Math.hypot(d.sx - prevX, d.sy - prevY) / px / dt;
          d.vp += (Math.max(0.45, Math.min(1, 1.1 - speed * 0.25)) - d.vp) * 0.25;
          d.vt = ev.timeStamp;
          pr = d.vp;
        }
        d.pts.push(d.sx, d.sy, pr);
      } else if (d.kind === 'erase' && f) {
        const r = this.hit(f, at[0], at[1], Number(this.sizeIn.value) / 2 + 2 * px);
        if (r) d.hits.add(r.id);
      } else if (d.kind === 'xform' && i >= 0) {
        const skew = d.handle >= 4 && d.handle < 8 && (ev.ctrlKey || ev.metaKey);
        const m = this.boxAffine(d.handle, d.box, d.from, at, ev.shiftKey, skew);
        this.engine.run(d.handle === 8 ? 'Turn' : skew ? 'Skew' : 'Scale', (mv) => editFrame(mv, c.id, i, () => transformItems(d.orig, d.refs, m)), `vec-xform-${c.id}`);
      } else if (d.kind === 'width' && i >= 0) {
        // up widens, down narrows: a full width over 60 screen pixels of drag
        const delta = -(at[1] - d.from[1]) / (60 * px);
        const bent = bendWidth(d.stroke, d.at, delta, d.reach);
        this.engine.run('Line Width', (mv) => editFrame(mv, c.id, i, (fr) => ({ ...fr, strokes: fr.strokes.map((s) => (s.id === bent.id ? bent : s)) })), `vec-width-${bent.id}`);
      } else if (d.kind === 'cut' || d.kind === 'lasso' || d.kind === 'lassoPick') {
        const arr = d.kind === 'cut' ? d.trail : d.pts;
        const n = arr.length;
        if (Math.hypot(at[0] - arr[n - 2], at[1] - arr[n - 1]) >= 1.5 * px) arr.push(at[0], at[1]);
      } else if (d.kind === 'gap') d.to = at;
      else if (d.kind === 'shape') { d.to = this.snapped(c, at); d.shift = ev.shiftKey; d.alt = ev.altKey; }
      else if (d.kind === 'marquee') d.to = at;
      else if (d.kind === 'move' && i >= 0) {
        const dx = at[0] - d.from[0] - d.moved[0], dy = at[1] - d.from[1] - d.moved[1];
        if (Math.abs(dx) + Math.abs(dy) < 0.5 * px) continue;
        const refs = this.picked;
        if (this.engine.run('Move Strokes', (mv) => editFrame(mv, c.id, i, (fr) => moveItems(fr, refs, dx, dy)), `vec-move-${c.id}`)) { d.moved[0] += dx; d.moved[1] += dy; }
      } else if (d.kind === 'bend' && i >= 0) {
        const dx = at[0] - d.from[0], dy = at[1] - d.from[1];
        const bent = bendStroke(d.stroke, d.at, dx, dy, d.reach);
        this.engine.run('Edit Points', (mv) => editFrame(mv, c.id, i, (fr) => ({ ...fr, strokes: fr.strokes.map((s) => (s.id === d.stroke.id ? bent : s)) })), `vec-bend-${d.stroke.id}`);
      }
    }
    if (d.kind === 'stroke') {
      const pen = this.local(c, e), own = d.straight ? undefined : this.ownStart(c, d.pts);
      const hit = d.straight ? null : this.snappedLine(c, this.aheadOf(d.pts, pen), own);
      if (!hit && pen) this.snappedLine(c, pen, own);
    }
    this.schedule();
  }

  /** Where the drawn line is heading: its last point carried on along its last direction as far as it trails the pen. */
  private aheadOf(pts: number[], pen: [number, number] | null): [number, number] {
    const n = pts.length, lx = pts[n - 3], ly = pts[n - 2];
    if (!pen || n < 6) return [lx, ly];
    const lag = Math.hypot(pen[0] - lx, pen[1] - ly);
    let k = n - 6;
    while (k > 0 && Math.hypot(lx - pts[k], ly - pts[k + 1]) < 2) k -= 3;
    const dx = lx - pts[k], dy = ly - pts[k + 1], len = Math.hypot(dx, dy);
    return len ? [lx + (dx / len) * lag, ly + (dy / len) * lag] : [lx, ly];
  }

  /** A line's own start, as a place its end may snap to once the line has gone well away from it. */
  private ownStart(c: Content, pts: number[]): [number, number] | undefined {
    let far = 0;
    for (let k = 3; k + 1 < pts.length; k += 3) far = Math.max(far, Math.hypot(pts[k] - pts[0], pts[k + 1] - pts[1]));
    return far > 3 * this.snapReach(c) ? [pts[0], pts[1]] : undefined;
  }

  private up(e: PointerEvent): void {
    if (this.paths.up(e)) { this.patchBar(); this.schedule(); return; }
    if (this.magnet.up(e)) return;
    const d = this.drag;
    if (!d || e.pointerId !== d.pointer) return;
    this.drag = null;
    const c = this.content();
    const i = c ? this.index(c) : -1;
    if (!c || !c.vec || i < 0) { this.schedule(); return; }
    if (d.kind === 'stroke' && d.pts.length >= 3) {
      const pen = this.local(c, e), own = d.straight ? undefined : this.ownStart(c, d.pts);
      const ahead = this.aheadOf(d.pts, pen);
      const end = d.straight ? (pen ? this.snappedLine(c, pen) : null) : this.snappedLine(c, ahead, own) ?? (pen ? this.snappedLine(c, pen, own) : null);
      this.snapHit = null;
      if (end) {
        const n = d.pts.length, pr = d.pts[n - 1];
        if (d.straight && n >= 6) { d.pts[n - 3] = end[0]; d.pts[n - 2] = end[1]; }
        else if (Math.hypot(end[0] - d.pts[n - 3], end[1] - d.pts[n - 2]) > 0.01) d.pts.push(end[0], end[1], pr);
      }
      const size = Number(this.sizeIn.value), px = this.pixel(c);
      // fewer samples where the line is straight and steady, and a loop when it ends where it began
      const done = d.straight ? { pts: d.pts, closed: false } : finishStroke(d.pts, size, Math.max(0.35 * px, size * 0.04), this.brushOpt.close);
      const style = d.straight ? { thin: 0 } : this.brushStyle();
      const stroke: VecStroke = this.onObj(c, { id: uid('vs'), pts: done.pts.map((v) => Math.round(v * 100) / 100), ...this.paint('line'), size, ...style, ...(done.closed ? { closed: true as const } : {}) });
      if (done.closed) delete stroke.taper;
      const behind = this.brushOpt.behind;
      const fill = done.closed && this.brushOpt.autofill ? this.onObj(c, { id: uid('vp'), d: ringsToD([centreRing(stroke)]), ...this.paint('fill'), rule: 'nonzero' as const }) : null;
      this.engine.run(done.closed ? 'Draw Shape' : 'Draw Stroke', (mv) => editFrame(mv, c.id, i, (fr) => {
        const withLine = behind ? { ...fr, strokes: [stroke, ...fr.strokes] } : addStroke(fr, stroke);
        // the fill of a closed line goes on top of the other fills, under every line
        return fill ? addFill(withLine, fill) : withLine;
      }));
    } else if (d.kind === 'cut') {
      const mode = this.eraseIn.value as EraseMode, picked = new Set(this.picked.map((r) => r.id));
      if (mode === 'picked' && !picked.size) toast(t('Pick lines or fills first: Cut Picked erases only those.'), 'info', { ms: 2200 });
      else {
        const radius = Number(this.sizeIn.value) / 2, trail = d.trail;
        this.engine.run('Erase', (mv) => editFrame(mv, c.id, i, (fr) => eraseFrame(fr, trail, radius, mode, picked)));
        // erased lines come back as new pieces: a pick of them would point at lines that are gone
        this.picked = this.picked.filter((r) => r.kind === 'path');
      }
    } else if (d.kind === 'xform' || d.kind === 'width' || d.kind === 'grad') this.engine.endGesture();
    else if (d.kind === 'lassoPick') {
      const ring: Array<[number, number]> = [];
      for (let k = 0; k + 1 < d.pts.length; k += 2) ring.push([d.pts[k], d.pts[k + 1]]);
      const found = lassoPick(c.vec.frames[i], ring, (p) => this.pathPoints(c, p));
      this.picked = d.add ? [...this.picked, ...found.filter((r) => !this.picked.some((p) => p.id === r.id))] : found;
    } else if (d.kind === 'gap') {
      const f = c.vec.frames[i], px = this.pixel(c);
      const line = gapLine(f, d.from, d.to, Math.max(24 * px, Number(this.sizeIn.value) * 2), Math.max(1, 2 * px));
      if (line) this.engine.run('Close Gap', (mv) => editFrame(mv, c.id, i, (fr) => addStroke(fr, line)));
      else toast(t('No two line ends near that line. Draw it across the opening.'), 'info', { ms: 2200 });
    } else if (d.kind === 'lasso' && d.pts.length >= 6) {
      const m = this.engine.movie;
      const ring: Array<[number, number]> = [];
      for (let k = 0; k + 1 < d.pts.length; k += 2) ring.push([d.pts[k], d.pts[k + 1]]);
      const ds = m ? fillAllIn(c.vec.frames[i], m.width, m.height, ring, Number(this.gapIn.value)) : [];
      const paint = this.paint('fill');
      if (ds.length) this.engine.run('Fill', (mv) => editFrame(mv, c.id, i, (fr) => ds.reduce((acc, dd) => addFill(acc, this.onObj(c, { id: uid('vp'), d: dd, ...paint })), fr)));
      else toast(t('No closed area in the lasso. Close the lines, or choose a larger gap.'), 'info', { ms: 2400 });
    } else if (d.kind === 'shape') {
      const px = this.pixel(c);
      if (Math.hypot(d.to[0] - d.from[0], d.to[1] - d.from[1]) < 3 * px) { this.schedule(); return; }
      const s = shapeFromDrag(d.shape, d.from, d.to, d.shift, d.alt, this.shapeOpts());
      // closed shapes fill with the Fill color and outline with the Stroke color; a line has a stroke only
      const line = this.paint('line'), area = this.paint('fill');
      const grad = area.style === undefined ? this.gradFor(s.pts, s.closed) : undefined;
      const p = this.onObj(c, { ...newPath(s.pts, s.closed, { stroke: line.color, width: Number(this.sizeIn.value), ...(s.closed ? { fill: area.color } : {}) }), ...this.strokeStyle(), ...(grad ? { grad } : {}), ...(line.style !== undefined ? { lineStyle: line.style } : {}), ...(s.closed && area.style !== undefined ? { fillStyle: area.style } : {}) });
      const label = TOOLS.find(([id]) => id === d.shape)?.[2].split(':')[0] ?? 'Shape';
      if (this.engine.run(label, (mv) => editFrame(mv, c.id, i, (fr) => addPath(fr, p)))) this.picked = [{ kind: 'path', id: p.id }];
    } else if (d.kind === 'erase' && d.hits.size) {
      const f = c.vec.frames[i];
      const refs: VecRef[] = [...d.hits].map((id) => ({ kind: f.strokes.some((s) => s.id === id) ? 'stroke' : 'fill', id }));
      this.engine.run('Erase Strokes', (mv) => editFrame(mv, c.id, i, (fr) => removeItems(fr, refs)));
    } else if (d.kind === 'marquee') {
      const f = c.vec.frames[i];
      const x0 = Math.min(d.from[0], d.to[0]), y0 = Math.min(d.from[1], d.to[1]), x1 = Math.max(d.from[0], d.to[0]), y1 = Math.max(d.from[1], d.to[1]);
      const inside = (b: { x: number; y: number; w: number; h: number } | null): boolean => !!b && b.x >= x0 && b.y >= y0 && b.x + b.w <= x1 && b.y + b.h <= y1;
      const found: VecRef[] = [...f.fills.filter((x) => inside(fillBounds(x))).map((x): VecRef => ({ kind: 'fill', id: x.id })), ...pathsOf(f).filter((p) => inside(PathTools.box({ ...p, pts: this.pathPoints(c, p) }))).map((p): VecRef => ({ kind: 'path', id: p.id })), ...f.strokes.filter((s) => inside(strokeBounds(s))).map((s): VecRef => ({ kind: 'stroke', id: s.id }))];
      this.picked = d.add ? [...this.picked, ...found.filter((r) => !this.picked.some((p) => p.id === r.id))] : found;
    } else if (d.kind === 'move' || d.kind === 'bend') this.engine.endGesture();
    this.patchBar();
    this.schedule();
  }

  /** The tool in use at the start of the control row, its icon and short name; written only when the tool changes. */
  private shownTool = '';
  private patchCurrent(): void {
    const tool = directMerged() && this.tool === 'points' ? 'direct' : this.tool;
    if (tool === this.shownTool) return;
    this.shownTool = tool;
    const row = TOOLS.find(([id]) => id === tool);
    if (!row) return;
    q(this.bar, '.fm-vec-current-ic').innerHTML = icon(row[1], 16);
    // the short name is the label up to its colon (a full-width one in Chinese and Japanese)
    setText(q(this.bar, '.fm-vec-current-name'), t(row[2]).split(/[:：]/)[0].trim());
    q(this.bar, '.fm-vec-current').title = t(row[2]);
  }

  /** The shape tools' options in the control bar. */
  private shapeOpts(): ShapeOpts {
    const n = (v: string, d: number): number => { const x = Number(q<HTMLInputElement>(this.bar, `[data-v="${v}"]`).value); return Number.isFinite(x) ? x : d; };
    return { radius: Math.max(0, n('radius', 0)), sides: Math.max(3, n('sides', 6)), points: Math.max(3, n('points', 5)), inner: Math.min(0.95, Math.max(0.1, n('inner', 50) / 100)) };
  }

  private sel(v: string): string { return q<HTMLSelectElement | HTMLInputElement>(this.bar, `[data-v="${v}"]`).value; }

  /** The stroke style new paths and shapes take, from the Stroke section; round, solid and centered stay absent. */
  private strokeStyle(width = Number(this.sizeIn.value)): Partial<VecPath> {
    const out: Partial<VecPath> = {};
    const cap = this.sel('cap'), join = this.sel('join'), dash = this.sel('dash'), align = this.sel('align');
    if (cap === 'butt' || cap === 'square') out.cap = cap;
    if (join === 'miter' || join === 'bevel') out.join = join;
    const w = Math.max(1, width);
    if (dash === 'dash') out.dash = [w * 3, w * 2];
    else if (dash === 'dot') { out.dash = [0.01, w * 2]; out.cap = 'round'; }
    else if (dash === 'long') out.dash = [w * 6, w * 3];
    if (align === 'inside' || align === 'outside') out.align = align;
    return out;
  }

  /** A gradient across a shape's box, from the Fill color to the second color, or none for a plain fill. */
  private gradFor(pts: VecAnchor[], closed: boolean): VecGradient | undefined {
    const type = this.sel('grad');
    const b = closed && (type === 'linear' || type === 'radial') ? pathBox(pts, true) : null;
    if (!b || (type !== 'linear' && type !== 'radial')) return undefined;
    const stops = [{ at: 0, color: this.fillIn.value }, { at: 1, color: this.sel('grad2') }];
    return type === 'linear'
      ? { type, x1: b.x, y1: b.y + b.h / 2, x2: b.x + b.w, y2: b.y + b.h / 2, stops }
      : { type, x1: b.x + b.w / 2, y1: b.y + b.h / 2, x2: b.x + b.w, y2: b.y + b.h, stops };
  }

  /** A change in the Stroke section: the picked paths take the new style (and gradient), as one step. */
  private restyle(): void {
    this.patchBar();
    const c = this.content();
    const i = c ? this.index(c) : -1;
    const ids = new Set(this.picked.filter((r) => r.kind === 'path').map((r) => r.id));
    if (!c || i < 0 || !ids.size) return;
    this.engine.run('Stroke Style', (mv) => editFrame(mv, c.id, i, (fr) => ({
      ...fr,
      paths: (fr.paths ?? []).map((p) => {
        if (!ids.has(p.id)) return p;
        const { cap: _c, join: _j, dash: _d, align: _a, grad: _g, ...rest } = p;
        const grad = p.closed ? this.gradFor(this.pathPoints(c, p), true) : undefined;
        return { ...rest, ...this.strokeStyle(p.width ?? 4), ...(grad ? { grad, fill: p.fill ?? this.fillIn.value } : {}) };
      }),
    })));
  }

  /** Snap on or off (the magnet in the control bar, or ;), kept between visits. */
  private snapOn = (() => { try { return localStorage.getItem('formmorpheus.vecSnap') !== '0'; } catch { return true; } })();
  /** How far Snap reaches (Low, Medium, High beside the magnet), kept between visits. */
  private snapLevel: SnapLevel = (() => { try { const v = localStorage.getItem('formmorpheus.vecSnapLevel'); return isSnapLevel(v) ? v : 'medium'; } catch { return 'medium' as SnapLevel; } })();
  /** The point the last press or drag snapped to, ringed on the overlay. */
  private snapHit: [number, number] | null = null;

  private snapReach(c: Content): number { return SNAP_REACH[this.snapLevel] * this.pixel(c); }

  private snapped(c: Content, at: [number, number]): [number, number] {
    this.snapHit = null;
    const m = this.engine.movie, i = this.index(c);
    if (!this.snapOn || !m || !c.vec || i < 0) return at;
    const corners: Array<[number, number]> = [];
    for (const x of [0, m.width / 2, m.width]) for (const y of [0, m.height / 2, m.height]) corners.push([x, y]);
    const hit = snapOnFrame(c.vec.frames[i], at, this.snapReach(c), { anchors: (p) => this.pathPoints(c, p), extra: corners });
    this.snapHit = hit?.pt ?? null;
    return hit?.pt ?? at;
  }

  private snappedLine(c: Content, at: [number, number], own?: [number, number]): [number, number] | null {
    this.snapHit = null;
    const i = this.index(c);
    if (!this.snapOn || !c.vec || i < 0) return null;
    const hit = snapOnFrame(c.vec.frames[i], at, this.snapReach(c), { anchors: (p) => this.pathPoints(c, p), extra: own ? [own] : [], lines: true });
    this.snapHit = hit?.pt ?? null;
    return hit?.pt ?? null;
  }

  private setSnapLevel(v: string): void {
    if (!isSnapLevel(v) || v === this.snapLevel) return;
    this.snapLevel = v;
    try { localStorage.setItem('formmorpheus.vecSnapLevel', v); } catch { /* this visit only */ }
    this.patchBar();
  }

  private toggleSnap(): void {
    this.snapOn = !this.snapOn;
    try { localStorage.setItem('formmorpheus.vecSnap', this.snapOn ? '1' : '0'); } catch { /* this visit only */ }
    this.patchBar();
  }

  /** Eyedropper: the colors (and a path's width) of what is under the press become the swatches and Size. */
  private sample(f: VecFrame, at: [number, number], px: number): void {
    const r = this.hit(f, at[0], at[1], 4 * px);
    if (!r) { toast(t('Click a line, a fill or a path to take its colors.'), 'info', { ms: 1800 }); return; }
    if (r.kind === 'stroke') {
      const s = f.strokes.find((x) => x.id === r.id);
      if (s) { this.colorIn.value = s.color; this.sizeIn.value = String(Math.round(s.size)); this.sizeSet = true; this.lineN = s.style ?? null; }
    } else if (r.kind === 'fill') {
      const x = f.fills.find((y) => y.id === r.id);
      if (x) { this.fillIn.value = x.color; this.fillN = x.style ?? null; }
    } else {
      const p = pathsOf(f).find((y) => y.id === r.id);
      if (p) {
        this.lineN = p.lineStyle ?? null;
        if (p.closed) this.fillN = p.fillStyle ?? null;
        if (p.stroke) this.colorIn.value = p.stroke;
        if (p.fill) this.fillIn.value = p.fill;
        if (p.width !== undefined) { this.sizeIn.value = String(Math.round(p.width)); this.sizeSet = true; }
        this.takeStyle(p);
      }
    }
  }

  /** A sampled path's stroke style becomes the one new paths take. */
  private takeStyle(p: VecPath): void {
    const set = (v: string, x: string): void => { q<HTMLSelectElement | HTMLInputElement>(this.bar, `[data-v="${v}"]`).value = x; };
    set('cap', p.dash?.[0] === 0.01 ? 'round' : p.cap ?? 'round');
    set('join', p.join ?? 'round');
    const w = Math.max(1, p.width ?? 4);
    set('dash', !p.dash?.length ? '' : p.dash[0] === 0.01 ? 'dot' : p.dash[0] >= w * 5 ? 'long' : 'dash');
    set('align', p.align ?? 'center');
    set('grad', p.grad?.type ?? '');
    if (p.grad && p.grad.stops.length > 1) { this.fillIn.value = p.grad.stops[0].color; set('grad2', p.grad.stops[p.grad.stops.length - 1].color); }
    this.patchBar();
  }

  /** Fill and Stroke trade colors (Shift+X); picked items keep theirs. */
  private swapColors(): void {
    const f = this.fillIn.value;
    this.fillIn.value = this.colorIn.value;
    this.colorIn.value = f;
  }

  /** The Fill swatch changed: the picked fills, and the fills of the picked closed paths, take it. */
  private refill(): void {
    const c = this.content();
    if (c && !this.picked.length && this.fillN) { this.styleColor(this.fillN, this.fillIn.value); return; }
    if (!c || !this.picked.length) return;
    const i = this.index(c);
    if (i < 0) return;
    const color = this.fillIn.value;
    const fills = this.picked.filter((r) => r.kind === 'fill');
    const paths = new Set(this.picked.filter((r) => r.kind === 'path').map((r) => r.id));
    if (!fills.length && !paths.size) return;
    this.engine.run('Fill', (mv) => editFrame(mv, c.id, i, (fr) => {
      const out = fills.length ? colorItems(fr, fills, color) : fr;
      return { ...out, paths: (out.paths ?? []).map((p) => { if (!paths.has(p.id) || !p.closed) return p; const { fillStyle: _f, ...rest } = p; return { ...rest, fill: color }; }) };
    }));
  }

  private recolor(): void {
    const c = this.content();
    if (c && !this.picked.length && this.lineN) { this.styleColor(this.lineN, this.colorIn.value); return; }
    if (!c || !this.picked.length) return;
    const i = this.index(c);
    if (i < 0) return;
    // the Stroke swatch colors lines and paths; fills take the Fill swatch
    const refs = this.picked.filter((r) => r.kind !== 'fill'), color = this.colorIn.value;
    if (!refs.length) return;
    this.engine.run('Color', (mv) => editFrame(mv, c.id, i, (fr) => colorItems(fr, refs, color)));
  }

  private barClick(e: MouseEvent): void {
    const tgt = e.target as HTMLElement;
    const tool = tgt.closest<HTMLElement>('[data-tool]')?.dataset.tool as VecTool | undefined;
    if (tool) { this.setTool(tool); return; }
    const op = tgt.closest<HTMLElement>('[data-op]')?.dataset.op as AreaOp | undefined;
    if (op) { this.areaOp(op); return; }
    const xact = tgt.closest<HTMLButtonElement>('[data-xact]');
    if (xact && !xact.disabled && xact.dataset.xact) { this.itemAction(xact.dataset.xact); return; }
    const opt = tgt.closest<HTMLElement>('[data-opt]')?.dataset.opt as keyof typeof this.brushOpt | undefined;
    if (opt) { this.brushOpt[opt] = !this.brushOpt[opt]; this.saveBrush(); this.patchBar(); return; }
    const act = tgt.closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'swapcolors') { this.swapColors(); return; }
    if (act === 'snap') { this.toggleSnap(); return; }
    if (act === 'done') this.close();
    else if (act === 'delete') this.deletePicked();
    else if (act === 'topath') this.toPath();
    else if (act === 'onion') { this.onion = !this.onion; this.patchBar(); this.schedule(); }
    else if (act === 'light') { this.light = !this.light; this.patchBar(); this.schedule(); }
    else if (act === 'holdless' || act === 'holdmore') this.nudgeHold(act === 'holdmore' ? 1 : -1);
    else if (act === 'tween') this.inbetween();
    else if (act === 'reverse') { const c = this.content(); if (c?.vec && c.vec.frames.length > 1) this.engine.run('Reverse Drawings', (mv) => withDoc(mv, c.id, (doc) => reverseDrawings(doc))); }
    else if (act === 'dock') { this.layout.dock.toggle(); this.patchBar(); }
    else if (act === 'plainline') { this.lineN = null; this.patchBar(); }
    else if (act === 'plainfill') { this.fillN = null; this.patchBar(); }
    else if (act === 'animpts') this.toggleAnimPoints();
    else if (act === 'unkey') this.removePointKeys();
    else if (act === 'prev' || act === 'next') this.step(act === 'prev' ? -1 : 1);
    else if (act === 'blank' || act === 'copy') this.newDrawing(act === 'copy');
  }

  areaOp(op: AreaOp): void {
    const c = this.content();
    if (!c || this.picked.length < 2) return;
    const i = this.index(c);
    if (i < 0 || !c.vec) return;
    const res = combine(c.vec.frames[i], this.picked, op);
    if (!res) return;
    const label = OPS.find(([o]) => o === op)?.[1] ?? 'Combine';
    // paths combined stay paths, so the result can still be edited point by point
    const asPaths = this.picked.some((r) => r.kind === 'path') && res.id;
    const fl = asPaths ? res.frame.fills.find((x) => x.id === res.id) : null;
    const line = pathsOf(c.vec.frames[i]).find((p) => this.picked.some((r) => r.kind === 'path' && r.id === p.id) && p.stroke);
    const made = fl ? fillToPaths(fl).map((pc) => {
      const p = newPath(pc.pts, pc.closed, { fill: fl.color, ...(line?.stroke ? { stroke: line.stroke, width: line.width } : {}) });
      if (fl.alpha !== undefined) p.alpha = fl.alpha;
      return p;
    }) : [];
    const frame = fl ? made.reduce((acc, p) => addPath(acc, p), removeItems(res.frame, [{ kind: 'fill', id: fl.id }])) : res.frame;
    if (this.engine.run(label, (mv) => editFrame(mv, c.id, i, () => frame))) this.picked = fl ? made.map((p) => ({ kind: 'path' as const, id: p.id })) : res.id ? [{ kind: 'fill', id: res.id }] : [];
    this.patchBar();
  }

  /** The picked brush strokes become closed paths of their outline, and the picked fills paths of their own outlines. */
  toPath(): void {
    const c = this.content();
    const i = c ? this.index(c) : -1;
    if (!c || !c.vec || i < 0 || !this.picked.length) return;
    const f = c.vec.frames[i], px = this.pixel(c);
    const made: VecPath[] = [], gone: VecRef[] = [];
    for (const r of this.picked) {
      if (r.kind === 'stroke') {
        const s = f.strokes.find((x) => x.id === r.id);
        const p = s ? strokeToPath(s, 1.5 * px) : null;
        if (p) { const np = newPath(p.pts, true, { fill: p.fill }); if (p.alpha !== undefined) np.alpha = p.alpha; made.push(np); gone.push(r); }
      } else if (r.kind === 'fill') {
        const fl = f.fills.find((x) => x.id === r.id);
        if (!fl) continue;
        for (const piece of fillToPaths(fl)) made.push(newPath(piece.pts, piece.closed, { fill: fl.color }));
        gone.push(r);
      }
    }
    if (!made.length) { toast(t('Pick brush strokes or fills to turn into paths.'), 'info', { ms: 2200 }); return; }
    if (this.engine.run('To Path', (mv) => editFrame(mv, c.id, i, (fr) => made.reduce((acc, p) => addPath(acc, p), removeItems(fr, gone))))) {
      this.picked = made.map((p) => ({ kind: 'path' as const, id: p.id }));
      this.setTool('direct');
    }
  }

  private deletePicked(): void {
    const c = this.content();
    if (!c || !this.picked.length) return;
    const i = this.index(c);
    if (i < 0) return;
    const refs = this.picked;
    this.picked = [];
    this.engine.run('Delete Strokes', (mv) => editFrame(mv, c.id, i, (fr) => removeItems(fr, refs)));
  }

  /** Goes to the start of the drawing before or after the one under the Playhead. */
  step(dir: -1 | 1): void {
    const c = this.content();
    if (!c || !c.vec) return;
    const i = this.index(c);
    const to = Math.max(0, Math.min(c.vec.frames.length - 1, (i < 0 ? 0 : i) + dir));
    const start = vecStarts(c.vec)[to];
    this.engine.stop();
    this.engine.seek(Math.max(c.start, Math.min(c.start + c.duration - 1, c.start + start - c.offset)));
  }

  /** A new drawing at the Playhead: empty (F7), or a copy of the one showing (F6). */
  newDrawing(copy: boolean): void {
    const c = this.content();
    if (!c || !c.vec) return;
    const local = this.localOf(c);
    if (local < 0 || local >= c.duration) { toast(t('Move the Playhead into the block first.'), 'info', { ms: 1600 }); return; }
    const res = insertDrawing(c.vec, srcFrame(c, local), copy);
    if (!res) { toast(t('A drawing already starts here. Move the Playhead to where the new one should begin.'), 'info', { ms: 2400 }); return; }
    this.engine.run(copy ? 'Copy Drawing' : 'New Drawing', (mv) => withDoc(mv, c.id, () => res.doc));
  }

  private key(e: KeyboardEvent): void {
    if (!this.id || e.defaultPrevented) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    // Copy, Cut, Paste and Duplicate of the drawing's own items, ahead of the app's own (which work on blocks)
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && ['c', 'x', 'v', 'd'].includes(e.key.toLowerCase())) {
      if (this.clipAction(e.key.toLowerCase())) { e.preventDefault(); e.stopPropagation(); this.patchBar(); this.schedule(); }
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (this.paths.key(e, this.tool)) { e.preventDefault(); e.stopPropagation(); return; }
    if (this.tool === 'magnet' && this.magnet.key(e)) { e.preventDefault(); e.stopPropagation(); return; }
    if (e.shiftKey && e.key.toLowerCase() === 'k') { this.toggleAnimPoints(); e.preventDefault(); e.stopPropagation(); return; }
    if (e.shiftKey && e.key.toLowerCase() === 'x') { this.swapColors(); e.preventDefault(); e.stopPropagation(); return; }
    if (e.key === ';' && !e.ctrlKey && !e.metaKey) { this.toggleSnap(); e.preventDefault(); e.stopPropagation(); return; }
    // with one Direct Selection tool (Settings), A is that tool for paths and drawn lines alike
    if (!e.shiftKey && e.key.toLowerCase() === 'a' && directMerged()) { this.setTool('direct'); e.preventDefault(); e.stopPropagation(); return; }
    if (e.key.toLowerCase() === 'q') { if (!e.repeat) this.startFlip(); e.preventDefault(); e.stopPropagation(); return; }
    const hit = TOOLS.find(([, , , k]) => k !== '' && k.toLowerCase() === e.key.toLowerCase());
    if (hit) { this.setTool(hit[0]); e.preventDefault(); e.stopPropagation(); return; }
    if (e.key === 'Escape' || e.key === 'Enter') { this.close(); e.preventDefault(); e.stopPropagation(); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && this.picked.length) { this.deletePicked(); e.preventDefault(); e.stopPropagation(); return; }
    if (e.key === 'F7') { this.newDrawing(false); e.preventDefault(); e.stopPropagation(); return; }
    if (e.key === 'F6') { this.newDrawing(true); e.preventDefault(); e.stopPropagation(); return; }
    if (e.key === ',' || e.key === '.') { this.step(e.key === ',' ? -1 : 1); e.preventDefault(); e.stopPropagation(); }
  }
}

let probeCtx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null = null;
function probe(): CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null {
  if (!probeCtx) probeCtx = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(1, 1).getContext('2d') : document.createElement('canvas').getContext('2d');
  return probeCtx;
}
