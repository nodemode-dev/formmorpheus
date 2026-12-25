// The Points channel of the frame grid: one row per animated path of a Vector drawing, with a mark at each of its
// point keys. A key's frame is counted from the start of its drawing; on the grid it sits at the block frame where
// that drawing frame plays (a retimed block shows the keys at their unretimed places).
import type { Content, Movie } from '../engine/types';
import type { VNode, WidthPoint } from '@formai/vector/engine/types';
import { drawingItems, editDrawing, updateItem, vecStarts } from '../engine/vector-doc';
import { loopStart, type KeyLoop } from '@formai/vector/motion/keys';
import { geomOf, isAnimated, isKeyable, remapKeys, removeKey, sameShape, setKey, setKeyEase, setKeyLoop, sortedKeys, type Geom, type KeyedNode, type PathEase, type Samples } from '../engine/vector-keys';
import { homeOf, type KeyHome } from '../engine/key-clip-ops';
import { keyZero } from '../engine/key-select-ops';
import { findContent } from '../engine/transform';

/** One animated path of a block: the drawing it is in and the block frame that drawing ends at, and its keys as block frames with their easing. */
export interface PointRow { path: string; drawing: number; end: number; label: string; keys: Array<{ frame: number; at: number; ease: PathEase; loop?: KeyLoop }> }

/** A point key picked on the grid. */
export interface PointKeyRef { block: string; drawing: number; path: string; frame: number }

/** The animated paths of a block, drawing by drawing, numbered as they are stacked. */
export function pointRows(c: Content): PointRow[] {
  if (c.kind !== 'vector' || !c.vec) return [];
  const starts = vecStarts(c.vec);
  const out: PointRow[] = [];
  c.vec.frames.forEach((f, i) => {
    drawingItems(f).filter(isKeyable).forEach((p, n) => {
      if (!isAnimated(p)) return;
      const keys = sortedKeys(p).map((k) => ({ frame: k.frame, at: starts[i] + k.frame - c.offset, ease: k.ease ?? 'linear', ...(k.loop ? { loop: k.loop } : {}) }));
      out.push({ path: p.id, drawing: i, end: i + 1 < starts.length ? Math.min(c.duration, starts[i + 1] - c.offset) : c.duration, label: `${n + 1}`, keys });
    });
  });
  return out;
}

function editPath(m: Movie, ref: PointKeyRef, fn: (p: KeyedNode) => KeyedNode): Movie {
  return editDrawing(m, ref.block, ref.drawing, (f) => updateItem(f, ref.path, (n: VNode) => (isKeyable(n) ? fn(n) : n)));
}

// ---- several picked point keys at once (Bug 2.2): moved, stretched, eased and taken out together, as lane keys are ----

export const samePoint = (a: PointKeyRef, b: PointKeyRef): boolean => a.block === b.block && a.drawing === b.drawing && a.path === b.path && a.frame === b.frame;

/** The picked point keys grouped by their path: `block|drawing|path`. */
function byPath(refs: readonly PointKeyRef[]): Map<string, PointKeyRef[]> {
  const out = new Map<string, PointKeyRef[]>();
  for (const r of refs) { const k = `${r.block}|${r.drawing}|${r.path}`; out.set(k, [...(out.get(k) ?? []), r]); }
  return out;
}

function pathOf(m: Movie, ref: PointKeyRef): KeyedNode | null {
  const c = findContent(m, ref.block);
  const f = c?.vec?.frames[ref.drawing];
  const n = f ? drawingItems(f).find((p) => p.id === ref.path) : undefined;
  return isKeyable(n) ? n : null;
}

/** The picked point keys that are still there; the same list when all are. */
export function livePoints(m: Movie, refs: PointKeyRef[]): PointKeyRef[] {
  const live = refs.filter((r) => { const p = pathOf(m, r); return !!p && sortedKeys(p).some((k) => k.frame === r.frame); });
  return live.length === refs.length ? refs : live;
}

/** The movie frame drawing frame 0 of a point key's drawing plays at. */
function pointZero(m: Movie, ref: PointKeyRef): number | null {
  const c = findContent(m, ref.block);
  if (!c?.vec) return null;
  return keyZero(m, c) + (vecStarts(c.vec)[ref.drawing] ?? 0) - c.offset;
}

/** The movie frame a point key plays at, or null when it is gone. */
export function pointMovieFrame(m: Movie, ref: PointKeyRef): number | null {
  const z = pointZero(m, ref);
  return z === null ? null : z + ref.frame;
}

