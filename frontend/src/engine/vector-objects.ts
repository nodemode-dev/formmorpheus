import { uid } from './model';
import { OpError } from './ops';
import type { VecFill, VecFrame, VecObjLayer, VecPath, VecRef, VecStroke, VectorDoc } from './vector-types';

export const BASE_OBJ = '';

export type VecItem = VecStroke | VecFill | VecPath;

export interface ObjNode { layer: VecObjLayer | null; children: ObjNode[] }

export const objLayers = (doc: VectorDoc): VecObjLayer[] => doc.layers ?? [];

export const hasObjLayers = (doc: VectorDoc | undefined): boolean => !!doc?.layers?.length || !!doc?.base;

export function objOf(doc: VectorDoc, item: { obj?: string }): string {
  const id = item.obj;
  return id && objLayers(doc).some((l) => l.id === id && !l.group) ? id : BASE_OBJ;
}

export function childrenOf(doc: VectorDoc, parent: string | undefined): VecObjLayer[] {
  return objLayers(doc).filter((l) => (l.parent ?? undefined) === parent);
}

/** The tree for drawing, bottom first: the base layer, then the top-level layers and groups with their children. */
export function objTree(doc: VectorDoc): ObjNode[] {
  const build = (parent: string | undefined, seen: Set<string>): ObjNode[] =>
    childrenOf(doc, parent).filter((l) => !seen.has(l.id)).map((l) => {
      const next = new Set(seen).add(l.id);
      return { layer: l, children: l.group ? build(l.id, next) : [] };
    });
  return [{ layer: null, children: [] }, ...build(undefined, new Set())];
}

/** Rows for a panel, top first: each layer or group with its depth (the base layer last, at depth 0). */
export function objRows(doc: VectorDoc): Array<{ layer: VecObjLayer | null; depth: number }> {
  const out: Array<{ layer: VecObjLayer | null; depth: number }> = [];
  const walk = (nodes: ObjNode[], depth: number): void => {
    for (let k = nodes.length - 1; k >= 0; k--) {
      const n = nodes[k];
      if (!n.layer) continue;
      out.push({ layer: n.layer, depth });
      if (n.children.length) walk(n.children, depth + 1);
    }
  };
  walk(objTree(doc), 0);
  out.push({ layer: null, depth: 0 });
  return out;
}

/** Whether an item is hidden or locked through its layer or any group above it. */
export function objState(doc: VectorDoc, objId: string): { hidden: boolean; locked: boolean } {
  if (objId === BASE_OBJ) return { hidden: !!doc.base?.hidden, locked: !!doc.base?.locked };
  let hidden = false, locked = false;
  const byId = new Map(objLayers(doc).map((l) => [l.id, l]));
  let l = objId ? byId.get(objId) : undefined;
  const seen = new Set<string>();
  while (l && !seen.has(l.id)) {
    seen.add(l.id);
    hidden ||= !!l.hidden;
    locked ||= !!l.locked;
    l = l.parent ? byId.get(l.parent) : undefined;
  }
  return { hidden, locked };
}

export function itemsOn(doc: VectorDoc, f: VecFrame, objId: string): VecRef[] {
  const out: VecRef[] = [];
  for (const x of f.fills) if (objOf(doc, x) === objId) out.push({ kind: 'fill', id: x.id });
  for (const x of f.paths ?? []) if (objOf(doc, x) === objId) out.push({ kind: 'path', id: x.id });
  for (const x of f.strokes) if (!x.guide && objOf(doc, x) === objId) out.push({ kind: 'stroke', id: x.id });
  return out;
}

/** A frame with only the items of one layer, in their own order. */
export function frameOn(doc: VectorDoc, f: VecFrame, objId: string): VecFrame {
  const on = (x: { obj?: string }): boolean => objOf(doc, x) === objId;
  return { ...f, fills: f.fills.filter(on), strokes: f.strokes.filter(on), paths: (f.paths ?? []).filter(on) };
}

