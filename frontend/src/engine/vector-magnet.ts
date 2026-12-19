// The Magnet: every point within a radius of the press follows the drag, fully at the centre and not at all at the
// edge. Weights are taken once, at the press, so no point joins or leaves the pull while the drag goes on. Pure maths.
import type { VecAnchor, VecFrame, VecPath, VecStroke } from './vector-types';
import { pathsOf } from './vector-paths';

/** The pull at distance `d` of a radius `r`: (1 - (d/r)^2)^2, 1 at the centre, 0 at the edge, flat at both ends. */
export function magnetWeight(d: number, r: number): number {
  if (r <= 0 || d >= r) return 0;
  const u = 1 - (d * d) / (r * r);
  return u * u;
}

/** Where the pull is one half, as a fraction of the radius: the faint inner ring of the cursor. */
export const MAGNET_HALF = Math.sqrt(1 - Math.SQRT1_2);

/** The points one press holds: per path its points then and the pull of each one inside the circle; per stroke its samples. */
export interface MagnetGrab {
  paths: Array<{ id: string; base: VecAnchor[]; idx: Int32Array; w: Float32Array }>;
  strokes: Array<{ id: string; base: number[]; idx: Int32Array; w: Float32Array }>;
  count: number;
}

/**
 * The points of `f` within `r` of `at` and their pulls. `shown` gives a path's points at the Playhead, `allow` says
 * whether an item may move (not hidden, not locked, inside the pick when there is one).
 */
export function magnetGrab(f: VecFrame, at: [number, number], r: number, shown: (p: VecPath) => VecAnchor[], allow: (item: VecPath | VecStroke) => boolean): MagnetGrab {
  const out: MagnetGrab = { paths: [], strokes: [], count: 0 };
  if (r <= 0) return out;
  const [cx, cy] = at, r2 = r * r;
  const idx: number[] = [], w: number[] = [];
  for (const p of pathsOf(f)) {
    if (!allow(p)) continue;
    const base = shown(p);
    idx.length = 0; w.length = 0;
    for (let k = 0; k < base.length; k++) {
      const dx = base[k].x - cx, dy = base[k].y - cy, d2 = dx * dx + dy * dy;
      if (d2 >= r2) continue;
      idx.push(k); w.push(magnetWeight(Math.sqrt(d2), r));
    }
    if (idx.length) { out.paths.push({ id: p.id, base, idx: Int32Array.from(idx), w: Float32Array.from(w) }); out.count += idx.length; }
  }
  for (const s of f.strokes) {
    if (!allow(s)) continue;
    const pts = s.pts;
    idx.length = 0; w.length = 0;
    for (let k = 0; k + 1 < pts.length; k += 3) {
      const dx = pts[k] - cx, dy = pts[k + 1] - cy, d2 = dx * dx + dy * dy;
      if (d2 >= r2) continue;
      idx.push(k); w.push(magnetWeight(Math.sqrt(d2), r));
    }
    if (idx.length) { out.strokes.push({ id: s.id, base: pts, idx: Int32Array.from(idx), w: Float32Array.from(w) }); out.count += idx.length; }
  }
  return out;
}

/** A path's points from the press moved by the drag: each held point and both its handles by its own pull. */
export function magnetAnchors(g: MagnetGrab['paths'][number], dx: number, dy: number): VecAnchor[] {
  const pts = g.base.slice();
  for (let n = 0; n < g.idx.length; n++) {
    const k = g.idx[n], a = pts[k], mx = dx * g.w[n], my = dy * g.w[n];
    pts[k] = { ...a, x: a.x + mx, y: a.y + my, ix: a.ix + mx, iy: a.iy + my, ox: a.ox + mx, oy: a.oy + my };
  }
  return pts;
}

/** A stroke's samples from the press moved by the drag (pressure kept). */
export function magnetSamples(g: MagnetGrab['strokes'][number], dx: number, dy: number): number[] {
  const pts = g.base.slice();
  for (let n = 0; n < g.idx.length; n++) {
    const k = g.idx[n];
    pts[k] = g.base[k] + dx * g.w[n];
    pts[k + 1] = g.base[k + 1] + dy * g.w[n];
  }
  return pts;
}

/**
 * `f` with the held points moved by dx, dy from where they were at the press. Only the held paths and strokes are new
 * objects; `write` lays a path's new points in (a point key at the Playhead when the path is animated).
 */
export function magnetFrame(f: VecFrame, g: MagnetGrab, dx: number, dy: number, write: (p: VecPath, pts: VecAnchor[]) => VecPath): VecFrame {
  if (!g.count) return f;
  let paths = f.paths, strokes = f.strokes;
  if (g.paths.length && paths) {
    const at = new Map(g.paths.map((x) => [x.id, x]));
    paths = paths.map((p) => { const h = at.get(p.id); return h ? write(p, magnetAnchors(h, dx, dy)) : p; });
  }
  if (g.strokes.length) {
    const at = new Map(g.strokes.map((x) => [x.id, x]));
    strokes = strokes.map((s) => { const h = at.get(s.id); return h ? { ...s, pts: magnetSamples(h, dx, dy) } : s; });
  }
  return { ...f, strokes, ...(paths ? { paths } : {}) };
}
