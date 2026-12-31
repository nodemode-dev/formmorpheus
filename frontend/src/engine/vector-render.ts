// A Vector block's drawing at a frame, drawn and bounded with formvector: the drawing that shows, its animated paths
// posed and its keyed colors applied, then the library's own renderer, layer by layer (a layer with clipBelow, the
// 0.83.0 object-layer clip, is masked by the one below it there). Pure apart from the canvas it is given; no DOM.
import { penBounds, visualBounds } from '@formai/vector/engine/bounds';
import { isEmptyRect } from '@formai/vector/engine/geometry';
import { hitTest } from '@formai/vector/engine/hit';
import { penFor, type Pen } from '@formai/vector/engine/pen';
import { renderNodes, type RenderContext } from '@formai/vector/engine/render';
import { enableLineBoil, setBoilFrame } from '@formai/vector/extras/styles/kinds';
import { setDrawStyles, type DrawStyleOf } from '@formai/vector/extras/styles/list';
import { boilName, boilStylesAt, type BoilDraft } from './vector-boil';
import type { Doc, LayerNode, Rect, VNode } from '@formai/vector/engine/types';
import { bonePose } from './bone-pose';
import { bendsShapes } from './bones';
import { animate, laneOf } from './keys';
import { cutsOf, warpCarry } from './bend-paths';
import { meshCarry, meshFirst, meshPose, rimPath, type Carry } from './mesh-draw';
import { unwarped } from './warp-draw';
import { bendsPaths, meshLayers } from './vector-mesh';
import { srcFrame } from './retime';
import { ownMatrix } from './transform';
import type { PartFit } from './bone-parts';
import type { Content, Movie, Pose, Rig } from './types';
import { recolorLayers, swatchesAt } from './vector-colors';
import { libraryDoc, vecIndexAt, vecStarts, type VectorDoc } from './vector-doc';
import { poseLayers } from './vector-keys';
import { bendLayers, fitsOfLayers, meshedBones, reachAcross, shapeMaps, shapesHeld, shapesIn, shapeWith, weighedPoints, type Moved, type ShapeHeld, type ShapeMap } from './vector-bones';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

import { vectorHooks, type Box4, type GroupBones } from './vector-hooks';

export type { Box4 };

/** The drawing a block shows at its own local frame: its index, the frame of that drawing, and its layers as posed. `cuts`: the outlines a Mesh cuts it out by, a set for each Mesh. */
export interface DrawingAt { vec: VectorDoc; index: number; t: number; layers: LayerNode[]; cuts?: number[][][] }

export function drawingAt(c: Content, local: number): DrawingAt | null {
  if (c.kind !== 'vector' || !c.vec) return null;
  const src = srcFrame(c, local), i = vecIndexAt(c.vec, src);
  if (i < 0) return null;
  const t = Math.max(0, Math.floor(src) - (vecStarts(c.vec)[i] ?? 0));
  const swatches = swatchesAt(c, local);
  const layers = recolorLayers(poseLayers(c.vec.frames[i].layers, t), c.vec.swatches, swatches);
  return { vec: c.vec, index: i, t, layers };
}

enableLineBoil(true);

const docs = new WeakMap<LayerNode[], { vec: VectorDoc; doc: Doc }>();

/** The library document for a set of posed layers of block `vec`, kept while both stay the same objects. */
export function docFor(vec: VectorDoc, layers: LayerNode[], movie?: { width: number; height: number }): Doc {
  const hit = docs.get(layers);
  if (hit && hit.vec === vec) return hit.doc;
  const doc = libraryDoc(vec, layers, movie?.width ?? 1920, movie?.height ?? 1080);
  docs.set(layers, { vec, doc });
  return doc;
}

const noAssets = (): CanvasImageSource | null => null;

function surface(ctx: Ctx): { canvas: OffscreenCanvas | HTMLCanvasElement; ctx: Ctx } {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  const canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const s = canvas.getContext('2d') as Ctx;
  s.setTransform(ctx.getTransform());
  s.globalAlpha = 1;
  return { canvas, ctx: s };
}