function withLayers(doc: VectorDoc, layers: VecObjLayer[]): VectorDoc {
  const next: VectorDoc = { ...doc, layers };
  if (!layers.length) delete next.layers;
  return next;
}

function need(doc: VectorDoc, id: string): VecObjLayer {
  const l = objLayers(doc).find((x) => x.id === id);
  if (!l) throw new OpError('That object layer is gone.');
  return l;
}

function under(doc: VectorDoc, id: string, group: string): boolean {
  const byId = new Map(objLayers(doc).map((l) => [l.id, l]));
  let l = byId.get(id);
  const seen = new Set<string>();
  while (l?.parent && !seen.has(l.id)) { seen.add(l.id); if (l.parent === group) return true; l = byId.get(l.parent); }
  return false;
}

/** A new layer or group above `above` (its sibling), else at the top of `parent`. */
export function addObjLayer(doc: VectorDoc, name: string, opts: { group?: boolean; parent?: string; above?: string } = {}): { doc: VectorDoc; id: string } {
  const layers = objLayers(doc).slice();
  const id = uid(opts.group ? 'vg' : 'vo');
  const at = opts.above ? layers.find((l) => l.id === opts.above) : undefined;
  const parent = at ? at.parent : opts.parent;
  const l: VecObjLayer = { id, name, ...(opts.group ? { group: true as const } : {}), ...(parent ? { parent } : {}) };
  const k = at ? layers.indexOf(at) + 1 : layers.length;
  layers.splice(k, 0, l);
  return { doc: withLayers(doc, layers), id };
}

export function patchObj(doc: VectorDoc, id: string, patch: { name?: string; hidden?: boolean; locked?: boolean; clip?: boolean }): VectorDoc {
  need(doc, id);
  return withLayers(doc, objLayers(doc).map((l) => {
    if (l.id !== id) return l;
    const n: VecObjLayer = { ...l };
    if (patch.name !== undefined && patch.name.trim()) n.name = patch.name.trim().slice(0, 80);
    for (const k of ['hidden', 'locked', 'clip'] as const) {
      if (patch[k] === undefined) continue;
      if (patch[k]) n[k] = true;
      else delete n[k];
    }
    return n;
  }));
}

function mapItems(doc: VectorDoc, fn: <T extends VecItem>(x: T) => T): VectorDoc {
  return {
    ...doc,
    frames: doc.frames.map((f) => ({ ...f, fills: f.fills.map(fn), strokes: f.strokes.map(fn), ...(f.paths ? { paths: f.paths.map(fn) } : {}) })),
  };
}

const moved = <T extends VecItem>(x: T, to: string): T => {
  if ((x.obj ?? '') === to) return x;
  const n = { ...x };
  if (to) n.obj = to;
  else delete n.obj;
  return n;
};

/** Removes a layer (its items go to the base layer) or a group (its layers and groups move up into its place). */
export function removeObj(doc: VectorDoc, id: string): VectorDoc {
  const l = need(doc, id);
  const layers = objLayers(doc).filter((x) => x.id !== id).map((x) => {
    if (x.parent !== id) return x;
    const n: VecObjLayer = { ...x };
    if (l.parent) n.parent = l.parent;
    else delete n.parent;
    return n;
  });
  const next = withLayers(doc, layers);
  return l.group ? next : mapItems(next, (x) => ((x.obj ?? '') === id ? moved(x, BASE_OBJ) : x));
}

/** One step up (+1) or down (-1) among its siblings. */
export function shiftObj(doc: VectorDoc, id: string, dir: 1 | -1): VectorDoc {
  const l = need(doc, id);
  const layers = objLayers(doc).slice();
  const sibs = layers.filter((x) => (x.parent ?? '') === (l.parent ?? ''));
  const k = sibs.indexOf(l), other = sibs[k + dir];
  if (!other) return doc;
  const a = layers.indexOf(l), b = layers.indexOf(other);
  layers[a] = other;
  layers[b] = l;
  return withLayers(doc, layers);
}

