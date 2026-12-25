// The seam between FormMorpheus's movie and formvector's Engine. The Vector studio hosts one library Engine for the
// open Vector block; this keeps the two in step. The library sees the drawing under the Playhead with its animated
// paths posed and its keyed colors applied; each library commit comes back as one FormMorpheus undo step, with a
// moved point written into its path's key at that frame (Animate Points, the Magnet, Direct Selection), and any change
// on the FormMorpheus side (a frame step, undo, redo, another panel's edit) loads the drawing into the library again.
// No DOM.
import type { Engine as VEngine, PointMap, PointRef } from '@formai/vector/engine/index';
import type { Doc, LayerNode, VNode } from '@formai/vector/engine/types';
import type { Engine } from './engine';
import { srcFrame } from './retime';
import { spanOf } from './span';
import { pathTo } from './split-around';
import { findContent, mul, topMatrix, viewMat, worldMatrix, type Mat } from './transform';
import { animate } from './keys';
import type { Content, Movie, Track } from './types';
import { putDrawing, sharedFrom, vecIndexAt, withDoc, type VectorDoc } from './vector-doc';
import {
  geomAt, geomOf, isAnimated, isKeyable, keysOf, pointIdsOf, pointList, profileOf, sameProfile, sameShape, withGeom, withKeys, withPointValues, writePoints,
  type Geom, type KeyedNode, type PointKey,
} from './vector-keys';
import { docFor, drawingAt, type DrawingAt } from './vector-render';

/** The block's own frame at movie frame `frame`: groups it sits in are unwound (a symbol edited in place). */
export function blockLocal(movie: Movie, contentId: string, frame: number): number {
  const trail: Content[] = [];
  let target: Content | null = null;
  const dig = (tracks: Track[]): boolean => {
    for (const tr of tracks) for (const x of tr.content) {
      if (x.id === contentId) { target = x; return true; }
      trail.push(x);
      if (dig(x.tracks)) return true;
      trail.pop();
    }
    return false;
  };
  if (!dig(movie.tracks) || !target) return -1;
  let f = frame;
  for (const g of trail) f = Math.floor(srcFrame(g, f - g.start));
  return f - (target as Content).start;
}

/** With block `contentId`, or a group around it, not playing at movie frame `frame`: the nearest frame it does. Null while it plays. */
export function nearestShown(movie: Movie, contentId: string, frame: number): number | null {
  const playing = pathTo(movie.tracks, contentId).every(({ c }) => { const f = blockLocal(movie, c.id, frame); return f >= 0 && f < c.duration; });
  if (playing) return null;
  const s = spanOf(movie, contentId);
  return s ? Math.max(s.from, Math.min(s.to - 1, frame)) : frame;
}

function vectorAt(movie: Movie, contentId: string, frame: number): { c: Content; local: number; at: DrawingAt } | null {
  const c = findContent(movie, contentId);
  if (!c || c.kind !== 'vector' || !c.vec) return null;
  const local = blockLocal(movie, contentId, frame);
  const at = drawingAt(c, Math.max(0, Math.min(c.duration - 1, local)));
  return at ? { c, local, at } : null;
}

/** The library document of block `contentId`'s drawing at movie frame `frame`, posed and colored as it shows there. */
export function docForFrame(movie: Movie, contentId: string, frame: number): Doc | null {
  const v = vectorAt(movie, contentId, frame);
  return v ? docFor(v.at.vec, v.at.layers, movie) : null;
}

/** Movie pixels to Stage pixels for block `contentId` at the Playhead, as the Stage draws it. */
export function blockMatrix(fm: Engine, contentId: string, view: { scale: number; ox: number; oy: number }): Mat | null {
  const m = fm.movie;
  const c = m ? findContent(m, contentId) : null;
  if (!m || !c) return null;
  const a = animate(c, Math.max(0, blockLocal(m, contentId, fm.frame)));
  const nested = !m.tracks.some((tr) => tr.content.some((x) => x.id === contentId));
  return nested ? mul(viewMat(view), worldMatrix(m, c, fm.frame, a)) : topMatrix(m, c, fm.frame, a, view);
}

/** What the studio can edit in block `contentId`: a Vector drawing, or nothing. */
export function layerKind(movie: Movie | null, contentId: string): 'vector' | 'none' {
  const c = movie ? findContent(movie, contentId) : null;
  return c?.kind === 'vector' && c.vec ? 'vector' : 'none';
}