function blit(ctx: Ctx, from: { canvas: OffscreenCanvas | HTMLCanvasElement }): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(from.canvas, 0, 0);
  ctx.restore();
}

const drawList = (ctx: Ctx, list: VNode[], rc: RenderContext): void => renderNodes(ctx as CanvasRenderingContext2D, list, rc);

/**
 * Draws layers of block `vec` in movie pixels on `ctx` (whose transform maps movie pixels to the canvas). `tint`
 * paints everything in that color, for onion skins. Lines are as wide all round in a block that is wider than it is high
 * or slanted (formvector engine/pen.ts); `seen` is how the block lies on the Stage where that transform does not say it.
 */
export function drawLayers(ctx: Ctx, vec: VectorDoc, layers: LayerNode[], opts: { tint?: string; movie?: { width: number; height: number }; seen?: readonly number[] | null } = {}): void {
  const doc = docFor(vec, layers, opts.movie);
  const m = ctx.getTransform();
  const rc: RenderContext = { doc, scale: Math.hypot(m.a, m.b) || 1, outline: false, assets: noAssets, pen: penFor(opts.seen ?? [m.a, m.b, m.c, m.d]) };
  if (!opts.tint) { drawList(ctx, layers, rc); return; }
  const s = surface(ctx);
  drawList(s.ctx, layers, rc);
  s.ctx.save();
  s.ctx.setTransform(1, 0, 0, 1, 0, 0);
  s.ctx.globalCompositeOperation = 'source-in';
  s.ctx.fillStyle = opts.tint;
  s.ctx.fillRect(0, 0, s.canvas.width, s.canvas.height);
  s.ctx.restore();
  blit(ctx, s);
}

/** The boil frame and draw styles the Vector Studio keeps for its own canvas; a block drawn on the Stage puts them back after. */
let held: { frame: number; styles: DrawStyleOf | null } = { frame: 0, styles: null };

/** The Vector Studio's block at its own frame: its Line boil step and keyed styles for the Studio's canvas, with `draft` the palette being edited on the objects it is for (0.98.0, 0.99.1). */
export function holdBoil(c: Content | null, local: number, draft: BoilDraft | null = null): void {
  const at = c ? drawingAt(c, local) : null;
  held = { frame: Math.max(0, Math.floor(local)), styles: c && at ? boilStylesAt(c, local, at.vec.frames[at.index].layers, draft) : null };
  setBoilFrame(held.frame);
  setDrawStyles(held.styles);
}

const boxIn = (vec: VectorDoc, layers: LayerNode[]) => (n: VNode): Rect => visualBounds(docFor(vec, layers), n);

/** How a drawing's own bones move its shapes once its Mesh has bent them; null without a Mesh that does. */
const ownMoved = (c: Content, local: number, pose: Pose | null): Moved | null => (c.mesh && c.rig && bendsShapes(c) ? meshedBones(c.rig, pose, meshFirst(meshPose(c, laneOf(c, 'mesh'), local, pose))) : null);

/** The Warp or Distort of a block at its own frame, where it bends the paths. */
const ownWarp = (c: Content, local: number): Carry[] => { const by = unwarped(c) === c ? null : warpCarry(animate(c, local)); return by ? [by] : []; };

