// A Vector block's layers across all its drawings: every drawing has the same layer tree (ids, names, switches,
// order and nesting) and its own items on it, so a layer is renamed, shown, hidden, locked, added or taken away in
// every drawing at once. The library edits one drawing; these are the block-wide steps the Objects panel takes
// without the Vector studio open. Pure; no DOM.
import type { LayerNode, VNode } from '@formai/vector/engine/types';
import { uid } from './model';
import { BASE_LAYER, GROUP_LAYER, withLayerTree, type VecDrawing, type VectorDoc } from './vector-doc';

const isLayer = (n: VNode): n is LayerNode => n.kind === 'layer';

/** The layers of a drawing for a panel, top first, each with its depth. */
export function layerRows(f: VecDrawing): Array<{ layer: LayerNode; depth: number }> {
  const out: Array<{ layer: LayerNode; depth: number }> = [];
  const walk = (list: VNode[], depth: number): void => {
    for (let k = list.length - 1; k >= 0; k--) {
      const n = list[k];
      if (!isLayer(n)) continue;
      out.push({ layer: n, depth });
      walk(n.children, depth + 1);
    }
  };
  walk(f.layers, 0);
  return out;
}

/** The items (not sub-layers) of layer `id` in drawing `f`, bottom first. */
export function itemsOn(f: VecDrawing, id: string): VNode[] {
  const find = (list: VNode[]): LayerNode | null => { for (const n of list) { if (!isLayer(n)) continue; if (n.id === id) return n; const d = find(n.children); if (d) return d; } return null; };
  return find(f.layers)?.children.filter((n) => !isLayer(n)) ?? [];
}

function mapTree(list: VNode[], fn: (l: LayerNode) => LayerNode): LayerNode[] {
  return list.filter(isLayer).map((l) => fn({ ...l, children: [...l.children.filter((c) => !isLayer(c)), ...mapTree(l.children, fn)] }));
}

/** The same change to the layer tree of every drawing; items stay on their layers (or go to the first one when theirs went). */
function retree(vec: VectorDoc, tree: LayerNode[]): VectorDoc {
  return { ...vec, frames: vec.frames.map((f) => withLayerTree(f, tree)) };
}

export interface LayerPatch { name?: string; hidden?: boolean; locked?: boolean; clipBelow?: boolean; opacity?: number }

export function patchLayer(vec: VectorDoc, id: string, patch: LayerPatch): VectorDoc {
  const model = vec.frames[0]?.layers ?? [];
  const tree = mapTree(model, (l) => {
    if (l.id !== id) return l;
    const n: LayerNode = { ...l };
    if (patch.name !== undefined && patch.name.trim()) n.name = patch.name.trim().slice(0, 80);
    if (patch.hidden !== undefined) n.hidden = patch.hidden || undefined;
    if (patch.locked !== undefined) n.locked = patch.locked || undefined;
    if (patch.opacity !== undefined) n.opacity = Math.max(0, Math.min(1, patch.opacity));
    if (patch.clipBelow !== undefined) n.clipBelow = patch.clipBelow || undefined;
    return n;
  });
  return retree(vec, tree);
}

/** A new empty layer above layer `above` (its sibling), else at the top. */
export function addLayer(vec: VectorDoc, name: string, above?: string): { doc: VectorDoc; id: string } {
  const id = uid('vo');
  const fresh: LayerNode = { id, kind: 'layer', name, children: [], color: '#4f80ff', opacity: 1, blend: 'normal', ap: { items: [], effects: [] }, printable: true };
  const model = vec.frames[0]?.layers ?? [];
  const insert = (list: LayerNode[]): { list: LayerNode[]; done: boolean } => {
    const k = above ? list.findIndex((l) => l.id === above) : -1;
    if (k >= 0) { const out = list.slice(); out.splice(k + 1, 0, fresh); return { list: out, done: true }; }
    let done = false;
    const out = list.map((l) => {
      if (done) return l;
      const r = insert(l.children.filter(isLayer));
      if (!r.done) return l;
      done = true;
      return { ...l, children: [...l.children.filter((c) => !isLayer(c)), ...r.list] };
    });
    return { list: out, done };
  };
  const r = insert(mapTree(model, (l) => l));
  return { doc: retree(vec, r.done ? r.list : [...r.list, fresh]), id };
}