/** Whether layer `layerId` of the block is hidden or locked, itself or through a layer it sits in. */
export function layerState(movie: Movie | null, contentId: string, layerId: string): { hidden: boolean; locked: boolean } {
  const c = movie ? findContent(movie, contentId) : null;
  const f = c?.vec?.frames[0];
  const walk = (list: VNode[], hidden: boolean, locked: boolean): { hidden: boolean; locked: boolean } | null => {
    for (const n of list) {
      if (n.kind !== 'layer') continue;
      const h = hidden || !!n.hidden, l = locked || !!n.locked;
      if (n.id === layerId) return { hidden: h, locked: l };
      const deep = walk(n.children, h, l);
      if (deep) return deep;
    }
    return null;
  };
  return (f && walk(f.layers, false, false)) ?? { hidden: false, locked: false };
}

/**
 * A node as the library left it, put back in its stored form: an animated path's or brush stroke's points go into its
 * key at drawing frame `t` (or start its keys when `animate` is on), an untouched one keeps its stored points, and paint the keyed
 * colors changed for showing keeps its stored paint.
 */
/** The same points: a path's own anchor list, or a stroke's own sample list (ids the library gave them aside). */
const samePoints = (a: Geom, b: Geom): boolean => (Array.isArray(a) || Array.isArray(b) ? a === b : a.pts === b.pts);

function unpose(after: VNode, shown: VNode | undefined, stored: VNode | undefined, t: number, animatePts: boolean): VNode {
  if (!shown || !stored || shown.kind !== after.kind) return after;
  let out = after;
  if (after.ap === shown.ap && stored.ap !== shown.ap) out = { ...out, ap: stored.ap } as VNode;
  if (isKeyable(out) && isKeyable(stored) && isKeyable(shown) && stored.kind === out.kind) {
    const a = geomOf(out), sh = geomOf(shown), st = geomOf(stored), keying = isAnimated(stored) || animatePts;
    const w = profileOf(after), widthEdit = keying && !sameProfile(w, profileOf(shown));
    if (samePoints(a, sh) && !widthEdit) { if (!samePoints(st, sh)) out = withGeom(out, st); }
    else if (keying) {
      const base = widthEdit ? ({ ...out, ap: stored.ap } as KeyedNode) : out;
      out = writePoints(withGeom(base, st), a, t, animatePts, sh, widthEdit ? w : undefined);
    }
  }
  return out;
}

function index(list: VNode[], into = new Map<string, VNode>()): Map<string, VNode> {
  for (const n of list) {
    into.set(n.id, n);
    if ('children' in n && Array.isArray(n.children)) index(n.children as VNode[], into);
  }
  return into;
}

/** Where each new point of each node came from: node id, then point id, then its weighted old points. */
function addedBy(points: PointMap | undefined): Map<string, Map<string, PointRef[]>> {
  const out = new Map<string, Map<string, PointRef[]>>();
  for (const a of points?.added ?? []) { const m = out.get(a.node) ?? new Map<string, PointRef[]>(); m.set(a.id, a.from); out.set(a.node, m); }
  return out;
}

/**
 * Keys carried across an edit that added, dropped or resampled points (split, simplify, smooth, weld, erase, Add and
 * Delete Anchor). Every key frame of the node and of the nodes its new points came from gets the node's new set of
 * points: a kept point takes its own place at that frame, an added one the weighted sum of its sources' places there,
 * a dropped one is gone. The frame edited gets the points as edited. `out` when no animated node is involved or the
 * points still pair up one to one (the plain path in `unpose` keyed it).
 */