/** The drawing a block shows with its bones at work, and those of its group (`by`): the same as drawingAt() for one without bones, or whose picture bends as a whole. `after`: what bends its paths once its bones and Mesh have; its own Warp or Distort unless given. */
export function bentAt(c: Content, local: number, pose: Pose | null = bendsShapes(c) ? bonePose(c, local) : null, by: GroupBones | null = null, after: Carry[] = ownWarp(c, local)): DrawingAt | null {
  let at = drawingAt(c, local);
  if (!at) return at;
  const stored = at.vec.frames[at.index].layers;
  const moved = ownMoved(c, local, pose);
  if (c.rig && (pose || moved) && bendsShapes(c)) at = { ...at, layers: bendLayers(c.rig, stored, at.layers, pose, boxIn(at.vec, at.layers), moved) };
  const on = c.mesh ? meshCarry(meshPose(c, laneOf(c, 'mesh'), local, null)) : null, list = on ? [on, ...after] : after, { vec } = at;
  if (list.length) at = { ...at, layers: list.reduce((l, one) => (one.still ? l : meshLayers(l, one, boxIn(vec, l))), at.layers), cuts: cutsOf(list) };
  return by ? { ...at, layers: bendLayers(by.rig, stored, at.layers, null, boxIn(at.vec, at.layers), by.moved) } : at;
}

/** Every point of a drawing with its place at rest and how far bone index `bone` moves it (weighedPoints). */
export function pointsOf(c: Content, local: number, bone: number, of: { held?: GroupBones | null; shape?: string | null; ids?: string[]; ends?: number[] } = {}): Float32Array | null {
  const at = drawingAt(c, local), rig = of.held?.rig ?? c.rig;
  return at && rig ? weighedPoints(rig, at.vec.frames[at.index].layers, at.layers, of.held ? null : bonePose(c, local), bone, boxIn(at.vec, at.layers), of.held?.moved ?? ownMoved(c, local, bonePose(c, local)), of.shape ?? null, of.ids ?? null, of.ends ?? null) : null;
}

const keys = new WeakMap<LayerNode[], string>();
let lastKey = 0;

function keyOf(c: Content, local: number): string {
  const at = drawingAt(c, local);
  if (!at || !layersBox(at.vec, at.layers)) return '';
  let k = keys.get(at.layers);
  if (!k) { k = String(++lastKey); keys.set(at.layers, k); }
  return k;
}

const lies = new WeakMap<Rig, WeakMap<LayerNode[], PartFit[]>>();

function fitAt(c: Content, local: number, rig: Rig): PartFit[] | null {
  const at = drawingAt(c, local);
  if (!at) return null;
  const stored = at.vec.frames[at.index].layers;
  let of = lies.get(rig);
  if (!of) { of = new WeakMap(); lies.set(rig, of); }
  let fit = of.get(stored);
  if (!fit) { fit = fitsOfLayers(rig, stored, boxIn(at.vec, stored)); of.set(stored, fit); }
  return fit;
}

function reachAt(c: Content, local: number, bone: number, by: GroupBones | null = null, shape: string | null = null): number {
  const at = drawingAt(c, local), rig = by?.rig ?? c.rig;
  return at && rig ? reachAcross(rig, at.vec.frames[at.index].layers, bone, boxIn(at.vec, at.layers), shape) : 0;
}

function mapsAt(c: Content, local: number, bone: number, of: { held?: GroupBones | null; shape?: string | null } = {}): ShapeMap[] {
  const at = drawingAt(c, local), rig = of.held?.rig ?? c.rig;
  return at && rig ? shapeMaps(rig, at.vec.frames[at.index].layers, at.layers, of.held ? null : bonePose(c, local), bone, boxIn(at.vec, at.layers), of.held?.moved ?? ownMoved(c, local, bonePose(c, local)), of.shape ?? null) : [];
}

function holdsAt(c: Content, local: number, by: GroupBones | null = null): ShapeHeld[] {
  const at = drawingAt(c, local), rig = by?.rig ?? c.rig;
  return at && rig ? shapesHeld(rig, at.vec.frames[at.index].layers, at.layers, boxIn(at.vec, at.layers)) : [];
}

const shapesAt = (c: Content, local: number): { id: string; name: string; deep: number }[] => { const at = drawingAt(c, local); return at ? shapesIn(at.layers) : []; };

