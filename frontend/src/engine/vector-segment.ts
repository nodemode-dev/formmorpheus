// A segment of an editable path, the part between two points, grabbed by Direct Selection. Pure maths.
import type { VecAnchor } from './vector-types';
import { hasIn, hasOut, moveAnchor } from './vector-paths';

/** The two points segment `seg` runs between (the last one of a closed path wraps to the first point). */
export function segEnds(n: number, closed: boolean, seg: number): [number, number] | null {
  if (n < 2 || seg < 0) return null;
  const last = closed ? n - 1 : n - 2;
  return seg <= last ? [seg, (seg + 1) % n] : null;
}

/** A straight segment: neither the handle leaving its start nor the one coming into its end is pulled out. */
export function segStraight(pts: VecAnchor[], seg: number, closed: boolean): boolean {
  const e = segEnds(pts.length, closed, seg);
  return !!e && !hasOut(pts[e[0]]) && !hasIn(pts[e[1]]);
}

/** The segment moved by dx, dy as a whole: both its points with their handles. */
export function shiftSegment(base: VecAnchor[], seg: number, closed: boolean, dx: number, dy: number): VecAnchor[] {
  const e = segEnds(base.length, closed, seg);
  if (!e) return base;
  const pts = base.slice();
  pts[e[0]] = moveAnchor(pts[e[0]], dx, dy);
  if (e[1] !== e[0]) pts[e[1]] = moveAnchor(pts[e[1]], dx, dy);
  return pts;
}

/**
 * A curved segment reshaped so the point it had at `t` moves by dx, dy: its two inner handles take the offset, each
 * in proportion to its cubic basis weight at t, scaled so the curve passes exactly through the moved point (the least
 * change of the two handles that does). The points stay; both turn into corners, as their outer handles no longer line up.
 */
export function bendSegment(base: VecAnchor[], seg: number, closed: boolean, t: number, dx: number, dy: number): VecAnchor[] {
  const e = segEnds(base.length, closed, seg);
  if (!e) return base;
  const tt = Math.min(1 - 1e-3, Math.max(1e-3, t));
  const b1 = 3 * (1 - tt) * (1 - tt) * tt, b2 = 3 * (1 - tt) * tt * tt, k = 1 / Math.max(1e-6, b1 * b1 + b2 * b2);
  const pts = base.slice();
  const a = pts[e[0]], b = pts[e[1]];
  pts[e[0]] = { ...a, ox: a.ox + dx * b1 * k, oy: a.oy + dy * b1 * k, smooth: false };
  pts[e[1]] = { ...b, ix: b.ix + dx * b2 * k, iy: b.iy + dy * b2 * k, smooth: false };
  return pts;
}