/** Layer `id` taken out of every drawing; its items go to the first layer, its sub-layers move up into its place. */
export function removeLayer(vec: VectorDoc, id: string): VectorDoc {
  const model = vec.frames[0]?.layers ?? [];
  if (model.length === 1 && model[0].id === id) return vec;
  const lift = (list: LayerNode[]): LayerNode[] => list.flatMap((l): LayerNode[] => (l.id === id ? lift(l.children.filter(isLayer)) : [{ ...l, children: [...l.children.filter((c) => !isLayer(c)), ...lift(l.children.filter(isLayer))] }]));
  return retree(vec, lift(model.map((l) => l)));
}

/** Items `ids` of drawing `index` moved onto layer `to`, on top of what it holds. */
export function assignItems(vec: VectorDoc, index: number, ids: readonly string[], to: string): VectorDoc {
  const f = vec.frames[index];
  if (!f) return vec;
  const want = new Set(ids), moved: VNode[] = [];
  const strip = (list: VNode[]): VNode[] => list.flatMap((n): VNode[] => {
    if (isLayer(n)) return [{ ...n, children: strip(n.children) }];
    if (want.has(n.id)) { moved.push(n); return []; }
    return [n];
  });
  const kept = strip(f.layers) as LayerNode[];
  if (!moved.length) return vec;
  const target = (list: VNode[]): VNode[] => list.map((n) => (isLayer(n) ? (n.id === to ? { ...n, children: [...n.children.filter((c) => !isLayer(c)), ...moved, ...n.children.filter(isLayer)] } : { ...n, children: target(n.children) }) : n));
  const layers = target(kept) as LayerNode[];
  return { ...vec, frames: vec.frames.map((x, k) => (k === index ? { ...x, layers } : x)) };
}

export const isBaseLayer = (id: string): boolean => id === BASE_LAYER;

/** Every layer of the tree, with its parent layer's id (null at the top). */
export function layerList(f: VecDrawing | undefined): Array<{ layer: LayerNode; parent: string | null }> {
  const out: Array<{ layer: LayerNode; parent: string | null }> = [];
  const walk = (list: VNode[], parent: string | null): void => { for (const n of list) if (isLayer(n)) { out.push({ layer: n, parent }); walk(n.children, n.id); } };
  if (f) walk(f.layers, null);
  return out;
}

/** Whether layer `id` holds other layers: the 0.91.0 object group. */
export const holdsLayers = (l: LayerNode): boolean => l.children.some(isLayer);

/** One step up (+1) or down (-1) among its siblings. */
export function shiftLayer(vec: VectorDoc, id: string, dir: 1 | -1): VectorDoc {
  const step = (list: LayerNode[]): LayerNode[] => {
    const k = list.findIndex((l) => l.id === id);
    if (k >= 0) { const j = k + dir; if (j < 0 || j >= list.length) return list; const out = list.slice(); [out[k], out[j]] = [out[j], out[k]]; return out; }
    return list.map((l) => ({ ...l, children: [...l.children.filter((c) => !isLayer(c)), ...step(l.children.filter(isLayer))] }));
  };
  return retree(vec, step(mapTree(vec.frames[0]?.layers ?? [], (l) => l)));
}

