// Several selected blocks scaled, stretched, skewed or turned together by the box around them (ui/stage-multi.ts).
// The drag is one matrix on the Stage; each block takes its share of it in its own parent's space, so all of them
// change as one picture whatever they hang from and however they are turned. Pure maths, no DOM.
import { invert, mul, type Mat } from '../engine/transform';

export type Pt2 = [number, number];
export interface Rect { l: number; t: number; r: number; b: number }

/** What a press on the box holds, in Stage pixels. */
export interface MultiDrag {
  how: 'scale' | 'stretch' | 'skew' | 'rotate';
  rect: Rect;
  /** Where the press was. */
  p0: Pt2;
  /** The side a stretch or a skew holds: its axis, and -1 for the top or left one. */
  axis: 'x' | 'y';
  sign: 1 | -1;
  /** Turned so far in radians, past a half turn too, and the pointer's angle at the last move. */
  turned: number;
  angle: number;
}

/** A block's picture on its way to its parent: turned, skewed (degrees) and scaled (`mx`, `my`: signed, the stretch in) about a point that sits at (`x`, `y`). */
export interface Shape { x: number; y: number; mx: number; my: number; rot: number; skx: number; sky: number }

const RAD = Math.PI / 180;
const tan = (deg: number): number => (deg ? Math.tan(deg * RAD) : 0);
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

export const middle = (r: Rect): Pt2 => [(r.l + r.r) / 2, (r.t + r.b) / 2];

export function startDrag(how: MultiDrag['how'], rect: Rect, p0: Pt2, axis: 'x' | 'y' = 'x', sign: 1 | -1 = 1): MultiDrag {
  const [cx, cy] = middle(rect);
  return { how, rect, p0, axis, sign, turned: 0, angle: Math.atan2(p0[1] - cy, p0[0] - cx) };
}

/** The matrix [a, b, c, d] that leaves the point `at` where it is. */
function about(at: Pt2, a: number, b: number, c: number, d: number): Mat {
  return [a, b, c, d, at[0] - (a * at[0] + c * at[1]), at[1] - (b * at[0] + d * at[1])];
}

/**
 * What the drag does to the Stage with the pointer at `p`. `whole`: Shift, which keeps the proportions of a scale and
 * steps a turn by `step` and a skew by 15 degrees. `spin` (degrees) and `zoom` come on top, from the keys a Perform take listens to.
 */
export function dragMatrix(d: MultiDrag, p: Pt2, whole: boolean, step = 15, spin = 0, zoom = 1): Mat {
  const { rect: r, p0 } = d, c = middle(r);
  let out: Mat;
  if (d.how === 'rotate') {
    const now = Math.atan2(p[1] - c[1], p[0] - c[0]);
    let by = now - d.angle;
    if (by > Math.PI) by -= 2 * Math.PI; else if (by < -Math.PI) by += 2 * Math.PI;
    d.turned += by;
    d.angle = now;
    const a = turnOf(d, whole, step) * RAD, cs = Math.cos(a), sn = Math.sin(a);
    out = about(c, cs, sn, -sn, cs);
  } else if (d.how === 'scale') {
    const u0 = p0[0] - c[0], w0 = p0[1] - c[1], u = p[0] - c[0], w = p[1] - c[1];
    const even = whole || Math.abs(u0) < 4 || Math.abs(w0) < 4, k = Math.max(0.01, Math.hypot(u, w) / (Math.hypot(u0, w0) || 1));
    out = about(c, even ? k : Math.max(0.01, u / u0), 0, 0, even ? k : Math.max(0.01, w / w0));
  } else if (d.how === 'stretch') {
    const x = d.axis === 'x', far = x ? (d.sign > 0 ? r.l : r.r) : d.sign > 0 ? r.t : r.b, i = x ? 0 : 1;
    const span = (d.sign > 0 ? 1 : -1) * Math.max(1, Math.abs(p0[i] - far));
    let k = (p[i] - far) / span;
    if (whole) k = Math.max(0.02, k); else if (Math.abs(k) < 0.02) k = k < 0 ? -0.02 : 0.02;
    out = about(x ? [far, c[1]] : [c[0], far], x || whole ? k : 1, 0, 0, !x || whole ? k : 1);
  } else {
    const y = d.axis === 'y', half = Math.max(4, (y ? r.b - r.t : r.r - r.l) / 2);
    let deg = Math.atan((d.sign * (y ? p[0] - p0[0] : p[1] - p0[1])) / half) / RAD;
    if (whole) deg = Math.round(deg / 15) * 15;
    const t = tan(clamp(deg, -85, 85));
    out = y ? about(c, 1, 0, t, 1) : about(c, 1, t, 0, 1);
  }
  if (!spin && zoom === 1) return out;
  const cs = Math.cos(spin * RAD) * zoom, sn = Math.sin(spin * RAD) * zoom;
  return mul(about(c, cs, sn, -sn, cs), out);
}

