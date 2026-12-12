// The Points channel of the frame grid: one row per animated path of a Vector drawing, with a mark at each of its
// point keys. A key's frame is counted from the start of its drawing; on the grid it sits at the block frame where
// that drawing frame plays (a retimed block shows the keys at their unretimed places).
import type { Content, Movie } from '../engine/types';
import type { PathEase, VecPath } from '../engine/vector-types';
import { editFrame, vecStarts } from '../engine/vector';
import { pathsOf, updatePath } from '../engine/vector-paths';
import { moveKey, removeKey, setKeyEase, sortedKeys } from '../engine/vector-path-keys';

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

/** The picked point key moved by `delta` frames (never before its drawing's first frame). */
export function movePointKey(m: Movie, ref: PointKeyRef, delta: number): Movie {
  return editPath(m, ref, (p) => moveKey(p, ref.frame, Math.max(0, ref.frame + delta)));
}

export function deletePointKey(m: Movie, ref: PointKeyRef): Movie {
  return editPath(m, ref, (p) => removeKey(p, ref.frame));
}

export function easePointKey(m: Movie, ref: PointKeyRef, kind: PathEase): Movie {
  return editPath(m, ref, (p) => setKeyEase(p, ref.frame, kind));
}

/** Whether the picked key's path has no key at drawing frame `frame` yet (so the key can move there). */
export function pointFrameFree(c: Content | null, ref: PointKeyRef, frame: number): boolean {
  const p = c?.vec?.frames[ref.drawing] ? pathsOf(c.vec.frames[ref.drawing]).find((x) => x.id === ref.path) : null;
  return !!p && frame >= 0 && !p.keys?.some((k) => k.frame === frame);
}

/** The easing of the picked point key, or null. */
export function pointEase(c: Content | null, ref: PointKeyRef | null): PathEase | null {
  if (!c || !ref || !c.vec) return null;
  const p = pathsOf(c.vec.frames[ref.drawing] ?? { id: '', hold: 1, fills: [], strokes: [] }).find((x) => x.id === ref.path);
  const k = p?.keys?.find((x) => x.frame === ref.frame);
  return k ? k.ease ?? 'linear' : null;
}