/** A new group in the place of the uppermost of `ids` (all siblings of one parent), holding them in their order. */
export function groupObjs(doc: VectorDoc, ids: string[], name: string): { doc: VectorDoc; id: string } {
  const picked = ids.map((id) => need(doc, id));
  if (!picked.length) throw new OpError('Pick object layers to group.');
  const parent = picked[0].parent ?? '';
  if (picked.some((l) => (l.parent ?? '') !== parent)) throw new OpError('Only layers side by side in one group can be grouped together.');
  const layers = objLayers(doc).slice();
  const top = Math.max(...picked.map((l) => layers.indexOf(l)));
  const gid = uid('vg');
  const g: VecObjLayer = { id: gid, name, group: true, ...(parent ? { parent } : {}) };
  const out: VecObjLayer[] = [];
  layers.forEach((l, k) => {
    out.push(ids.includes(l.id) ? { ...l, parent: gid } : l);
    if (k === top) out.push(g);
  });
  return { doc: withLayers(doc, out), id: gid };
}

/** The base layer's own Eye and Lock. */
export function patchBase(doc: VectorDoc, patch: { hidden?: boolean; locked?: boolean }): VectorDoc {
  const base: { hidden?: true; locked?: true } = { ...doc.base };
  for (const k of ['hidden', 'locked'] as const) {
    if (patch[k] === undefined) continue;
    if (patch[k]) base[k] = true;
    else delete base[k];
  }
  const next: VectorDoc = { ...doc, base };
  if (!Object.keys(base).length) delete next.base;
  return next;
}

/** What the Objects panel picked to group: layers and groups, the base layer, and strokes, fills and paths of one drawing. */
export interface ObjPick { layers: string[]; base: boolean; refs: VecRef[]; frame: number }

/**
 * A new group holding everything picked: each picked layer or group (one inside another picked one goes with it), a new
 * layer with all of the base layer's items when the base layer is picked, and a new layer with the picked strokes, fills
 * and paths of that drawing. The group sits where the uppermost picked layer was, in that layer's group.
 */
export function groupPick(doc: VectorDoc, pick: ObjPick, names: { group: string; base: string; items: string }): { doc: VectorDoc; id: string } {
  const all = objLayers(doc);
  const ids = pick.layers.filter((id) => all.some((l) => l.id === id));
  const outer = ids.filter((id) => !ids.some((o) => o !== id && under(doc, id, o)));
  if (!outer.length && !pick.base && !pick.refs.length) throw new OpError('Pick layers, groups, strokes, fills or paths to group.');
  const top = outer.map((id) => need(doc, id)).sort((a, b) => all.indexOf(b) - all.indexOf(a))[0];
  let next = addObjLayer(doc, names.group, { group: true, ...(top ? { above: top.id } : {}) });
  const gid = next.id;
  let d = next.doc;
  const at = (id: string): number => all.findIndex((l) => l.id === id);
  for (const id of outer.slice().sort((a, b) => at(a) - at(b))) d = nestObj(d, id, gid);
  if (pick.base) {
    next = addObjLayer(d, names.base, { parent: gid });
    const to = next.id;
    d = mapItems(next.doc, (x) => (objOf(next.doc, x) === BASE_OBJ ? moved(x, to) : x));
  }
  if (pick.refs.length && d.frames[pick.frame]) {
    next = addObjLayer(d, names.items, { parent: gid });
    const to = next.id, nd = next.doc;
    d = { ...nd, frames: nd.frames.map((f, k) => (k === pick.frame ? assignItems(nd, f, pick.refs, to) : f)) };
  }
  return { doc: d, id: gid };
}

