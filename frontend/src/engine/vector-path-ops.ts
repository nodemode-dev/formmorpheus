// Edits that cut, join, fit and convert editable paths (the Pencil, Smooth, Join, Scissors, Knife and Path Eraser
// tools, and Stroke to Path). Pure, no DOM. Cutting at several places splits points in from the last to the first, so
// the earlier places keep their segment numbers.
import type { VecAnchor, VecFill, VecPath, VecStroke } from './vector-types';
import { anchorAt, bezPoint, dist, segments, smoothThrough, splitAt, type P } from './vector-paths';
import { parsePath, simplify, type Ring } from './vector-path';
import { strokeRing } from './vector';

/** A place along a path: segment `seg` at parameter `t` (0 to 1). */
export interface PathAt { seg: number; t: number }

const NEAR = 1e-4;

/** Points in at every place (from the last back), and the index of each place's point, in the order given. */
function pointsAt(pts: VecAnchor[], closed: boolean, at: PathAt[]): { pts: VecAnchor[]; idx: number[] } {
  const order = at.map((a, k) => ({ ...a, k })).sort((a, b) => b.seg - a.seg || b.t - a.t);
  let out = pts.slice();
  const idx = new Array<number>(at.length).fill(0);
  const placed: Array<{ k: number; i: number }> = [];
  for (const a of order) {
    const n = out.length;
    if (a.t <= NEAR) { placed.push({ k: a.k, i: a.seg }); continue; }
    if (a.t >= 1 - NEAR) { placed.push({ k: a.k, i: (a.seg + 1) % n }); continue; }
    const r = splitAt(out, closed, a.seg, a.t);
    out = r.pts;
    // every place already done sits after this one: its index moves up by one
    for (const p of placed) if (p.i >= r.index) p.i++;
    placed.push({ k: a.k, i: r.index });
  }
  for (const p of placed) idx[p.k] = p.i;
  return { pts: out, idx };
}

/**
 * The path cut at every place: the open pieces it falls into. An open path cut once is two pieces; a closed one cut
 * once is one open piece that starts and ends at the cut.
 */
export function cutPath(pts: VecAnchor[], closed: boolean, at: PathAt[]): VecAnchor[][] {
  if (!at.length) return [pts];
  const r = pointsAt(pts, closed, at);
  const cuts = [...new Set(r.idx)].sort((a, b) => a - b);
  const n = r.pts.length;
  const pieces: VecAnchor[][] = [];
  if (!closed) {
    let from = 0;
    for (const c of cuts) { if (c > from) pieces.push(r.pts.slice(from, c + 1)); from = c; }
    if (from < n - 1) pieces.push(r.pts.slice(from));
  } else {
    for (let k = 0; k < cuts.length; k++) {
      const a = cuts[k], b = cuts[(k + 1) % cuts.length];
      const piece: VecAnchor[] = [];
      for (let i = a; ; i = (i + 1) % n) { piece.push(r.pts[i]); if (i === b && piece.length > 1) break; if (piece.length > n + 1) break; }
      pieces.push(piece);
    }
  }
  // a cut point's handle that pointed into the removed side is taken in, so a piece ends cleanly
  return pieces.filter((p) => p.length >= 2).map((p) => p.map((a, i) => (i === 0 ? { ...a, ix: a.x, iy: a.y, smooth: false } : i === p.length - 1 ? { ...a, ox: a.x, oy: a.y, smooth: false } : a)));
}

/** Where the straight line from `a` to `b` crosses the path, as places along it. */
export function crossings(pts: VecAnchor[], closed: boolean, a: P, b: P): PathAt[] {
  const out: PathAt[] = [];
  const steps = 48;
  segments(pts, closed).forEach((s, seg) => {
    let prev = bezPoint(s, 0);
    for (let k = 1; k <= steps; k++) {
      const t1 = k / steps, cur = bezPoint(s, t1);
      const hit = segHit(prev, cur, a, b);
      if (hit !== null) out.push({ seg, t: (k - 1 + hit) / steps });
      prev = cur;
    }
  });
  return out;
}

function segHit(p1: P, p2: P, q1: P, q2: P): number | null {
  const d = (p2.x - p1.x) * (q2.y - q1.y) - (p2.y - p1.y) * (q2.x - q1.x);
  if (Math.abs(d) < 1e-9) return null;
  const u = ((q1.x - p1.x) * (q2.y - q1.y) - (q1.y - p1.y) * (q2.x - q1.x)) / d;
  const v = ((q1.x - p1.x) * (p2.y - p1.y) - (q1.y - p1.y) * (p2.x - p1.x)) / d;
  return u >= 0 && u < 1 && v >= 0 && v <= 1 ? u : null;
}

/**
 * The parts of a path within `r` pixels of any point of `trail` taken out: the pieces that remain. Null when nothing
 * was near.
 */
export function eraseNear(pts: VecAnchor[], closed: boolean, trail: P[], r: number): VecAnchor[][] | null {
  const steps = 40;
  const near = (p: P): boolean => trail.some((q) => dist(p, q) <= r);
  const cuts: PathAt[] = [];
  const gone: P[] = [];
  let any = false;
  segments(pts, closed).forEach((s, seg) => {
    let was = near(bezPoint(s, 0));
    for (let k = 1; k <= steps; k++) {
      const t = k / steps, p = bezPoint(s, t), now = near(p);
      if (now) { any = true; gone.push(p); }
      if (now !== was) cuts.push({ seg, t: (k - 0.5) / steps });
      was = now;
    }
  });
  if (!any) return null;
  const pieces = cutPath(pts, closed, cuts);
  // a piece whose middle is under the trail is the erased part
  return pieces.filter((piece) => {
    const segs = segments(piece, false);
    const mid = segs.length ? bezPoint(segs[Math.floor(segs.length / 2)], segs.length % 2 ? 0.5 : 0) : piece[0];
    return !near(mid);
  });
}

