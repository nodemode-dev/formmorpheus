// The outline of a brush stroke and what happens to its samples when the pen lifts. The centre line is smoothed
// through its samples (a Catmull-Rom curve, so the outline has no corners where the pen moved fast), each side sits at
// the pressure's width, the ends can taper, and a closed stroke is a ring with a hole. Pure; no DOM.
import type { VecStroke } from './vector-types';
import type { Ring } from './vector-path';

export const VEC_THIN = 0.85;

/** A brush preset: how the pressure thins the line and how far its ends taper (fractions of the length). */
export interface BrushPreset { id: string; label: string; thin: number; taper: [number, number] }

export const BRUSH_PRESETS: BrushPreset[] = [
  { id: 'ink', label: 'Ink', thin: 0.85, taper: [0.12, 0.22] },
  { id: 'brush', label: 'Brush', thin: 0.95, taper: [0.25, 0.35] },
  { id: 'pencil', label: 'Pencil', thin: 0.35, taper: [0.04, 0.06] },
  { id: 'marker', label: 'Marker', thin: 0, taper: [0, 0] },
];

export type S = [number, number, number];

/** Radius of a stroke at one pen sample. */
export function radiusAt(s: VecStroke, p: number): number {
  const thin = s.thin ?? VEC_THIN;
  // a pen gives at most 1; the width tool may push a sample past it, up to four times the width
  return Math.max(0.25, (s.size / 2) * (1 - thin + thin * Math.max(0, Math.min(4, p))));
}

export function samples(s: VecStroke): S[] {
  const out: S[] = [];
  for (let i = 0; i + 2 < s.pts.length; i += 3) out.push([s.pts[i], s.pts[i + 1], s.pts[i + 2]]);
  return out;
}

/** The centre line through the samples, as a Catmull-Rom curve cut into short steps; pressure is interpolated along it. */
export function smoothLine(pts: S[], step: number, closed: boolean): S[] {
  const n = pts.length;
  if (n < 2) return pts.slice();
  if (n === 2) {
    // a straight line still gets samples along it, so a taper and the eraser have something to work on
    const [a, b] = pts, k = Math.max(1, Math.min(400, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.max(0.5, step))));
    return Array.from({ length: k + 1 }, (_, j): S => { const t = j / k; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; });
  }
  const at = (i: number): S => (closed ? pts[((i % n) + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  const out: S[] = [];
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const k = Math.max(1, Math.min(200, Math.ceil(len / Math.max(0.5, step))));
    for (let j = 0; j < k; j++) {
      const t = j / k, t2 = t * t, t3 = t2 * t;
      const cr = (a: number, b: number, c: number, d: number): number => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1]), p1[2] + (p2[2] - p1[2]) * t]);
    }
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}

/** How much the width keeps at a fraction of the length: 1 in the middle, easing to 0 over each tapered end. */
function taperFactor(u: number, taper: [number, number] | undefined): number {
  if (!taper) return 1;
  let f = 1;
  if (taper[0] > 0 && u < taper[0]) f *= Math.sin((u / taper[0]) * (Math.PI / 2));
  if (taper[1] > 0 && u > 1 - taper[1]) f *= Math.sin(((1 - u) / taper[1]) * (Math.PI / 2));
  return Math.max(0.04, f);
}

/**
 * The outline of a stroke: one ring for an open stroke (its two sides joined by round caps), two for a closed one
 * (the outside, and the inside the other way round so the nonzero rule leaves it open). Rings may cross themselves
 * where the line turns sharply; nonzero fills such a crossing.
 */
export function strokeRings(s: VecStroke): Ring[] {
  const raw = samples(s);
  if (!raw.length) return [];
  const circle = (cx: number, cy: number, r: number): Ring => Array.from({ length: 24 }, (_, k): [number, number] => [cx + r * Math.cos((k / 24) * Math.PI * 2), cy + r * Math.sin((k / 24) * Math.PI * 2)]);
  if (raw.length === 1) { const [x, y, p] = raw[0]; return [circle(x, y, radiusAt(s, p))]; }
  const closed = !!s.closed && raw.length > 2;
  const pts = smoothLine(raw, Math.max(0.75, s.size * 0.2), closed);
  const n = pts.length;
  const cum: number[] = [0];
  for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = cum[n - 1] || 1;
  const rad = pts.map((p, i) => radiusAt(s, p[2]) * (closed ? 1 : taperFactor(cum[i] / total, s.taper)));
  return outlineAlong(pts, rad, closed);
}

