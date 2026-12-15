// Shapes drawn as editable paths in a Vector drawing: rectangle (with round corners), ellipse, polygon, star and
// line, and Round Corners on any path. Ported from FormPath (nodemode-dev/formpath, engine/geometry.ts rectPath,
// ellipsePath, polygonPath, starPath and roundCorners, Apache-2.0, the same owner), cut to one path of anchors. Pure.
import type { VecAnchor } from './vector-types';

export type ShapeKind = 'rect' | 'ellipse' | 'polygon' | 'star' | 'line';
export interface ShapeOpts { radius?: number; sides?: number; points?: number; inner?: number }

const EPS = 1e-6;
/** The handle length of a quarter circle, as a share of its radius. */
const KAPPA = 0.5522847498307936;

const anchor = (x: number, y: number, ix = x, iy = y, ox = x, oy = y, smooth?: boolean): VecAnchor => (smooth ? { x, y, ix, iy, ox, oy, smooth: true } : { x, y, ix, iy, ox, oy });

/** A rectangle from its corner at (x, y), its four corners rounded by `r` (cut to half the shorter side). */
export function rectPts(x: number, y: number, w: number, h: number, r = 0): VecAnchor[] {
  const rr = Math.max(0, Math.min(r, Math.min(Math.abs(w), Math.abs(h)) / 2));
  if (rr < EPS) return [anchor(x, y), anchor(x + w, y), anchor(x + w, y + h), anchor(x, y + h)];
  const pts: VecAnchor[] = [];
  const corners: Array<[number, number, number, number]> = [[x, y, Math.sign(w) || 1, Math.sign(h) || 1], [x + w, y, -(Math.sign(w) || 1), Math.sign(h) || 1], [x + w, y + h, -(Math.sign(w) || 1), -(Math.sign(h) || 1)], [x, y + h, Math.sign(w) || 1, -(Math.sign(h) || 1)]];
  corners.forEach(([cx, cy, sx, sy], i) => {
    const horizFirst = i % 2 === 1;
    const a = horizFirst ? { x: cx + sx * rr, y: cy } : { x: cx, y: cy + sy * rr };
    const b = horizFirst ? { x: cx, y: cy + sy * rr } : { x: cx + sx * rr, y: cy };
    const oa = { x: a.x + (cx - a.x) * KAPPA, y: a.y + (cy - a.y) * KAPPA }, ib = { x: b.x + (cx - b.x) * KAPPA, y: b.y + (cy - b.y) * KAPPA };
    pts.push(anchor(a.x, a.y, a.x, a.y, oa.x, oa.y), anchor(b.x, b.y, ib.x, ib.y, b.x, b.y));
  });
  return pts;
}

/** An ellipse inside the box from (x, y), four smooth points. */
export function ellipsePts(x: number, y: number, w: number, h: number): VecAnchor[] {
  const rx = w / 2, ry = h / 2, cx = x + rx, cy = y + ry, kx = rx * KAPPA, ky = ry * KAPPA;
  return [
    anchor(cx, y, cx - kx, y, cx + kx, y, true),
    anchor(x + w, cy, x + w, cy - ky, x + w, cy + ky, true),
    anchor(cx, y + h, cx + kx, y + h, cx - kx, y + h, true),
    anchor(x, cy, x, cy + ky, x, cy - ky, true),
  ];
}

/** A regular polygon around (cx, cy), a point straight up. */
export function polygonPts(cx: number, cy: number, r: number, sides: number): VecAnchor[] {
  const n = Math.max(3, Math.round(sides)), out: VecAnchor[] = [];
  for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; out.push(anchor(cx + r * Math.cos(a), cy + r * Math.sin(a))); }
  return out;
}

/** A star around (cx, cy): `points` tips at radius r1, the dips between them at r2. */
export function starPts(cx: number, cy: number, r1: number, r2: number, points: number): VecAnchor[] {
  const n = Math.max(3, Math.round(points)), out: VecAnchor[] = [];
  for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + (i * Math.PI) / n, r = i % 2 === 0 ? r1 : r2; out.push(anchor(cx + r * Math.cos(a), cy + r * Math.sin(a))); }
  return out;
}

/**
 * The shape for a drag from `a` to `b`: a box for the rectangle and ellipse (Shift: square or circle, Alt: from the
 * centre), a centre and radius for the polygon and star (Shift: upright), two ends for the line (Shift: 45 degree steps).
 */
