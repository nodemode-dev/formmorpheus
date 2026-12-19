// The Magnet: every point within a radius of the press follows the drag, fully at the centre and not at all at the
// edge. Weights are taken once, at the press, so no point joins or leaves the pull while the drag goes on. Pure maths.
import type { VecAnchor, VecFrame, VecPath, VecStroke } from './vector-types';
import { hasIn, hasOut, pathsOf } from './vector-paths';

type Pt = { x: number; y: number };
const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/**
 * Where along a piece `pos(t)` (t from 0 to 1, about `len` long) new points go so that, inside the circle, they are no
 * more than `gap` apart: evenly in t over the part that comes within the circle, padded by one probe step. Empty when
 * the piece stays outside or is already short enough.
 */
function insideTs(pos: (t: number) => Pt, len: number, at: [number, number], r: number, gap: number): number[] {
  if (len <= gap) return [];
  const N = 48, r2 = r * r;
  let lo = -1, hi = -1;
  for (let k = 0; k <= N; k++) {
    const p = pos(k / N), dx = p.x - at[0], dy = p.y - at[1];
    if (dx * dx + dy * dy < r2) { if (lo < 0) lo = k; hi = k; }
  }
  if (lo < 0) return [];
  const t0 = Math.max(0, (lo - 1) / N), t1 = Math.min(1, (hi + 1) / N);
  const n = Math.min(512, Math.ceil(((t1 - t0) * len) / gap));
  const out: number[] = [];
  for (let k = 0; k <= n; k++) { const t = t0 + ((t1 - t0) * k) / Math.max(1, n); if (t > 1e-6 && t < 1 - 1e-6) out.push(t); }
  return out;
}

/** The Catmull-Rom point the renderer draws between samples p1 and p2 (engine/vector-brush.ts smoothLine), pressure linear. */
function crAt(p0: number[], p1: number[], p2: number[], p3: number[], t: number): [number, number, number] {
  const t2 = t * t, t3 = t2 * t;
  const cr = (a: number, b: number, c: number, d: number): number => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return [cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1]), p1[2] + (p2[2] - p1[2]) * t];
}

/** A brush line's samples with new ones on its drawn curve wherever it runs inside the circle; the same array when none are needed. */
export function densifyStroke(s: VecStroke, at: [number, number], r: number, gap: number): number[] {
  const src = s.pts, n = Math.floor(src.length / 3);
  if (n < 2) return src;
  const closed = !!s.closed && n > 2;
  const P = (i: number): number[] => { const k = closed ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i)); return [src[k * 3], src[k * 3 + 1], src[k * 3 + 2]]; };
  const out: number[] = [];
  let added = false;
  const spans = closed ? n : n - 1;
  for (let i = 0; i < spans; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    out.push(p1[0], p1[1], p1[2]);
    const pos = n === 2
      ? (t: number): Pt => ({ x: p1[0] + (p2[0] - p1[0]) * t, y: p1[1] + (p2[1] - p1[1]) * t })
      : (t: number): Pt => { const q = crAt(p0, p1, p2, p3, t); return { x: q[0], y: q[1] }; };
    const ts = insideTs(pos, Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), at, r, gap);
    for (const t of ts) {
      const q = n === 2 ? [p1[0] + (p2[0] - p1[0]) * t, p1[1] + (p2[1] - p1[1]) * t, p1[2] + (p2[2] - p1[2]) * t] : crAt(p0, p1, p2, p3, t);
      out.push(q[0], q[1], q[2]);
      added = true;
    }
  }
  if (!closed) out.push(src[(n - 1) * 3], src[(n - 1) * 3 + 1], src[(n - 1) * 3 + 2]);
  return added ? out : src;
}

/** Cut points of a path, per segment, where it runs inside the circle: an empty plan when none is needed. */
export function pathPlan(pts: VecAnchor[], closed: boolean, at: [number, number], r: number, gap: number): Map<number, number[]> {
  const plan = new Map<number, number[]>(), n = pts.length;
  const segs = closed ? n : n - 1;
  for (let s = 0; s < segs && n > 1; s++) {
    const [p0, p1, p2, p3] = cubicOf(pts[s], pts[(s + 1) % n]);
    const pos = (t: number): Pt => { const u = 1 - t; return { x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x, y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y }; };
    const len = Math.hypot(p1.x - p0.x, p1.y - p0.y) + Math.hypot(p2.x - p1.x, p2.y - p1.y) + Math.hypot(p3.x - p2.x, p3.y - p2.y);
    const ts = insideTs(pos, len, at, r, gap);
    if (ts.length) plan.set(s, ts);
  }
  return plan;
}

