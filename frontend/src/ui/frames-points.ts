// The Points channel of the frame grid: one row per animated path of a Vector drawing, with a mark at each of its
// point keys. A key's frame is counted from the start of its drawing; on the grid it sits at the block frame where
// that drawing frame plays (a retimed block shows the keys at their unretimed places).
import type { Content, Movie } from '../engine/types';
import type { PathEase, VecAnchor, VecPath } from '../engine/vector-types';
import { editFrame, vecStarts } from '../engine/vector';
import { pathsOf, updatePath } from '../engine/vector-paths';
import { remapKeys, removeKey, setKey, setKeyEase, sortedKeys } from '../engine/vector-path-keys';
import { keyZero } from '../engine/key-select-ops';
import { findContent } from '../engine/transform';

/** One animated path of a block: the drawing it is in, and its keys as block frames with their easing. */
export interface PointRow { path: string; drawing: number; label: string; keys: Array<{ frame: number; at: number; ease: PathEase }> }

/** A point key picked on the grid. */
export interface PointKeyRef { block: string; drawing: number; path: string; frame: number }

/** The animated paths of a block, drawing by drawing, numbered as they are stacked. */
export function pointRows(c: Content): PointRow[] {
  if (c.kind !== 'vector' || !c.vec) return [];
  const starts = vecStarts(c.vec);
  const out: PointRow[] = [];
  c.vec.frames.forEach((f, i) => {
    pathsOf(f).forEach((p: VecPath, n) => {
      if (!p.keys?.length) return;
      const keys = sortedKeys(p).map((k) => ({ frame: k.frame, at: starts[i] + k.frame - c.offset, ease: k.ease ?? 'linear' }));
      out.push({ path: p.id, drawing: i, label: `${n + 1}`, keys });
    });
  });
  return out;
}

function editPath(m: Movie, ref: PointKeyRef, fn: (p: VecPath) => VecPath): Movie {
  return editFrame(m, ref.block, ref.drawing, (f) => updatePath(f, ref.path, fn));
}

// ---- several picked point keys at once (Bug 2.2): moved, stretched, eased and taken out together, as lane keys are ----

export const samePoint = (a: PointKeyRef, b: PointKeyRef): boolean => a.block === b.block && a.drawing === b.drawing && a.path === b.path && a.frame === b.frame;

/** The picked point keys grouped by their path: `block|drawing|path`. */
function byPath(refs: readonly PointKeyRef[]): Map<string, PointKeyRef[]> {
  const out = new Map<string, PointKeyRef[]>();
  for (const r of refs) { const k = `${r.block}|${r.drawing}|${r.path}`; out.set(k, [...(out.get(k) ?? []), r]); }
  return out;
}

function pathOf(m: Movie, ref: PointKeyRef): VecPath | null {
  const c = findContent(m, ref.block);
  const f = c?.vec?.frames[ref.drawing];
  return f ? pathsOf(f).find((p) => p.id === ref.path) ?? null : null;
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

/** Point keys kept to paste: each key's points and easing, its frame counted from the first one copied. */
export interface PointClip { at: number; pts: VecAnchor[]; ease: PathEase }

/** The picked keys of the first picked path, to paste on any path with as many points. */
export function copyPointKeys(m: Movie, refs: readonly PointKeyRef[]): PointClip[] {
  const first = refs[0];
  const p = first ? pathOf(m, first) : null;
  if (!first || !p) return [];
  const mine = refs.filter((r) => r.block === first.block && r.drawing === first.drawing && r.path === first.path).map((r) => r.frame);
  const keys = sortedKeys(p).filter((k) => mine.includes(k.frame));
  const lo = keys[0]?.frame ?? 0;
  return keys.map((k) => ({ at: k.frame - lo, pts: k.pts, ease: k.ease ?? 'linear' }));
}

/** Copied point keys put on path `ref` (its frame the first key's drawing frame); null when the path has a different number of points. */
export function pastePointKeys(m: Movie, ref: PointKeyRef, clips: readonly PointClip[]): Movie | null {
  const p = pathOf(m, ref);
  if (!p || !clips.length || clips.some((c) => c.pts.length !== p.pts.length)) return null;
  return editPath(m, ref, (q) => clips.reduce((acc, c) => setKey(acc, Math.max(0, ref.frame + c.at), c.pts, c.ease), q));
}

/** The easing of the picked point key, or null. */
export function pointEase(c: Content | null, ref: PointKeyRef | null): PathEase | null {
  if (!c || !ref || !c.vec) return null;
  const p = pathsOf(c.vec.frames[ref.drawing] ?? { id: '', hold: 1, fills: [], strokes: [] }).find((x) => x.id === ref.path);
  const k = p?.keys?.find((x) => x.frame === ref.frame);
  return k ? k.ease ?? 'linear' : null;
}
