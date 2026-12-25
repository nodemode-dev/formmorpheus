// A Vector block (Content.kind 'vector') as formvector nodes, project format 2: drawings that hold for a number of
// frames, each with the library's layers; the swatches, patterns and custom styles are the block's, shared by every
// drawing. Which drawing shows when, holds, new drawings, the onion skin plan, and the library document of one
// drawing and back. Pure; no DOM.
import { newDoc } from '@formai/vector/engine/doc';
import { defaultBrushes } from '@formai/vector/engine/starter-brushes';
import type { BrushDef, Doc, LayerNode, PatternDef, Swatch, VNode } from '@formai/vector/engine/types';
import type { BrushStyle } from '@formai/vector/extras/styles/kinds';
import { STYLES_KEY } from '@formai/vector/extras/styles/list';
import { setStrokeKind } from '@formai/vector/extras/vbrush/node';
import { uid } from './model';

// FormMorpheus keeps brush strokes as the library's stroke nodes (formvector 0.2.0 makes them only when asked), in
// every module graph that reads a drawing: the window, the export worker and the tests.
setStrokeKind(true);
import { updateAny } from './group-inner-ops';
import type { Content, Movie } from './types';

/** One drawing of the block, shown for `hold` frames; the last one stays until the block ends. */
export interface VecDrawing { id: string; hold: number; layers: LayerNode[] }

export interface VectorDoc {
  v: 2;
  frames: VecDrawing[];
  swatches: Swatch[];
  patterns: PatternDef[];
  styles: BrushStyle[];
  /** The Paintbrush's brushes, once they are no longer the ones every block starts with (STARTER_BRUSHES). */
  brushes?: BrushDef[];
}

/** The library's starter brushes, the ones a new FormPath document has. Every block has these until it changes them.
 *  Their ids are fixed: a stroke names its brush by id, also in another block and after the movie is opened again. */
export const STARTER_BRUSHES: BrushDef[] = (() => { let n = 0; return defaultBrushes((p) => `${p}-start-${++n}`); })();

/** The id of the layer every drawing starts with, the 0.91.0 base layer. */
export const BASE_LAYER = 'base';

export const baseLayer = (): LayerNode => ({ id: BASE_LAYER, kind: 'layer', name: 'Layer 1', children: [], color: '#4f80ff', opacity: 1, blend: 'normal', ap: { items: [], effects: [] }, printable: true });

/** A drawing with the same layers as `like` (names, switches, order), empty. */
export function emptyDrawing(hold = 1, like?: LayerNode[]): VecDrawing {
  return { id: uid('vf'), hold: Math.max(1, Math.round(hold)), layers: like ? like.map(skeleton) : [baseLayer()] };
}

function skeleton(l: LayerNode): LayerNode {
  return { ...l, children: l.children.filter((c): c is LayerNode => c.kind === 'layer').map(skeleton) };
}

export function newVectorDoc(): VectorDoc {
  const d = newDoc(1, 1);
  return { v: 2, frames: [emptyDrawing(1)], swatches: d.swatches, patterns: [], styles: [] };
}

export function vecStarts(doc: VectorDoc): number[] {
  const out: number[] = [];
  let at = 0;
  for (const f of doc.frames) { out.push(at); at += Math.max(1, f.hold); }
  return out;
}

export function vecIndexAt(doc: VectorDoc | undefined, local: number): number {
  if (!doc || !doc.frames.length) return -1;
  let at = 0;
  for (let i = 0; i < doc.frames.length - 1; i++) {
    at += Math.max(1, doc.frames[i].hold);
    if (local < at) return i;
  }
  return doc.frames.length - 1;
}

const isLayer = (n: VNode): n is LayerNode => n.kind === 'layer';

/** Every node of a drawing that is not a layer, in drawing order. */
export function drawingItems(f: VecDrawing): VNode[] {
  const out: VNode[] = [];
  const walk = (list: VNode[]): void => { for (const n of list) { if (isLayer(n)) walk(n.children); else out.push(n); } };
  walk(f.layers);
  return out;
}

export const isBlankDrawing = (f: VecDrawing): boolean => drawingItems(f).length === 0;

/** Drawing `f` with node `id` (anywhere in it) changed by `fn`; the same drawing when it has no such node. */
export function updateItem(f: VecDrawing, id: string, fn: (n: VNode) => VNode): VecDrawing {
  let hit = false;
  const walk = (list: VNode[]): VNode[] => {
    let any = false;
    const next = list.map((n) => {
      if (n.id === id) { hit = true; const m = fn(n); if (m !== n) any = true; return m; }
      if ('children' in n && Array.isArray(n.children)) { const kids = walk(n.children as VNode[]); if (kids !== n.children) { any = true; return { ...n, children: kids } as VNode; } }
      return n;
    });
    return any ? next : list;
  };
  const layers = walk(f.layers) as LayerNode[];
  return hit && layers !== f.layers ? { ...f, layers } : f;
}