export function shapeFromDrag(kind: ShapeKind, a: [number, number], b: [number, number], shift: boolean, alt: boolean, o: ShapeOpts = {}): { pts: VecAnchor[]; closed: boolean } {
  let dx = b[0] - a[0], dy = b[1] - a[1];
  if (kind === 'line') {
    if (shift) { const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4), len = Math.hypot(dx, dy); dx = Math.cos(ang) * len; dy = Math.sin(ang) * len; }
    return { pts: [anchor(a[0], a[1]), anchor(a[0] + dx, a[1] + dy)], closed: false };
  }
  if (kind === 'polygon' || kind === 'star') {
    const r = Math.hypot(dx, dy);
    const pts = kind === 'polygon' ? polygonPts(a[0], a[1], r, o.sides ?? 6) : starPts(a[0], a[1], r, r * (o.inner ?? 0.5), o.points ?? 5);
    // without Shift the shape turns with the drag, its first point toward the pointer
    if (!shift && r > EPS) {
      const turn = Math.atan2(dy, dx) + Math.PI / 2, c = Math.cos(turn), s = Math.sin(turn);
      const rot = (x: number, y: number): [number, number] => [a[0] + (x - a[0]) * c - (y - a[1]) * s, a[1] + (x - a[0]) * s + (y - a[1]) * c];
      return { pts: pts.map((p) => { const [x, y] = rot(p.x, p.y); return anchor(x, y); }), closed: true };
    }
    return { pts, closed: true };
  }
  if (shift) { const m = Math.max(Math.abs(dx), Math.abs(dy)); dx = Math.sign(dx || 1) * m; dy = Math.sign(dy || 1) * m; }
  const x = alt ? a[0] - dx : a[0], y = alt ? a[1] - dy : a[1], w = alt ? dx * 2 : dx, h = alt ? dy * 2 : dy;
  return { pts: kind === 'rect' ? rectPts(x, y, w, h, o.radius ?? 0) : ellipsePts(x, y, w, h), closed: true };
}

/** Rounds each corner point of a path (one with no handles) by `radius`, cut to half of the sides beside it. */
export function roundCorners(pts: VecAnchor[], closed: boolean, radius: number): VecAnchor[] {
  const n = pts.length;
  if (n < 3 || radius <= 0) return pts;
  const out: VecAnchor[] = [];
  const handles = (a: VecAnchor): boolean => Math.abs(a.ix - a.x) > EPS || Math.abs(a.iy - a.y) > EPS || Math.abs(a.ox - a.x) > EPS || Math.abs(a.oy - a.y) > EPS;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    if ((!closed && (i === 0 || i === n - 1)) || handles(a)) { out.push({ ...a }); continue; }
    const prev = pts[(i - 1 + n) % n], next = pts[(i + 1) % n];
    const v1 = { x: prev.x - a.x, y: prev.y - a.y }, v2 = { x: next.x - a.x, y: next.y - a.y };
    const l1 = Math.hypot(v1.x, v1.y), l2 = Math.hypot(v2.x, v2.y);
    if (l1 < EPS || l2 < EPS) { out.push({ ...a }); continue; }
    const theta = Math.acos(Math.max(-1, Math.min(1, (v1.x * v2.x + v1.y * v2.y) / (l1 * l2))));
    if (theta > Math.PI - 1e-3) { out.push({ ...a }); continue; }
    const t = Math.min(radius / Math.tan(theta / 2), l1 / 2, l2 / 2);
    const r = t * Math.tan(theta / 2), k = (4 / 3) * Math.tan((Math.PI - theta) / 4) * r;
    const u1 = { x: v1.x / l1, y: v1.y / l1 }, u2 = { x: v2.x / l2, y: v2.y / l2 };
    const p1 = { x: a.x + u1.x * t, y: a.y + u1.y * t }, p2 = { x: a.x + u2.x * t, y: a.y + u2.y * t };
    out.push(anchor(p1.x, p1.y, p1.x, p1.y, p1.x - u1.x * k, p1.y - u1.y * k), anchor(p2.x, p2.y, p2.x - u2.x * k, p2.y - u2.y * k, p2.x, p2.y));
  }
  return out;
}