function shapeAt(c: Content, local: number, x: number, y: number, slop: number, by: GroupBones | null = null): string | null {
  const at = bentAt(c, local, undefined, by), hit = at ? hitTest(docFor(at.vec, at.layers), { x, y }, { tol: Math.max(0.5, slop), outline: false, pen: ownPen(c, local) }) : null;
  return at && hit ? shapeWith(at.layers, hit.id) : null;
}

/** Draws what block `c` shows at its own local frame `local`. */
export function drawVector(ctx: Ctx, c: Content, local: number, movie?: Movie, pose?: Pose | null, by: GroupBones | null = null, seen: readonly number[] | null = null, after?: Carry[]): void {
  const at = bentAt(c, local, pose, by, after);
  if (!at) return;
  setBoilFrame(local);
  setDrawStyles(boilStylesAt(c, local, at.vec.frames[at.index].layers));
  if (at.cuts?.length) { ctx.save(); for (const rim of at.cuts) ctx.clip(rimPath(rim)); }
  try { drawLayers(ctx, at.vec, at.layers, { movie, seen }); } finally { if (at.cuts?.length) ctx.restore(); setBoilFrame(held.frame); setDrawStyles(held.styles); }
}

/** The pen of a block's lines at a frame, from its own scale and skew; null when they are even. */
const ownPen = (c: Content, local: number): Pen | null => penFor(ownMatrix(animate(c, local), { width: 0, height: 0 } as Movie));

const boxes = new WeakMap<LayerNode[], { key: string; box: Box4 | null }>();

/** The box of a set of posed layers: shown items only, gap lines left out; null when nothing is drawn. `pen`: the pen its lines are drawn with. */
export function layersBox(vec: VectorDoc, layers: LayerNode[], pen: Pen | null = null): Box4 | null {
  const have = boxes.get(layers), key = pen?.key ?? '';
  if (have && have.key === key) return have.box;
  const doc = docFor(vec, layers);
  let out: Box4 | null = null;
  const walk = (list: VNode[]): void => {
    for (const n of list) {
      if (n.hidden) continue;
      if (n.kind === 'layer') { walk(n.children); continue; }
      if ((n.kind === 'path' || n.kind === 'stroke') && n.guide) continue;
      const b = penBounds(doc, n, pen);
      if (isEmptyRect(b) || !Number.isFinite(b.w) || !Number.isFinite(b.h)) continue;
      out = out ? [Math.min(out[0], b.x), Math.min(out[1], b.y), Math.max(out[2], b.x + b.w), Math.max(out[3], b.y + b.h)] : [b.x, b.y, b.x + b.w, b.y + b.h];
    }
  };
  walk(layers);
  boxes.set(layers, { key, box: out });
  return out;
}

/**
 * Whether Vector block `c` paints point (x, y) of its picture space at its own local frame `local`, within `slop` movie
 * pixels, by the library's hit test (hidden layers left out, locked ones counted). Content of another kind: true.
 */
export function vectorPaints(c: Content, local: number, x: number, y: number, slop: number): boolean {
  const at = bentAt(c, local);
  if (!at) return c.kind !== 'vector';
  return !!hitTest(docFor(at.vec, at.layers), { x, y }, { tol: Math.max(0.5, slop), outline: false, pen: ownPen(c, local) });
}

/** What a Vector block draws at its own local frame `local`; null for other content and for a blank drawing. */
export function vectorBox(c: Content, local: number): Box4 | null {
  const at = bentAt(c, local);
  return at ? layersBox(at.vec, at.layers, ownPen(c, local)) : null;
}

vectorHooks.points = pointsOf;
vectorHooks.key = keyOf;
vectorHooks.fit = fitAt;
vectorHooks.maps = mapsAt;
vectorHooks.reach = reachAt;
vectorHooks.shapes = shapesAt;
vectorHooks.shapeAt = shapeAt;
vectorHooks.holds = holdsAt;
vectorHooks.bends = bendsPaths;
vectorHooks.draw = drawVector;
vectorHooks.box = vectorBox;
vectorHooks.paints = vectorPaints;
vectorHooks.whose = boilName;