export function editDrawing(movie: Movie, id: string, index: number, fn: (f: VecDrawing) => VecDrawing): Movie {
  return updateAny(movie, id, (c) => {
    const doc = c.vec;
    if (!doc || !doc.frames[index]) return c;
    const next = fn(doc.frames[index]);
    if (next === doc.frames[index]) return c;
    const frames = doc.frames.slice();
    frames[index] = next;
    return { ...c, vec: { ...doc, frames } };
  });
}

export function withDoc(movie: Movie, id: string, fn: (doc: VectorDoc) => VectorDoc): Movie {
  return updateAny(movie, id, (c) => (c.vec ? { ...c, vec: fn(c.vec) } : c));
}

export function docOf(c: Content): VectorDoc {
  return c.vec ?? newVectorDoc();
}

const renumber = (n: VNode): VNode => {
  if (isLayer(n)) return { ...n, children: n.children.map(renumber) };
  const kids = 'children' in n && Array.isArray(n.children) ? { children: (n.children as VNode[]).map(renumber) } : {};
  return { ...n, ...kids, id: uid('vn') } as VNode;
};

/** A new drawing at block frame `local`: the one showing there ends just before, and the new one is empty, or a copy of it. */
export function insertDrawing(doc: VectorDoc, local: number, copy: boolean): { doc: VectorDoc; index: number } | null {
  const i = vecIndexAt(doc, local);
  if (i < 0) return null;
  const k = local - vecStarts(doc)[i];
  if (k <= 0) return null;
  const src = doc.frames[i];
  const last = i === doc.frames.length - 1;
  const hold = last ? 1 : Math.max(1, src.hold - k);
  const fresh: VecDrawing = copy ? { id: uid('vf'), hold, layers: src.layers.map((l) => renumber(dropKeys(l)) as LayerNode) } : emptyDrawing(hold, src.layers);
  const frames = doc.frames.slice();
  frames[i] = { ...src, hold: k };
  frames.splice(i + 1, 0, fresh);
  return { doc: { ...doc, frames }, index: i + 1 };
}

/** Point keys belong to the drawing they were made in; a copy starts still. */
function dropKeys(n: VNode): VNode {
  if (isLayer(n)) return { ...n, children: n.children.map(dropKeys) };
  if (!n.ext?.[POINT_KEYS]) return n;
  const { [POINT_KEYS]: _k, ...ext } = n.ext;
  return { ...n, ext: Object.keys(ext).length ? ext : undefined };
}

/** Every drawing and node renumbered (a pasted or duplicated block must not share ids); layer ids stay, as they are per block. */
export function freshIds(doc: VectorDoc): VectorDoc {
  return { ...doc, frames: doc.frames.map((f) => ({ ...f, id: uid('vf'), layers: f.layers.map((l) => renumber(l) as LayerNode) })) };
}

/** Drawing `i` held for `hold` frames (at least 1). */
export function setHold(doc: VectorDoc, i: number, hold: number): VectorDoc {
  const f = doc.frames[i];
  const h = Math.max(1, Math.min(9999, Math.round(hold)));
  if (!f || f.hold === h) return doc;
  return { ...doc, frames: doc.frames.map((x, k) => (k === i ? { ...x, hold: h } : x)) };
}

/** The drawings in the opposite order, each keeping its own hold, so the action plays backward. */
export function reverseDrawings(doc: VectorDoc): VectorDoc {
  if (doc.frames.length < 2) return doc;
  return { ...doc, frames: doc.frames.slice().reverse() };
}

export interface OnionSkin { index: number; side: 'back' | 'fore'; alpha: number }

/** The drawings the onion skin shows around drawing `i` of `count`, furthest first, each step fainter. */
export function onionPlan(i: number, count: number, back: number, fore: number, opacity: number): OnionSkin[] {
  const out: OnionSkin[] = [];
  const fade = (step: number, n: number): number => opacity * (1 - (step - 1) / (n + 1));
  for (let s = Math.max(0, back); s >= 1; s--) if (i - s >= 0) out.push({ index: i - s, side: 'back', alpha: fade(s, back) });
  for (let s = Math.max(0, fore); s >= 1; s--) if (i + s < count) out.push({ index: i + s, side: 'fore', alpha: fade(s, fore) });
  return out;
}

/** Where a node keeps its point keys (engine/vector-keys.ts). */
export const POINT_KEYS = 'formmorpheus.keys';

/**
 * The library document of drawing `layers` of block `vec`, in movie pixels: one artboard the movie's size at 0, 0,
 * the block's swatches, patterns, brushes and custom styles. `title` names it.
 */