/** The control points of the segment from `a` to `b`; a straight one gets its handles a third of the way along, the same line. */
function cubicOf(a: VecAnchor, b: VecAnchor): [Pt, Pt, Pt, Pt] {
  const A = { x: a.x, y: a.y }, B = { x: b.x, y: b.y };
  return [A, hasOut(a) ? { x: a.ox, y: a.oy } : lerp(A, B, 1 / 3), hasIn(b) ? { x: b.ix, y: b.iy } : lerp(B, A, 1 / 3), B];
}

/** `pts` with the plan's cuts made by de Casteljau, so the shape is exactly the same; the new points are smooth. */
export function splitByPlan(pts: VecAnchor[], closed: boolean, plan: Map<number, number[]>): VecAnchor[] {
  if (!plan.size) return pts;
  const n = pts.length, segs = closed ? n : n - 1;
  // copies, so a segment can set the in-handle of the point it ends on before that point is laid down
  const own = pts.map((a) => ({ ...a }));
  const out: VecAnchor[] = [];
  for (let s = 0; s < n; s++) {
    const a = own[s];
    out.push(a);
    const ts = s < segs ? plan.get(s) : undefined;
    if (!ts) continue;
    const b = own[(s + 1) % n];
    let [p0, p1, p2] = cubicOf(a, b);
    const p3 = { x: b.x, y: b.y };
    let prev: VecAnchor = a, done = 0;
    for (const t of ts) {
      const u = (t - done) / (1 - done);
      const q1 = lerp(p0, p1, u), q2 = lerp(p1, p2, u), q3 = lerp(p2, p3, u), d = lerp(q1, q2, u), e = lerp(q2, q3, u), m = lerp(d, e, u);
      prev.ox = q1.x; prev.oy = q1.y;
      const mid: VecAnchor = { x: m.x, y: m.y, ix: d.x, iy: d.y, ox: e.x, oy: e.y, smooth: true };
      out.push(mid);
      prev = mid;
      p0 = m; p1 = e; p2 = q3;
      done = t;
    }
    prev.ox = p1.x; prev.oy = p1.y;
    b.ix = p2.x; b.iy = p2.y;
  }
  return out;
}

/**
 * The frame with new points wherever a shown, unlocked brush line or path runs inside the circle, at most `gap` apart
 * there, laid on the line as it is drawn: brush samples on the renderer's Catmull-Rom curve, path points cut by de
 * Casteljau. A path with point keys gets the same cuts in every key (as Add Point does), so its keys still match;
 * one whose keys do not all have its number of points is left as it is. Untouched items keep their identity.
 */
export function magnetDensify(f: VecFrame, at: [number, number], r: number, gap: number, shown: (p: VecPath) => VecAnchor[], allow: (item: VecPath | VecStroke) => boolean): VecFrame {
  let strokes = f.strokes, paths = f.paths;
  strokes = strokes.map((s) => { if (!allow(s)) return s; const pts = densifyStroke(s, at, r, gap); return pts === s.pts ? s : { ...s, pts }; });
  if (paths) {
    paths = paths.map((p) => {
      if (!allow(p) || p.pts.length < 2) return p;
      if (p.keys?.some((k) => k.pts.length !== p.pts.length)) return p;
      const plan = pathPlan(shown(p), p.closed, at, r, gap);
      if (!plan.size) return p;
      return { ...p, pts: splitByPlan(p.pts, p.closed, plan), ...(p.keys ? { keys: p.keys.map((k) => ({ ...k, pts: splitByPlan(k.pts, p.closed, plan) })) } : {}) };
    });
  }
  const sameS = strokes.every((s, k) => s === f.strokes[k]), sameP = !paths || paths.every((p, k) => p === f.paths?.[k]);
  return sameS && sameP ? f : { ...f, strokes, ...(paths ? { paths } : {}) };
}

/** The pull at distance `d` of a radius `r`: (1 - (d/r)^2)^3, 1 at the centre, 0 at the edge, flat at the centre and flat and unbent at the edge. */
export function magnetWeight(d: number, r: number): number {
  if (r <= 0 || d >= r) return 0;
  const u = 1 - (d * d) / (r * r);
  return u * u * u;
}

/** Where the pull is one half, as a fraction of the radius: the faint inner ring of the cursor. */
export const MAGNET_HALF = Math.sqrt(1 - Math.cbrt(0.5));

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