function carryKeys(out: VNode, after: VNode, self: VNode | undefined, st: Map<string, VNode>, shown: Map<string, VNode>, added: Map<string, PointRef[]> | undefined, t: number, animatePts: boolean): VNode {
  if (!isKeyable(out) || !isKeyable(after)) return out;
  const sources = new Set<KeyedNode>();
  if (isAnimated(self) && self.kind === after.kind) sources.add(self);
  for (const refs of added?.values() ?? []) for (const r of refs) { const s = st.get(r.node); if (isAnimated(s) && s.kind === after.kind) sources.add(s); }
  if (!sources.size) return out;
  const a = geomOf(after);
  if (self && isKeyable(self) && !added?.size && sameShape(geomAt(self, t), a)) return out;
  // the map names points by the ids the library held them under (the drawing as shown), which need not be the ids
  // the stored keys carry; the shown node and the stored keys list the same points in the same order
  const place = new Map<string, Map<string, number>>();
  const value = (node: string, id: string, f: number): number[] | null => {
    const s = st.get(node), sh = shown.get(node);
    if (!isKeyable(s) || s.kind !== after.kind) return null;
    if (!place.has(node)) {
      const ids = isKeyable(sh) && sh.kind === s.kind ? pointIdsOf(geomOf(sh)) : pointIdsOf(geomOf(s));
      place.set(node, new Map(ids.flatMap((x, i) => (x ? [[x, i] as const] : []))));
    }
    const i = place.get(node)?.get(id);
    return i === undefined ? null : pointList(geomAt(s, f))[i] ?? null;
  };
  const mix = (refs: PointRef[], f: number): number[] | null => {
    let acc: number[] | null = null;
    for (const r of refs) {
      const v = value(r.node, r.id, f);
      if (!v) return null;
      acc = acc ? acc.map((x, i) => x + v[i] * r.w) : v.map((x) => x * r.w);
    }
    return acc;
  };
  const at = (f: number): Geom => withPointValues(a, (id) => {
    if (!id) return null;
    const from = added?.get(id);
    if (!from) return self ? value(self.id, id, f) : null;
    if (!from.length) return null;
    return mix(from, f);
  });
  const mine = self && isKeyable(self) ? keysOf(self) : [];
  const frames = new Set<number>();
  for (const s of sources) for (const k of keysOf(s)) frames.add(k.frame);
  const keys: PointKey[] = [...frames].filter((f) => f !== t).map((f) => {
    const k = mine.find((x) => x.frame === f);
    return { frame: f, d: at(f), ...(k?.ease ? { ease: k.ease } : {}), ...(k && k.w !== undefined ? { w: k.w } : {}), ...(k?.loop ? { loop: k.loop } : {}) };
  });
  const kt = mine.find((x) => x.frame === t);
  if (t >= 0 && (isAnimated(self) || animatePts || keys.length)) keys.push({ frame: t, d: a, ...(kt?.ease ? { ease: kt.ease } : {}), ...(kt && kt.w !== undefined ? { w: kt.w } : {}), ...(kt?.loop ? { loop: kt.loop } : {}) });
  return withKeys(withGeom(out, a), keys);
}

function unposeLayers(after: LayerNode[], shown: LayerNode[], stored: LayerNode[], t: number, animatePts: boolean, points?: PointMap): LayerNode[] {
  const s = index(shown), st = index(stored), adds = addedBy(points);
  const walk = (list: VNode[]): VNode[] => list.map((n) => {
    const kids = n.kind === 'layer' || n.kind === 'group' ? { children: walk(n.children) } : {};
    let own = n.kind === 'layer' ? n : unpose(n, s.get(n.id), st.get(n.id), t, animatePts);
    if (points && n.kind !== 'layer') own = carryKeys(own, n, st.get(n.id), st, s, adds.get(n.id), t, animatePts);
    return Object.keys(kids).length ? ({ ...own, ...kids } as VNode) : own;
  });
  return walk(after) as LayerNode[];
}

/** The layers with nothing on them. */
const bareLayers = (list: LayerNode[]): LayerNode[] =>
  list.map((l) => ({ ...l, children: bareLayers(l.children.filter((n): n is LayerNode => n.kind === 'layer')) }));

export interface DrawingBinding {
  /** Stops following; the library project stays open. */
  unbind(): void;
  /** Edits of paths that are not yet animated make their first point keys (paths with keys always key). */
  animatePoints: boolean;
  /** The drawing the library holds: its index in the block and its own frame, or null when the Playhead is outside it. */
  readonly at: { index: number; t: number } | null;
  /** Shows `next` with no undo step yet: the next edit makes one step of both, back to the movie before `next`. */
  offer(next: Movie): void;
  /** Whether an offered movie still waits for its first edit. */
  readonly offered: boolean;
  /** Puts the movie back as it was before `offer`, when nothing was edited since. */
  withdraw(): void;
}

/**
 * Keeps library Engine `lib` on block `contentId` of `fm`'s movie, following the Playhead. The library's current
 * project shows the drawing; its edits come back to the movie, one FormMorpheus undo step each (a gesture's commits
 * merge, as the library merges them), named as the library names them.
 */