export function libraryDoc(vec: VectorDoc, layers: LayerNode[], width: number, height: number, title = 'Drawing'): Doc {
  const d = newDoc(width, height, { title, units: 'px' });
  return {
    ...d,
    artboards: [{ ...d.artboards[0], id: 'movie', name: title, x: 0, y: 0 }],
    layers,
    swatches: vec.swatches,
    patterns: vec.patterns,
    brushes: vec.brushes ?? STARTER_BRUSHES,
    ...(vec.styles.length ? { ext: { [STYLES_KEY]: vec.styles } } : {}),
  };
}

const sameBrushes = (a: BrushDef[], b: BrushDef[]): boolean => a === b || (a.length === b.length && a.every((x, i) => x === b[i]));

/** Block parts that a library document carries back: its swatches, patterns, brushes and custom styles. */
export function sharedFrom(vec: VectorDoc, doc: Doc): VectorDoc {
  const raw = doc.ext?.[STYLES_KEY];
  const styles = Array.isArray(raw) ? (raw as BrushStyle[]) : [];
  const kept = sameBrushes(doc.brushes, vec.brushes ?? STARTER_BRUSHES);
  if (kept && doc.swatches === vec.swatches && doc.patterns === vec.patterns && (raw === vec.styles || (!styles.length && !vec.styles.length))) return vec;
  return { ...vec, swatches: doc.swatches, patterns: doc.patterns, styles, ...(kept ? {} : { brushes: doc.brushes }) };
}

interface LayerShape { id: string; layer: LayerNode; kids: LayerShape[] }

const shapeOf = (list: VNode[]): LayerShape[] => list.filter(isLayer).map((l) => ({ id: l.id, layer: l, kids: shapeOf(l.children) }));

/** The node of `layers` with id `id`, a layer, wherever it is. */
function layerIn(layers: VNode[], id: string): LayerNode | null {
  for (const n of layers) {
    if (!isLayer(n)) continue;
    if (n.id === id) return n;
    const hit = layerIn(n.children, id);
    if (hit) return hit;
  }
  return null;
}

/**
 * Drawing `f` with the layer tree of `model` (ids, names, switches, order and nesting), each layer keeping the items
 * `f` had on it. Items on a layer the model no longer has go to the first top-level layer, so a layer deleted while
 * one drawing is open takes nothing away from the others.
 */
export function withLayerTree(f: VecDrawing, model: LayerNode[]): VecDrawing {
  const known = new Set<string>();
  const collect = (s: LayerShape[]): void => { for (const x of s) { known.add(x.id); collect(x.kids); } };
  const shape = shapeOf(model);
  collect(shape);
  const orphans: VNode[] = [];
  const gather = (list: VNode[]): void => {
    for (const n of list) {
      if (!isLayer(n)) continue;
      if (!known.has(n.id)) orphans.push(...n.children.filter((c) => !isLayer(c)));
      gather(n.children);
    }
  };
  gather(f.layers);
  let first = true;
  const build = (s: LayerShape[]): LayerNode[] => s.map((x) => {
    const own = layerIn(f.layers, x.id);
    const items = own ? own.children.filter((c) => !isLayer(c)) : [];
    const extra = first ? orphans : [];
    first = false;
    const { children: _c, ...props } = x.layer;
    return { ...props, children: [...extra, ...items, ...build(x.kids)] } as LayerNode;
  });
  const layers = build(shape);
  return { ...f, layers: layers.length ? layers : [{ ...baseLayer(), children: orphans }] };
}

/** The layer tree of two drawings is the same (ids, names, switches, order), whatever their items. */
export function sameLayerTree(a: LayerNode[], b: LayerNode[]): boolean {
  const sig = (list: VNode[]): string => list.filter(isLayer).map((l) => `${l.id}\u0001${l.name ?? ''}\u0001${l.hidden ? 1 : 0}${l.locked ? 1 : 0}${l.clip ? 1 : 0}${l.clipBelow ? 1 : 0}${l.ext?.[GROUP_LAYER] ? 1 : 0}\u0001${l.opacity}\u0001${l.blend}(${sig(l.children)})`).join(',');
  return sig(a) === sig(b);
}

/** A layer made as an object group (it holds layers, not items), kept so an empty group still shows as one. */
export const GROUP_LAYER = 'formmorpheus.group';

/** The layers of a drawing put back into block `vec` at `index`; a changed layer tree goes to every drawing. */
export function putDrawing(vec: VectorDoc, index: number, layers: LayerNode[]): VectorDoc {
  const old = vec.frames[index];
  if (!old || old.layers === layers) return vec;
  const tree = sameLayerTree(old.layers, layers);
  const frames = vec.frames.map((f, k) => (k === index ? { ...f, layers } : tree ? f : withLayerTree(f, layers)));
  return { ...vec, frames };
}