/**
 * The outline around a centre line with a radius at each point (`radR` for the right side when the sides differ):
 * one ring with round caps for an open line, the outside and the inside for a closed one.
 */
export function outlineAlong(pts: S[] | Array<[number, number]>, rad: number[], closed: boolean, radR: number[] = rad): Ring[] {
  const n = pts.length;
  if (!n) return [];
  const left: Ring = [], right: Ring = [], dirs: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) {
    const a = closed ? pts[(i - 1 + n) % n] : pts[Math.max(0, i - 1)];
    const b = closed ? pts[(i + 1) % n] : pts[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    dx /= l; dy /= l;
    dirs.push([dx, dy]);
    left.push([pts[i][0] - dy * rad[i], pts[i][1] + dx * rad[i]]);
    right.push([pts[i][0] + dy * radR[i], pts[i][1] - dx * radR[i]]);
  }
  if (closed) return [left, right.reverse()];
  const cap = (i: number, from: number): Ring => {
    const out: Ring = [];
    for (let k = 1; k < 8; k++) { const ang = from - (k * Math.PI) / 8; out.push([pts[i][0] + rad[i] * Math.cos(ang), pts[i][1] + rad[i] * Math.sin(ang)]); }
    return out;
  };
  const [edx, edy] = dirs[n - 1], [sdx, sdy] = dirs[0];
  return [[...left, ...cap(n - 1, Math.atan2(edx, -edy)), ...right.reverse(), ...cap(0, Math.atan2(-sdx, sdy))]];
}

/**
 * The samples a stroke keeps when the pen lifts: fewer points where the line is straight and the pressure steady
 * (the drop counts pressure as a third distance, scaled by the width, so a swell is kept), and closed when it ends
 * near where it began and `close` allows.
 */
export function finishStroke(pts: number[], size: number, tol: number, close: boolean): { pts: number[]; closed: boolean } {
  const n = Math.floor(pts.length / 3);
  if (n < 3) return { pts: pts.slice(), closed: false };
  const P = (i: number): S => [pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2] * size];
  const keep = new Uint8Array(n);
  keep[0] = 1; keep[n - 1] = 1;
  const stack: Array<[number, number]> = [[0, n - 1]];
  const t2 = tol * tol;
  while (stack.length) {
    const [a, b] = stack.pop() as [number, number];
    const A = P(a), B = P(b);
    const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], l2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
    let worst = -1, at = -1;
    for (let i = a + 1; i < b; i++) {
      const Q = P(i);
      const u = l2 ? Math.max(0, Math.min(1, ((Q[0] - A[0]) * d[0] + (Q[1] - A[1]) * d[1] + (Q[2] - A[2]) * d[2]) / l2)) : 0;
      const e = (Q[0] - A[0] - u * d[0]) ** 2 + (Q[1] - A[1] - u * d[1]) ** 2 + (Q[2] - A[2] - u * d[2]) ** 2;
      if (e > worst) { worst = e; at = i; }
    }
    if (worst > t2 && at > 0) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  let out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]);
  let closed = false;
  if (close) {
    const m = out.length / 3;
    let len = 0;
    for (let i = 3; i < out.length; i += 3) len += Math.hypot(out[i] - out[i - 3], out[i + 1] - out[i - 2]);
    const gap = Math.hypot(out[out.length - 3] - out[0], out[out.length - 2] - out[1]);
    if (m >= 4 && len > size * 6 && gap < Math.max(size * 1.5, len * 0.06)) {
      closed = true;
      // the end that came back to the start is dropped when it nearly sits on it
      if (gap < size * 0.5) out = out.slice(0, -3);
    }
  }
  return { pts: out, closed };
}

/** The centre line of a closed stroke as a ring, for the fill it makes when Auto Fill is on. */
export function centreRing(s: VecStroke): Ring {
  return smoothLine(samples(s), Math.max(1, s.size * 0.3), true).map(([x, y]): [number, number] => [x, y]);
}