/** Layers `ids` moved into layer `into` (null: the top level), on top of its own sub-layers, in their order. */
export function nestLayers(vec: VectorDoc, ids: readonly string[], into: string | null): VectorDoc {
  const want = new Set(ids);
  if (into && want.has(into)) return vec;
  const taken: LayerNode[] = [];
  const take = (list: LayerNode[]): LayerNode[] => list.flatMap((l) => (want.has(l.id) ? (taken.push(l), []) : [{ ...l, children: [...l.children.filter((c) => !isLayer(c)), ...take(l.children.filter(isLayer))] }]));
  const rest = take(mapTree(vec.frames[0]?.layers ?? [], (l) => l));
  if (!taken.length) return vec;
  const put = (list: LayerNode[]): LayerNode[] => list.map((l) => (l.id === into ? { ...l, children: [...l.children, ...taken] } : { ...l, children: [...l.children.filter((c) => !isLayer(c)), ...put(l.children.filter(isLayer))] }));
  return retree(vec, into ? put(rest) : [...rest, ...taken]);
}

// ---- the Objects panel's view: object layers and groups as 0.91.0 listed them, '' for the base layer ----

const GROUP = GROUP_LAYER;

export interface ObjLayerView { id: string; name: string; group?: true; parent?: string; hidden?: true; locked?: true; clip?: true }
export interface ItemRef { kind: 'stroke' | 'fill' | 'path'; id: string }

const objIdOf = (id: string): string => (id === BASE_LAYER ? '' : id);
const layerIdOf = (obj: string): string => obj || BASE_LAYER;

const viewOf = (l: LayerNode, parent: string | null): ObjLayerView => ({
  id: l.id, name: l.name ?? '', ...(l.ext?.[GROUP] === true || holdsLayers(l) ? { group: true as const } : {}), ...(parent && parent !== BASE_LAYER ? { parent } : {}),
  ...(l.hidden ? { hidden: true as const } : {}), ...(l.locked ? { locked: true as const } : {}), ...(l.clipBelow ? { clip: true as const } : {}),
});

/** The object layers and groups, bottom first, the base layer left out. */
export function objLayers(vec: VectorDoc): ObjLayerView[] {
  return layerList(vec.frames[0]).filter((x) => x.layer.id !== BASE_LAYER).map((x) => viewOf(x.layer, x.parent));
}

/** Rows for a panel, top first, each layer or group with its depth, the base layer last (layer null). */
export function objRows(vec: VectorDoc): Array<{ layer: ObjLayerView | null; depth: number }> {
  const f = vec.frames[0];
  const out = f ? layerRows(f).filter((r) => r.layer.id !== BASE_LAYER).map((r) => ({ layer: viewOf(r.layer, null), depth: r.depth })) : [];
  const parents = new Map(layerList(f).map((x) => [x.layer.id, x.parent]));
  for (const r of out) if (r.layer) { const p = parents.get(r.layer.id); if (p && p !== BASE_LAYER) r.layer.parent = p; }
  return [...out, { layer: null, depth: 0 }];
}

/** Whether a layer is hidden or locked, itself or through a layer it sits in ('' is the base layer). */
export function objState(vec: VectorDoc, obj: string): { hidden: boolean; locked: boolean } {
  const want = layerIdOf(obj);
  const walk = (list: VNode[], h: boolean, k: boolean): { hidden: boolean; locked: boolean } | null => {
    for (const n of list) {
      if (!isLayer(n)) continue;
      const hh = h || !!n.hidden, kk = k || !!n.locked;
      if (n.id === want) return { hidden: hh, locked: kk };
      const d = walk(n.children, hh, kk);
      if (d) return d;
    }
    return null;
  };
  return (vec.frames[0] && walk(vec.frames[0].layers, false, false)) ?? { hidden: false, locked: false };
}

/** What an item looks like to the panel: a brush stroke, a filled area, or an editable path. */
export function refOf(n: VNode): ItemRef {
  if (n.kind === 'stroke') return { kind: 'stroke', id: n.id };
  const strokes = n.ap.items.some((i) => i.kind === 'stroke' && i.paint.type !== 'none');
  return { kind: strokes ? 'path' : 'fill', id: n.id };
}

const isGuide = (n: VNode): boolean => (n as { guide?: boolean }).guide === true;