/** Joins the end of path `a` nearest `pa` to the end of path `b` nearest `pb` (a and b may be one path: it closes). */
export function joinEnds(a: VecPath, pa: P, b: VecPath, pb: P): { pts: VecAnchor[]; closed: boolean } | null {
  if (a.closed || b.closed || a.pts.length < 1 || b.pts.length < 1) return null;
  const startA = dist(pa, a.pts[0]) < dist(pa, a.pts[a.pts.length - 1]);
  if (a.id === b.id) return a.pts.length >= 3 ? { pts: a.pts, closed: true } : null;
  const ptsA = startA ? reversePts(a.pts) : a.pts;
  const endB = dist(pb, b.pts[b.pts.length - 1]) < dist(pb, b.pts[0]);
  const ptsB = endB ? reversePts(b.pts) : b.pts;
  return { pts: [...ptsA, ...ptsB], closed: false };
}

/** The same points the other way round (in and out handles swap). */
export function reversePts(pts: VecAnchor[]): VecAnchor[] {
  return pts.slice().reverse().map((a) => ({ ...a, ix: a.ox, iy: a.oy, ox: a.ix, oy: a.iy }));
}

/** A freehand line as a smooth path: the samples thinned to `tol` pixels, then a curve through what is left. */
export function fitFreehand(samples: P[], tol: number, closed: boolean): VecAnchor[] {
  if (samples.length < 2) return samples.map((p) => anchorAt(p.x, p.y));
  const ring: Ring = samples.map((p) => [p.x, p.y]);
  const kept = simplify(ring, tol, closed);
  const pts = kept.map(([x, y]) => anchorAt(x, y));
  if (closed && pts.length > 2 && dist(pts[0], pts[pts.length - 1]) < tol) pts.pop();
  return smoothThrough(pts, closed);
}

/** A path's points refitted more loosely: Smooth takes out wobbles and points that add little. */
export function smoothPath(pts: VecAnchor[], closed: boolean, tol: number): VecAnchor[] {
  const flat: P[] = [];
  segments(pts, closed).forEach((s, i) => { for (let k = i ? 1 : 0; k <= 12; k++) flat.push(bezPoint(s, k / 12)); });
  if (flat.length < 3) return pts;
  return fitFreehand(flat, tol, closed);
}

/** A brush stroke's outline as one closed path, its colour as the fill. */
export function strokeToPath(s: VecStroke, tol: number): { pts: VecAnchor[]; fill: string; alpha?: number } | null {
  const ring = strokeRing(s);
  if (ring.length < 3) return null;
  const pts = simplify(ring as Ring, tol, true).map(([x, y]) => anchorAt(x, y));
  if (pts.length < 3) return null;
  return { pts: smoothThrough(pts, true).map((a) => ({ ...a, smooth: true })), fill: s.color, ...(s.alpha !== undefined ? { alpha: s.alpha } : {}) };
}

/** A fill as paths, exactly: each of its sub-paths becomes one (curves keep their handles). */
export function fillToPaths(f: VecFill): Array<{ pts: VecAnchor[]; closed: boolean }> {
  const out: Array<{ pts: VecAnchor[]; closed: boolean }> = [];
  let cur: VecAnchor[] = [];
  let at: P = { x: 0, y: 0 };
  const flush = (closed: boolean): void => {
    if (closed && cur.length > 1 && dist(cur[0], cur[cur.length - 1]) < 1e-6) {
      const last = cur.pop() as VecAnchor;
      cur[0] = { ...cur[0], ix: last.ix, iy: last.iy };
    }
    if (cur.length >= 2) out.push({ pts: cur, closed });
    cur = [];
  };
  for (const s of parsePath(f.d)) {
    if (s.c === 'M') { flush(false); cur = [anchorAt(s.x, s.y)]; at = { x: s.x, y: s.y }; }
    else if (s.c === 'L') { cur.push(anchorAt(s.x, s.y)); at = { x: s.x, y: s.y }; }
    else if (s.c === 'C') {
      const prev = cur[cur.length - 1];
      if (prev) cur[cur.length - 1] = { ...prev, ox: s.x1, oy: s.y1 };
      cur.push({ x: s.x, y: s.y, ix: s.x2, iy: s.y2, ox: s.x, oy: s.y });
      at = { x: s.x, y: s.y };
    } else if (s.c === 'Q') {
      // a quadratic curve as the cubic it equals
      const prev = cur[cur.length - 1];
      const c1 = { x: at.x + (2 / 3) * (s.x1 - at.x), y: at.y + (2 / 3) * (s.y1 - at.y) };
      const c2 = { x: s.x + (2 / 3) * (s.x1 - s.x), y: s.y + (2 / 3) * (s.y1 - s.y) };
      if (prev) cur[cur.length - 1] = { ...prev, ox: c1.x, oy: c1.y };
      cur.push({ x: s.x, y: s.y, ix: c2.x, iy: c2.y, ox: s.x, oy: s.y });
      at = { x: s.x, y: s.y };
    } else flush(true);
  }
  flush(false);
  return out;
}