export function bindDrawing(lib: VEngine, fm: Engine, contentId: string, opts: { name?: string; animatePoints?: boolean } = {}): DrawingBinding {
  // `away`: the Playhead is outside the block, and the library holds the nearest drawing emptied, with nothing unseen to snap to or pick
  let shown: { vec: VectorDoc; index: number; t: number; layers: LayerNode[]; doc: Doc; away: boolean } | null = null;
  let kept: string[] = [];
  let writing = false;
  let offer: { before: Movie; next: Movie; modified: boolean } | null = null;
  const merge = `vec-lib-${contentId}`;
  // every anchor and stroke sample keeps an id across edits, so a stroke's keyed samples pair up by id
  lib.pointIds = true;
  const binding: DrawingBinding = {
    unbind: () => { binding.withdraw(); offs.forEach((f) => f()); lib.commitHook = null; },
    animatePoints: !!opts.animatePoints,
    get at() { return shown ? { index: shown.index, t: shown.t } : null; },
    offer: (next) => {
      binding.withdraw();
      if (!fm.movie || next === fm.movie) return;
      offer = { before: fm.movie, next, modified: fm.modified };
      fm.view(() => next);
    },
    get offered() { return offer !== null; },
    withdraw: () => {
      const o = offer;
      offer = null;
      if (!o || fm.movie !== o.next) return;
      fm.view(() => o.before);
      if (!o.modified) { fm.modified = false; fm.emit('projects', undefined); }
    },
  };

  const load = (): void => {
    const m = fm.movie;
    const v = m ? vectorAt(m, contentId, fm.frame) : null;
    if (!v || !m) { shown = null; return; }
    const { at } = v;
    const away = nearestShown(m, contentId, fm.frame) !== null;
    if (shown && shown.vec === at.vec && shown.index === at.index && shown.t === at.t && shown.away === away) return;
    const doc = docFor(at.vec, away ? bareLayers(at.layers) : at.layers, m);
    const picked = [...(lib.current?.selection ?? [])];
    if (away && !shown?.away) kept = picked;
    if (!lib.current) lib.addProject(doc, opts.name ?? v.c.name ?? 'Drawing');
    else lib.replaceDocument(doc, { selection: shown?.away && !away ? kept : picked, keepAnchors: true });
    // the layers as the library holds them (point ids given, text reflowed), so a commit's untouched nodes match them
    const held = lib.current?.doc ?? doc;
    shown = { vec: at.vec, index: at.index, t: at.t, layers: held.layers, doc: held, away };
  };

  const commit = (e: { name: string; doc: Doc; merge: boolean; points?: PointMap }): void => {
    const m = fm.movie;
    const was = shown;
    if (!m || !was || writing) return;
    const c = findContent(m, contentId);
    if (!c?.vec || c.vec !== was.vec) { load(); return; }
    const stored = c.vec.frames[was.index]?.layers ?? [];
    const layers = was.away ? stored : unposeLayers(e.doc.layers, was.layers, stored, was.t, binding.animatePoints, e.points);
    const next = putDrawing(sharedFrom(c.vec, e.doc), was.index, layers);
    if (next === c.vec) return;
    const o = offer;
    offer = null;
    if (!e.merge || o) fm.endGesture();
    writing = true;
    try { fm.run(e.name || 'Edit Drawing', (mv) => withDoc(mv, contentId, () => next), merge); } finally { writing = false; }
    // the step just made begins before the offered drawing, so one Undo takes the edit and the drawing back
    const step = fm.history.past[fm.history.past.length - 1];
    if (o && step?.movie === o.next) step.movie = o.before;
    const after = findContent(fm.movie as Movie, contentId);
    if (after?.vec === next) {
      const now = vectorAt(fm.movie as Movie, contentId, fm.frame);
      if (now && now.at.index === was.index) shown = { vec: next, index: was.index, t: now.at.t, layers: e.doc.layers, doc: e.doc, away: was.away };
    }
  };

  const offs = [
    lib.on('commit', commit),
    fm.on('movie', (m) => { if (offer && m !== offer.next) offer = null; if (!writing) load(); }),
    fm.on('time', () => { if (!writing) binding.withdraw(); load(); }),
  ];
  load();
  return binding;
}

/** Whether the Playhead shows a drawing of block `contentId` at all (it can sit before or after the block). */
export function drawingIndexAt(movie: Movie, contentId: string, frame: number): number {
  const c = findContent(movie, contentId);
  if (!c?.vec) return -1;
  const local = blockLocal(movie, contentId, frame);
  if (local < 0 || local >= c.duration) return -1;
  return vecIndexAt(c.vec, srcFrame(c, local));
}