/** Each path's picked keys moved to `to(ref)` in one step; null when two keys of a path would meet or one would go before its drawing. */
function remapPoints(m: Movie, refs: readonly PointKeyRef[], to: (r: PointKeyRef) => number): { movie: Movie; refs: PointKeyRef[] } | null {
  let out = m;
  const moved: PointKeyRef[] = [];
  for (const list of byPath(refs).values()) {
    const p = pathOf(out, list[0]);
    if (!p) return null;
    const map = new Map<number, number>();
    for (const r of list) { const f = to(r); if (f < 0) return null; map.set(r.frame, f); }
    const next = remapKeys(p, map);
    if (!next) return null;
    out = editPath(out, list[0], () => next);
    for (const r of list) moved.push({ ...r, frame: map.get(r.frame) as number });
  }
  return { movie: out, refs: moved };
}

/** The picked point keys moved `delta` frames together; null when any would go before its drawing or land on a key left in place. */
export function movePointKeysBy(m: Movie, refs: readonly PointKeyRef[], delta: number): { movie: Movie; refs: PointKeyRef[] } | null {
  if (!refs.length || !delta) return { movie: m, refs: refs.slice() };
  return remapPoints(m, refs, (r) => r.frame + delta);
}

/** The picked point keys spread or squeezed about movie frame `anchor` by `ratio`, as stretchKeys does lane keys. */
export function stretchPointKeys(m: Movie, refs: readonly PointKeyRef[], anchor: number, ratio: number): { movie: Movie; refs: PointKeyRef[] } | null {
  if (!refs.length) return { movie: m, refs: [] };
  if (!(ratio > 0) || !Number.isFinite(ratio)) return null;
  const zero = new Map<string, number>();
  for (const r of refs) { const z = pointZero(m, r); if (z === null) return null; zero.set(`${r.block}|${r.drawing}`, z); }
  return remapPoints(m, refs, (r) => { const z = zero.get(`${r.block}|${r.drawing}`) as number; return Math.round(anchor + (z + r.frame - anchor) * ratio) - z; });
}

export function deletePointKeys(m: Movie, refs: readonly PointKeyRef[]): Movie {
  let out = m;
  for (const list of byPath(refs).values()) out = editPath(out, list[0], (p) => list.reduce((acc, r) => removeKey(acc, r.frame), p));
  return out;
}

export function easePointKeys(m: Movie, refs: readonly PointKeyRef[], kind: PathEase): Movie {
  let out = m;
  for (const list of byPath(refs).values()) out = editPath(out, list[0], (p) => list.reduce((acc, r) => setKeyEase(acc, r.frame, kind), p));
  return out;
}

/** A loop on (or off) the last picked key of each path; several picked keys of a path are the stretch that repeats. */
export function loopPointKeys(m: Movie, refs: readonly PointKeyRef[], loop: KeyLoop | null): Movie {
  let out = m;
  for (const list of byPath(refs).values()) {
    const at = list.map((r) => r.frame), hi = Math.max(...at), lo = Math.min(...at);
    const own = loop && loop.back === undefined && loop.from === undefined && hi > lo ? { ...loop, back: hi - lo } : loop;
    out = editPath(out, list[0], (p) => (loop ? setKeyLoop(p, hi, own) : at.reduce((acc, f) => setKeyLoop(acc, f, null), p)));
  }
  return out;
}

/** The loop of the last picked point key, with the frame it begins at, and whether that key has any before it to repeat. */
export function pointLoop(m: Movie, refs: readonly PointKeyRef[]): { frame: number; loop: KeyLoop | null; start: number; first: number; can: boolean } | null {
  const list = [...byPath(refs).values()][0], p = list ? pathOf(m, list[0]) : null;
  if (!p) return null;
  const ks = sortedKeys(p), frame = Math.max(...list.map((r) => r.frame)), k = ks.find((x) => x.frame === frame);
  return k ? { frame, loop: k.loop ?? null, start: k.loop ? loopStart(ks, k) : ks[0].frame, first: ks[0].frame, can: ks[0].frame < frame } : null;
}

/** Point keys kept to paste: each key's points, easing and width profile, its frame counted from the first one copied. */
export interface PointClip { at: number; d: Geom; ease: PathEase; w?: WidthPoint[] | null }

/** Stroke samples `from` read at `count` even places along their order (x, y and pressure mixed between neighbours),
 *  carrying `ids`, so a copied stroke key fits a stroke with another number of samples. */