/** The items on layer `obj` of drawing `f`, as panel refs (gap lines left out). */
export function itemRefsOn(f: VecDrawing, obj: string): ItemRef[] {
  return itemsOn(f, layerIdOf(obj)).filter((n) => !isGuide(n)).map(refOf);
}

/** The items on layer `obj` and every layer inside it. */
export function itemRefsUnder(f: VecDrawing, obj: string): ItemRef[] {
  const own = layerList(f).find((x) => x.layer.id === layerIdOf(obj))?.layer;
  if (!own) return [];
  const out: ItemRef[] = [];
  const walk = (l: LayerNode): void => { for (const c of l.children) { if (isLayer(c)) walk(c); else if (!isGuide(c)) out.push(refOf(c)); } };
  walk(own);
  return out;
}

export function patchObj(vec: VectorDoc, obj: string, patch: { name?: string; hidden?: boolean; locked?: boolean; clip?: boolean }): VectorDoc {
  const { clip, ...rest } = patch;
  return patchLayer(vec, layerIdOf(obj), { ...rest, ...(clip !== undefined ? { clipBelow: clip } : {}) });
}

/** A new layer or group above `above` (its sibling), else at the top of `parent`, else at the top. */
export function addObjLayer(vec: VectorDoc, name: string, opts: { group?: boolean; parent?: string; above?: string } = {}): { doc: VectorDoc; id: string } {
  let r = addLayer(vec, name, opts.above ? layerIdOf(opts.above) : undefined);
  if (!opts.above && opts.parent) r = { ...r, doc: nestLayers(r.doc, [r.id], opts.parent) };
  if (opts.group) {
    const model = mapTree(r.doc.frames[0]?.layers ?? [], (l) => (l.id === r.id ? { ...l, ext: { ...(l.ext ?? {}), [GROUP]: true } } : l));
    r = { ...r, doc: retree(r.doc, model) };
  }
  return r;
}

/** Layer `id` put into a group (`into`, null for the top) or beside another layer, above or below it. */
export function placeObj(vec: VectorDoc, id: string, at: { into: string | null } | { beside: string; above: boolean }): VectorDoc {
  if ('into' in at) return nestLayers(vec, [id], at.into ? layerIdOf(at.into) : null);
  const beside = layerIdOf(at.beside);
  if (beside === id) return vec;
  let moving: LayerNode | null = null;
  const take = (list: LayerNode[]): LayerNode[] => list.flatMap((l): LayerNode[] => (l.id === id ? ((moving = l), []) : [{ ...l, children: [...l.children.filter((c) => !isLayer(c)), ...take(l.children.filter(isLayer))] }]));
  const rest = take(mapTree(vec.frames[0]?.layers ?? [], (l) => l));
  if (!moving) return vec;
  const m: LayerNode = moving;
  const put = (list: LayerNode[]): LayerNode[] => list.flatMap((l): LayerNode[] => (l.id === beside ? (at.above ? [l, m] : [m, l]) : [{ ...l, children: [...l.children.filter((c) => !isLayer(c)), ...put(l.children.filter(isLayer))] }]));
  return retree(vec, put(rest));
}

/** Items `refs` of drawing `f` moved onto layer `obj`; the drawing with them there. */
export function assignRefs(vec: VectorDoc, f: VecDrawing, refs: readonly { id: string }[], obj: string): VecDrawing {
  const k = vec.frames.indexOf(f);
  if (k < 0) return f;
  return assignItems(vec, k, refs.map((r) => r.id), layerIdOf(obj)).frames[k];
}

export { objIdOf, layerIdOf };

/** A name like `word(n)` that no layer has, n counting up from the number of layers. */
export function nextLayerName(vec: VectorDoc, word: (n: number) => string): string {
  const names = new Set(layerList(vec.frames[0]).map((x) => x.layer.name));
  let n = layerList(vec.frames[0]).length + 1;
  while (names.has(word(n))) n++;
  return word(n);
}