/** How far a rotate drag has turned, in degrees. */
export function turnOf(d: MultiDrag, whole: boolean, step = 15): number {
  const deg = d.turned / RAD;
  return whole ? Math.round(deg / step) * step : deg;
}

/**
 * The block's shape after the Stage changed by `A`. `S`: from the block's parent to the Stage (none: they are the same).
 * `turn`: how far the drag turned the Stage. The block turns by that and no more; what a stretch does to a block that
 * lies at an angle becomes skew, since a scale along its own axes cannot show it.
 */
export function carry(b: Shape, S: Mat | null, A: Mat, turn = 0): Shape {
  const inv = S ? invert(S) : null;
  if (S && !inv) return b;
  const M = S && inv ? mul(inv, mul(A, S)) : A;
  const x = M[0] * b.x + M[2] * b.y + M[4], y = M[1] * b.x + M[3] * b.y + M[5];
  // the block's own linear part, turn after skew after scale (engine/transform.ts ownMatrix), then the change on top
  const cs = Math.cos(b.rot * RAD), sn = Math.sin(b.rot * RAD), kx = tan(b.skx), ky = tan(b.sky);
  const L = mul([M[0], M[1], M[2], M[3], 0, 0], [(cs - sn * ky) * b.mx, (sn + cs * ky) * b.mx, (cs * kx - sn) * b.my, (sn * kx + cs) * b.my, 0, 0]);
  const mirrored = S ? S[0] * S[3] - S[1] * S[2] < 0 : false;
  const rot = b.rot + (mirrored ? -turn : turn);
  const c1 = Math.cos(rot * RAD), s1 = Math.sin(rot * RAD);
  // turned back by `rot`, what is left is skew after scale: [mx, tan(sky) mx, tan(skx) my, my]
  const mx = c1 * L[0] + s1 * L[1], up = -s1 * L[0] + c1 * L[1], along = c1 * L[2] + s1 * L[3], my = -s1 * L[2] + c1 * L[3];
  const skx = Math.atan2(along * Math.sign(my || 1), Math.abs(my)) / RAD, sky = Math.atan2(up * Math.sign(mx || 1), Math.abs(mx)) / RAD;
  if (Math.abs(skx) < 80 && Math.abs(sky) < 80) return { x, y, mx, my, rot, skx, sky };
  // near a right angle (a block at 45 degrees pulled through itself) the turn takes the slant of the first axis instead
  return upright(L, b, rot, x, y);
}

/** The same linear part with the block's own vertical skew kept: turn, horizontal skew and scale say the rest. */
function upright(L: Mat, b: Shape, near: number, x: number, y: number): Shape {
  const long = Math.hypot(L[0], L[1]) * Math.cos(b.sky * RAD);
  const from = (s: 1 | -1): number => { const d = Math.atan2(s * L[1], s * L[0]) / RAD - b.sky - near; return near + d - 360 * Math.round(d / 360); };
  const s: 1 | -1 = Math.abs(from(1) - near) <= Math.abs(from(-1) - near) ? 1 : -1, rot = from(s);
  const cs = Math.cos(rot * RAD), sn = Math.sin(rot * RAD), along = cs * L[2] + sn * L[3], my = -sn * L[2] + cs * L[3];
  const skx = my ? clamp(Math.atan(along / my) / RAD, -85, 85) : b.skx;
  return { x, y, mx: s * long, my, rot, skx, sky: b.sky };
}