/** Moves a layer or group into a group (at its top), or beside another layer or group, above or below it. */
export function placeObj(doc: VectorDoc, id: string, at: { into: string | null } | { beside: string; above: boolean }): VectorDoc {
  if ('into' in at) return nestObj(doc, id, at.into);
  if (at.beside === id) return doc;
  const t = need(doc, at.beside);
  if (under(doc, at.beside, id)) throw new OpError('A group cannot go inside itself.');
  const l = { ...need(doc, id) };
  if (t.parent) l.parent = t.parent;
  else delete l.parent;
  const layers = objLayers(doc).filter((x) => x.id !== id);
  const k = layers.findIndex((x) => x.id === t.id);
  layers.splice(at.above ? k + 1 : k, 0, l);
  return withLayers(doc, layers);
}

/** The strokes, fills and paths of one drawing under a layer, or under every layer inside a group. */
export function itemsUnder(doc: VectorDoc, f: VecFrame, objId: string): VecRef[] {
  const l = objId ? objLayers(doc).find((x) => x.id === objId) : undefined;
  if (!l?.group) return itemsOn(doc, f, objId);
  return objLayers(doc).filter((x) => !x.group && under(doc, x.id, l.id)).flatMap((x) => itemsOn(doc, f, x.id));
}

/** The group's layers and groups take its place, and the group is gone. */
export function ungroupObj(doc: VectorDoc, id: string): VectorDoc {
  const g = need(doc, id);
  if (!g.group) throw new OpError('That is a layer, not a group.');
  return removeObj(doc, id);
}

/** Moves a layer or group into `group` (null: the top level), at its top. */
export function nestObj(doc: VectorDoc, id: string, group: string | null): VectorDoc {
  const l = need(doc, id);
  if (group) {
    const g = need(doc, group);
    if (!g.group) throw new OpError('Only a group can hold layers.');
    if (group === id || under(doc, group, id)) throw new OpError('A group cannot go inside itself.');
  }
  const layers = objLayers(doc).filter((x) => x.id !== id);
  const n: VecObjLayer = { ...l };
  if (group) n.parent = group;
  else delete n.parent;
  layers.push(n);
  return withLayers(doc, layers);
}

/** Puts the picked strokes, fills and paths of a frame on one layer (BASE_OBJ: the base layer). */
export function assignItems(doc: VectorDoc, f: VecFrame, refs: VecRef[], to: string): VecFrame {
  if (to) {
    const l = need(doc, to);
    if (l.group) throw new OpError('Objects go on a layer, not a group.');
  }
  const ids = new Set(refs.map((r) => r.id));
  const fn = <T extends VecItem>(x: T): T => (ids.has(x.id) ? moved(x, to) : x);
  return { ...f, fills: f.fills.map(fn), strokes: f.strokes.map(fn), ...(f.paths ? { paths: f.paths.map(fn) } : {}) };
}

/** A new item drawn while `active` is the chosen layer goes on it; the base layer leaves it as it was. */
export function onLayer<T extends VecItem>(doc: VectorDoc | undefined, item: T, active: string): T {
  if (!active || !doc || !objLayers(doc).some((l) => l.id === active && !l.group)) return item;
  return { ...item, obj: active };
}

export function nextObjName(doc: VectorDoc, word: (n: number) => string): string {
  const names = new Set(objLayers(doc).map((l) => l.name));
  let n = objLayers(doc).filter((l) => !l.group).length + 1;
  while (names.has(word(n))) n++;
  return word(n);
}

/** What a drawing shows, layer by layer, as the renderer and the SVG export walk it: hidden branches dropped. */
export interface PaintNode { frame: VecFrame | null; children: PaintNode[]; clip: boolean; id: string }

export function paintTree(doc: VectorDoc, f: VecFrame): PaintNode[] {
  const walk = (nodes: ObjNode[]): PaintNode[] => {
    const out: PaintNode[] = [];
    for (const n of nodes) {
      if (n.layer ? n.layer.hidden : doc.base?.hidden) continue;
      const id = n.layer?.id ?? BASE_OBJ;
      if (n.layer?.group) out.push({ frame: null, children: walk(n.children), clip: !!n.layer.clip, id });
      else out.push({ frame: frameOn(doc, f, id), children: [], clip: !!n.layer?.clip, id });
    }
    return out;
  };
  return walk(objTree(doc));
}