function resampled(from: Samples, count: number, ids?: string[]): Samples {
  const n = from.pts.length / 3, pts = new Array<number>(count * 3);
  for (let i = 0; i < count; i++) {
    const at = count > 1 ? (i * (n - 1)) / (count - 1) : 0, k = Math.min(n - 2, Math.floor(at)), u = n > 1 ? at - k : 0;
    for (let c = 0; c < 3; c++) pts[i * 3 + c] = n > 1 ? from.pts[k * 3 + c] + (from.pts[(k + 1) * 3 + c] - from.pts[k * 3 + c]) * u : from.pts[c];
  }
  return ids && ids.length === count ? { pts, ids } : { pts };
}

/** A copied key's points as they go on node `p`: a path's as they are, a stroke's matched to its samples and ids. */
function fitClip(d: Geom, p: KeyedNode): Geom | null {
  const own = geomOf(p);
  if (Array.isArray(d) || Array.isArray(own)) return sameShape(d, own) ? d : null;
  if (d.pts.length < 3 || own.pts.length < 3) return null;
  return resampled(d, own.pts.length / 3, own.ids);
}

/** The picked keys of the first picked path or stroke, to paste on any of the same kind with as many points. */
export function copyPointKeys(m: Movie, refs: readonly PointKeyRef[]): PointClip[] {
  const first = refs[0];
  const p = first ? pathOf(m, first) : null;
  if (!first || !p) return [];
  const mine = refs.filter((r) => r.block === first.block && r.drawing === first.drawing && r.path === first.path).map((r) => r.frame);
  const keys = sortedKeys(p).filter((k) => mine.includes(k.frame));
  const lo = keys[0]?.frame ?? 0;
  return keys.map((k) => ({ at: k.frame - lo, d: k.d, ease: k.ease ?? 'linear', ...(k.w !== undefined ? { w: k.w } : {}) }));
}

/** Copied point keys put on path or stroke `ref` (its frame the first key's drawing frame); null when a path has a
 *  different number of points, or the keys are a path's and it is a stroke or the other way round. */
export function pastePointKeys(m: Movie, ref: PointKeyRef, clips: readonly PointClip[]): Movie | null {
  const p = pathOf(m, ref);
  if (!p || !clips.length) return null;
  const fitted = clips.map((c) => fitClip(c.d, p));
  if (fitted.some((d) => !d)) return null;
  return editPath(m, ref, (q) => clips.reduce((acc, c, i) => setKey(acc, Math.max(0, ref.frame + c.at), fitted[i] as Geom, c.ease, c.w), q));
}

/** The copied keys of one path or stroke: its block, its place among the shapes of its drawing, and the movie frame of the first key. */
export interface PathPart { home: KeyHome; drawing: number; path: string; nth: number; at: number; clips: PointClip[] }

const shapesOf = (m: Movie, block: string, drawing: number): VNode[] => {
  const f = findContent(m, block)?.vec?.frames[drawing];
  return f ? drawingItems(f).filter(isKeyable) : [];
};

/** The picked keys of every path among `refs`, path by path. */
export function copyPathParts(m: Movie, refs: readonly PointKeyRef[]): PathPart[] {
  return [...byPath(refs).values()].flatMap((list) => {
    const { block, drawing, path } = list[0], home = homeOf(m, block), clips = copyPointKeys(m, list), p = pathOf(m, list[0]);
    const first = p ? sortedKeys(p).find((k) => list.some((r) => r.frame === k.frame)) : undefined;
    const at = first ? pointMovieFrame(m, { ...list[0], frame: first.frame }) : null;
    return home && clips.length && at !== null ? [{ home, drawing, path, nth: shapesOf(m, block, drawing).findIndex((n) => n.id === path), at, clips }] : [];
  });
}

/** The path of block `id` a copied path's keys belong on: that very path, else the shape at its place in the same drawing. */
export function pathFor(m: Movie, part: PathPart, id: string): PointKeyRef | null {
  const list = shapesOf(m, id, part.drawing), n = list.find((x) => x.id === part.path) ?? list[part.nth];
  return n ? { block: id, drawing: part.drawing, path: n.id, frame: 0 } : null;
}

/** The easing of the picked point key, or null. */
export function pointEase(c: Content | null, ref: PointKeyRef | null): PathEase | null {
  if (!c || !ref || !c.vec) return null;
  const f = c.vec.frames[ref.drawing];
  const p = f ? drawingItems(f).find((x) => x.id === ref.path) : undefined;
  const k = p ? sortedKeys(p).find((x) => x.frame === ref.frame) : undefined;
  return k ? k.ease ?? 'linear' : null;
}
