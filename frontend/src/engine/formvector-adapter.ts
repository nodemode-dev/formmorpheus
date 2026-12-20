// The seam between FormMorpheus's movie and formvector's Engine. The Vector studio hosts one library Engine for the
// open Vector block; this keeps the two in step. The library sees the drawing under the Playhead with its animated
// paths posed and its keyed colors applied; each library commit comes back as one FormMorpheus undo step, with a
// moved point written into its path's key at that frame (Animate Points, the Magnet, Direct Selection), and any change
// on the FormMorpheus side (a frame step, undo, redo, another panel's edit) loads the drawing into the library again.
// No DOM.
import type { Engine as VEngine } from '@formai/vector/engine/index';
import type { Doc, LayerNode, VNode } from '@formai/vector/engine/types';
import type { Engine } from './engine';
import { srcFrame } from './retime';
import { findContent, mul, topMatrix, viewMat, worldMatrix, type Mat } from './transform';
import { animate } from './keys';
import type { Content, Movie, Track } from './types';
import { putDrawing, sharedFrom, vecIndexAt, withDoc, type VectorDoc } from './vector-doc';
import { geomOf, isAnimated, isKeyable, profileOf, sameProfile, withGeom, writePoints, type Geom, type KeyedNode } from './vector-keys';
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

function unposeLayers(after: LayerNode[], shown: LayerNode[], stored: LayerNode[], t: number, animatePts: boolean): LayerNode[] {
  const s = index(shown), st = index(stored);
  const walk = (list: VNode[]): VNode[] => list.map((n) => {
    const kids = n.kind === 'layer' || n.kind === 'group' ? { children: walk(n.children) } : {};
    const own = n.kind === 'layer' ? n : unpose(n, s.get(n.id), st.get(n.id), t, animatePts);
    return Object.keys(kids).length ? ({ ...own, ...kids } as VNode) : own;
  });
  return walk(after) as LayerNode[];
}

export interface DrawingBinding {
  /** Stops following; the library project stays open. */
  unbind(): void;
  /** Edits of paths that are not yet animated make their first point keys (paths with keys always key). */
  animatePoints: boolean;
  /** The drawing the library holds: its index in the block and its own frame, or null when the Playhead is outside it. */
  readonly at: { index: number; t: number } | null;
}

/**
 * Keeps library Engine `lib` on block `contentId` of `fm`'s movie, following the Playhead. The library's current
 * project shows the drawing; its edits come back to the movie, one FormMorpheus undo step each (a gesture's commits
 * merge, as the library merges them), named as the library names them.
 */
export function bindDrawing(lib: VEngine, fm: Engine, contentId: string, opts: { name?: string; animatePoints?: boolean } = {}): DrawingBinding {
  let shown: { vec: VectorDoc; index: number; t: number; layers: LayerNode[]; doc: Doc } | null = null;
  let writing = false;
  const merge = `vec-lib-${contentId}`;
  // every anchor and stroke sample keeps an id across edits, so a stroke's keyed samples pair up by id
  lib.pointIds = true;
  const binding: DrawingBinding = {
    unbind: () => { offs.forEach((f) => f()); lib.commitHook = null; },
    animatePoints: !!opts.animatePoints,
    get at() { return shown ? { index: shown.index, t: shown.t } : null; },
  };

  const load = (): void => {
    const m = fm.movie;
    const v = m ? vectorAt(m, contentId, fm.frame) : null;
    if (!v || !m) { shown = null; return; }
    const { at } = v;
    if (shown && shown.vec === at.vec && shown.index === at.index && shown.t === at.t) return;
    const doc = docFor(at.vec, at.layers, m);
    if (!lib.current) lib.addProject(doc, opts.name ?? v.c.name ?? 'Drawing');
    else lib.replaceDocument(doc, { selection: [...lib.current.selection], keepAnchors: true });
    // the layers as the library holds them (point ids given, text reflowed), so a commit's untouched nodes match them
    const held = lib.current?.doc ?? doc;
    shown = { vec: at.vec, index: at.index, t: at.t, layers: held.layers, doc: held };
  };

  const commit = (e: { name: string; doc: Doc; merge: boolean }): void => {
    const m = fm.movie;
    const was = shown;
    if (!m || !was || writing) return;
    const c = findContent(m, contentId);
    if (!c?.vec || c.vec !== was.vec) { load(); return; }
    const stored = c.vec.frames[was.index]?.layers ?? [];
    const layers = unposeLayers(e.doc.layers, was.layers, stored, was.t, binding.animatePoints);
    const next = putDrawing(sharedFrom(c.vec, e.doc), was.index, layers);
    if (next === c.vec) return;
    if (!e.merge) fm.endGesture();
    writing = true;
    try { fm.run(e.name || 'Edit Drawing', (mv) => withDoc(mv, contentId, () => next), merge); } finally { writing = false; }
    const after = findContent(fm.movie as Movie, contentId);
    if (after?.vec === next) {
      const now = vectorAt(fm.movie as Movie, contentId, fm.frame);
      if (now && now.at.index === was.index) shown = { vec: next, index: was.index, t: now.at.t, layers: e.doc.layers, doc: e.doc };
    }
  };

  const offs = [
    lib.on('commit', commit),
    fm.on('movie', () => { if (!writing) load(); }),
    fm.on('time', () => load()),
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
