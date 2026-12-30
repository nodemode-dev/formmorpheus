// How a Mesh with smooth bends takes the picture from point to point: a surface over the net that goes through every point
// with the slope the point has there, and whose slope goes on without a break across every edge. Over a box between the
// lines that is one cubic patch (Gregory's, so that it also meets a triangle), over any other triangle Clough and Tocher's
// cubic triangle, cut in three at its middle. A line drawn over the edges of a net so keeps its run, where a plain blend of
// the corners leaves it flat at the points and steep between them. Pure maths, no DOM.
import type { NetShape } from './mesh-net';

/**
 * What each corner of a net does to the picture round it: a place p goes to (px, py) + J (p - corner), J in the four
 * numbers of `j`. `own`: what the corner's own turn and size add to J, which fades out toward the corners round it; absent where none has any.
 */
export interface Field { px: Float64Array; py: Float64Array; j: Float64Array; own?: Float64Array }

/** Numbers a cubic triangle takes for one value: its corners, two on each side, one on the way to the middle from each corner and each side, and the middle. */
const N = 19;
/** Numbers a box takes for one value, five to a corner: the value, its slopes along x and y, and how those turn along the side in x and the one in y. */
const B = 20;

/** What a net is like at rest, worked out once. */
interface Lie {
  /** For the side across from each corner of every triangle: how far along it the triangle's middle stands. */
  feet: Float64Array;
  /** The box each triangle is a part of, -1 for none. */
  box: Int32Array;
  /** The corners of a net next to each along the lines: left, right, up, down, -1 for none. */
  near: Int32Array;
  /** Which sides of a box (top, right, bottom, left) meet a triangle that is in no box. */
  meets: Uint8Array;
}
const lies = new WeakMap<NetShape, Lie>();
function lieOf(shape: NetShape): Lie {
  let out = lies.get(shape);
  if (out) return out;
  const { x, y, tris: T, own, mid } = shape, n = x.length, feet = new Float64Array(T.length), box = new Int32Array(T.length / 3).fill(-1), near = new Int32Array(n * 4).fill(-1), meets = new Uint8Array(mid.length * 4), beside = new Set<number>();
  const key = (a: number, b: number): number => Math.min(a, b) * n + Math.max(a, b);
  for (let t = 0; t < T.length; t += 3) {
    const mx = (x[T[t]] + x[T[t + 1]] + x[T[t + 2]]) / 3, my = (y[T[t]] + y[T[t + 1]] + y[T[t + 2]]) / 3;
    for (let i = 0; i < 3; i++) {
      const p = T[t + ((i + 1) % 3)], q = T[t + ((i + 2) % 3)], dx = x[q] - x[p], dy = y[q] - y[p], m = T[t + i] - own;
      feet[t + i] = ((mx - x[p]) * dx + (my - y[p]) * dy) / (dx * dx + dy * dy || 1);
      if (m >= 0 && m < mid.length) box[t / 3] = m;
    }
    if (box[t / 3] < 0) for (let i = 0; i < 3; i++) beside.add(key(T[t + i], T[t + ((i + 1) % 3)]));
  }
  mid.forEach(([tl, tr, br, bl], m) => {
    near[tl * 4 + 1] = tr; near[bl * 4 + 1] = br; near[tr * 4] = tl; near[br * 4] = bl;
    near[tl * 4 + 3] = bl; near[tr * 4 + 3] = br; near[bl * 4 + 2] = tl; near[br * 4 + 2] = tr;
    [[tl, tr], [tr, br], [bl, br], [tl, bl]].forEach(([a, b], s) => { meets[m * 4 + s] = +beside.has(key(a, b)); });
  });
  out = { feet, box, near, meets };
  lies.set(shape, out);
  return out;
}

/**
 * The numbers of one triangle for one value. `p`, `q`, `r`: the value at the corners; `pq` and so on: how much it grows
 * from the first corner toward the second by the slope at the first; `f0` to `f2`: the feet of the middle.
 */
function cubic(c: Float64Array, o: number, p: number, q: number, r: number, pq: number, pr: number, qp: number, qr: number, rp: number, rq: number, f0: number, f1: number, f2: number): void {
  const p2q = p + pq / 3, p2r = p + pr / 3, q2p = q + qp / 3, q2r = q + qr / 3, r2p = r + rp / 3, r2q = r + rq / 3;
  const pm = (p + p2q + p2r) / 3, qm = (q + q2p + q2r) / 3, rm = (r + r2p + r2q) / 3;
  // the slope across a side changes evenly along it, so what lies on its other side has the same
  const side = (u0: number, u1: number, u2: number, u3: number, m0: number, m1: number, f: number): number => (1 - f) * u1 + f * u2 + (m0 + m1 - (1 - f) * (u0 + u2) - f * (u1 + u3)) / 2;
  const qrm = side(q, q2r, r2q, r, qm, rm, f0), rpm = side(r, r2p, p2r, p, rm, pm, f1), pqm = side(p, p2q, q2p, q, pm, qm, f2);
  const pmm = (pqm + rpm + pm) / 3, qmm = (pqm + qrm + qm) / 3, rmm = (rpm + qrm + rm) / 3;
  c[o] = p; c[o + 1] = q; c[o + 2] = r;
  c[o + 3] = p2q; c[o + 4] = p2r; c[o + 5] = q2p; c[o + 6] = q2r; c[o + 7] = r2p; c[o + 8] = r2q;
  c[o + 9] = pm; c[o + 10] = qm; c[o + 11] = rm;
  c[o + 12] = pqm; c[o + 13] = rpm; c[o + 14] = qrm;
  c[o + 15] = pmm; c[o + 16] = qmm; c[o + 17] = rmm; c[o + 18] = (pmm + qmm + rmm) / 3;
}

const pulls = new WeakMap<NetShape, Float64Array[]>();
/** How much of the own turn and size of each corner of the triangle that begins at `t` is left over it. */
function pullOf(shape: NetShape, t: number): Float64Array {
  let all = pulls.get(shape);
  if (!all) { all = []; pulls.set(shape, all); }
  let c = all[t / 3];
  if (c) return c;
  const { feet: f } = lieOf(shape);
  all[t / 3] = c = new Float64Array(N * 3);
  for (let i = 0; i < 3; i++) cubic(c, i * N, +(i === 0), +(i === 1), +(i === 2), 0, 0, 0, 0, 0, 0, f[t], f[t + 1], f[t + 2]);
  return c;
}

/** The share of a corner's value `u` of the way to the next one. */
const fade = (u: number): number => (1 + 2 * u) * (1 - u) * (1 - u);

export class Bend {
  /** For every triangle, and every box, its numbers for x and y, worked out when first asked for. */
  private readonly c: Float64Array;
  private readonly made: Uint8Array;
  private readonly b: Float64Array;
  private readonly laid: Uint8Array;
  private readonly w = new Float64Array(N);
  private readonly lie: Lie;

  constructor(private readonly F: Field, private readonly shape: NetShape) {
    this.lie = lieOf(shape);
    this.made = new Uint8Array(shape.tris.length / 3);
    this.c = new Float64Array(this.made.length * N * 2);
    this.laid = new Uint8Array(shape.mid.length);
    this.b = new Float64Array(this.laid.length * B * 2);
  }

  /** The numbers of the triangle that begins at `t` in the shape's list. */
  private numbers(t: number): number {
    const n = t / 3, at = n * N * 2;
    if (this.made[n]) return at;
    this.made[n] = 1;
    const { x, y, tris: T } = this.shape, { px, py, j } = this.F, f = this.lie.feet, a = T[t], b = T[t + 1], c = T[t + 2];
    for (let k = 0; k < 2; k++) {
      const v = k ? py : px, to = (p: number, q: number): number => j[p * 4 + k] * (x[q] - x[p]) + j[p * 4 + 2 + k] * (y[q] - y[p]);
      cubic(this.c, at + k * N, v[a], v[b], v[c], to(a, b), to(a, c), to(b, a), to(b, c), to(c, a), to(c, b), f[t], f[t + 1], f[t + 2]);
    }
    return at;
  }

  /** How value `k` twists at a corner where lines cross: how its slope along the one grows along the other. */
  private twist(p: number, k: number): number {
    const { near } = this.lie, { j } = this.F;
    let sum = 0, seen = 0;
    for (let way = 0; way < 2; way++) {
      const at = way ? this.shape.y : this.shape.x, of = way ? k : k + 2, a = near[p * 4 + way * 2], b = near[p * 4 + way * 2 + 1];
      const ha = a < 0 ? 0 : at[p] - at[a], hb = b < 0 ? 0 : at[b] - at[p], sa = a < 0 ? 0 : (j[p * 4 + of] - j[a * 4 + of]) / ha, sb = b < 0 ? 0 : (j[b * 4 + of] - j[p * 4 + of]) / hb;
      if (a < 0 && b < 0) continue;
      sum += a < 0 ? sb : b < 0 ? sa : (hb * sa + ha * sb) / (ha + hb); seen++;
    }
    return seen ? sum / seen : 0;
  }

  /** The numbers of box `m`, its corners from the top left on, clockwise. */
  private patch(m: number): number {
    const at = m * B * 2;
    if (this.laid[m]) return at;
    this.laid[m] = 1;
    const { x, y, mid } = this.shape, { px, py, j } = this.F, { meets } = this.lie, q = mid[m], w = x[q[1]] - x[q[0]], h = y[q[3]] - y[q[0]], s = m * 4;
    for (let k = 0; k < 2; k++) for (let i = 0; i < 4; i++) {
      const p = q[i], o = at + k * B + i * 5, tw = this.twist(p, k), up = i < 2, left = i === 0 || i === 3;
      this.b[o] = (k ? py : px)[p]; this.b[o + 1] = j[p * 4 + k] * w; this.b[o + 2] = j[p * 4 + 2 + k] * h;
      // beside a triangle the slope across the side changes evenly along it, as it does there
      this.b[o + 3] = (meets[s + (up ? 0 : 2)] ? (j[q[up ? 1 : 2] * 4 + 2 + k] - j[q[up ? 0 : 3] * 4 + 2 + k]) / w : tw) * w * h;
      this.b[o + 4] = (meets[s + (left ? 3 : 1)] ? (j[q[left ? 3 : 2] * 4 + k] - j[q[left ? 0 : 1] * 4 + k]) / h : tw) * w * h;
    }
    return at;
  }

  /** at() in box `m`. */
  private over(m: number, x: number, y: number, out: Float64Array | number[], o: number): void {
    const at = this.patch(m), b = this.b, q = this.shape.mid[m], X = this.shape.x, Y = this.shape.y, u = (x - X[q[0]]) / (X[q[1]] - X[q[0]]), v = (y - Y[q[0]]) / (Y[q[3]] - Y[q[0]]), own = this.F.own;
    let ox = 0, oy = 0;
    for (let i = 0; i < 4; i++) {
      // from this corner on: how far along each way, the share of its value, and what its slopes add
      const right = i === 1 || i === 2, low = i > 1, s = right ? 1 - u : u, t = low ? 1 - v : v, fs = fade(s), ft = fade(t), gs = (right ? -1 : 1) * s * (1 - s) * (1 - s), gt = (low ? -1 : 1) * t * (1 - t) * (1 - t), k = at + i * 5, l = k + B;
      const e = s + t || 1, vx = fs * ft, sx = gs * ft, sy = fs * gt, tx = (gs * gt * s) / e, ty = (gs * gt * t) / e;
      ox += vx * b[k] + sx * b[k + 1] + sy * b[k + 2] + tx * b[k + 3] + ty * b[k + 4];
      oy += vx * b[l] + sx * b[l + 1] + sy * b[l + 2] + tx * b[l + 3] + ty * b[l + 4];
      const n = q[i] * 4;
      if (own && (own[n] || own[n + 1] || own[n + 2] || own[n + 3])) { const dx = vx * (x - X[q[i]]), dy = vx * (y - Y[q[i]]); ox += own[n] * dx + own[n + 2] * dy; oy += own[n + 1] * dx + own[n + 3] * dy; }
    }
    out[o] = ox; out[o + 1] = oy;
  }

  /** Where the place (x, y) goes, which lies in the triangle that begins at `t` with these shares of its three corners. */
  at(t: number, wa: number, wb: number, wc: number, x: number, y: number, out: Float64Array | number[], o: number): void {
    const box = this.lie.box[t / 3];
    if (box >= 0) { this.over(box, x, y, out, o); return; }
    const at = this.numbers(t), c = this.c, w = this.w, m = Math.min(wa, wb, wc), p = wa - m, q = wb - m, r = wc - m, d = 3 * m;
    w[0] = p * p * p; w[1] = q * q * q; w[2] = r * r * r;
    w[3] = 3 * p * p * q; w[4] = 3 * p * p * r; w[5] = 3 * p * q * q; w[6] = 3 * q * q * r; w[7] = 3 * p * r * r; w[8] = 3 * q * r * r;
    w[9] = 3 * p * p * d; w[10] = 3 * q * q * d; w[11] = 3 * r * r * d;
    w[12] = 6 * p * q * d; w[13] = 6 * p * r * d; w[14] = 6 * q * r * d;
    w[15] = 3 * p * d * d; w[16] = 3 * q * d * d; w[17] = 3 * r * d * d; w[18] = d * d * d;
    let ox = 0, oy = 0;
    for (let i = 0; i < N; i++) { ox += w[i] * c[at + i]; oy += w[i] * c[at + N + i]; }
    const own = this.F.own;
    if (own) for (let k = 0; k < 3; k++) {
      const i = this.shape.tris[t + k], s = i * 4;
      if (!own[s] && !own[s + 1] && !own[s + 2] && !own[s + 3]) continue;
      const left = pullOf(this.shape, t);
      let g = 0;
      for (let l = 0; l < N; l++) g += w[l] * left[k * N + l];
      const dx = g * (x - this.shape.x[i]), dy = g * (y - this.shape.y[i]);
      ox += own[s] * dx + own[s + 2] * dy; oy += own[s + 1] * dx + own[s + 3] * dy;
    }
    out[o] = ox; out[o + 1] = oy;
  }

  /** As at(), and after the place how the picture is turned and stretched there: how far it goes for a step along x, then for one along y. */
  along(t: number, wa: number, wb: number, wc: number, x: number, y: number, out: Float64Array | number[]): void {
    const { x: X, y: Y, tris: T } = this.shape, a = T[t], b = T[t + 1], c = T[t + 2], ux = X[b] - X[a], uy = Y[b] - Y[a], vx = X[c] - X[a], vy = Y[c] - Y[a], det = ux * vy - uy * vx, q = [0, 0, 0, 0];
    // measured over a step too small to see
    const h = Math.sqrt(Math.abs(det)) * 1e-4;
    for (let k = 0; k < 2; k++) {
      const dx = k ? 0 : h, dy = k ? h : 0, db = (dx * vy - dy * vx) / det, dc = (dy * ux - dx * uy) / det;
      this.at(t, wa + db + dc, wb - db, wc - dc, x - dx, y - dy, q, 0);
      this.at(t, wa - db - dc, wb + db, wc + dc, x + dx, y + dy, q, 2);
      out[2 + k * 2] = (q[2] - q[0]) / (2 * h); out[3 + k * 2] = (q[3] - q[1]) / (2 * h);
    }
    this.at(t, wa, wb, wc, x, y, out, 0);
  }

  /** Where the place `u` of the way from corner a to corner b goes. */
  side(a: number, b: number, u: number, out: Float64Array | number[]): void {
    const { px, py, j, own } = this.F, ex = this.shape.x[b] - this.shape.x[a], ey = this.shape.y[b] - this.shape.y[a], v = 1 - u, A = a * 4, C = b * 4;
    for (let k = 0; k < 2; k++) {
      const P = k ? py : px;
      let q = fade(u) * P[a] + fade(v) * P[b] + u * v * (v * (j[A + k] * ex + j[A + 2 + k] * ey) - u * (j[C + k] * ex + j[C + 2 + k] * ey));
      if (own) q += fade(u) * u * (own[A + k] * ex + own[A + 2 + k] * ey) - fade(v) * v * (own[C + k] * ex + own[C + 2 + k] * ey);
      out[k] = q;
    }
  }

  /** Into how many parts a side of every triangle has to be cut so that flat pieces stay within `off` of the bend, where the picture is drawn `size` times as large. */
  parts(off: number, size: number): number {
    const { x, y, tris: T, mid } = this.shape, c = this.c, b = this.b, own = this.F.own;
    let most = 0;
    const pull = (i: number, p: number): void => {
      if (!own) return;
      const s = i * 4, by = Math.max(Math.hypot(own[s], own[s + 1]), Math.hypot(own[s + 2], own[s + 3]));
      if (by) most = Math.max(most, 0.75 * by * Math.hypot(x[p] - x[i], y[p] - y[i]));
    };
    for (let t = 0; t < T.length; t += 3) {
      if (this.lie.box[t / 3] >= 0) continue;
      const at = this.numbers(t);
      // how sharply a cubic bends, from the four numbers along it
      const row = (p: number, q: number, r: number, s: number, by: number): void => {
        for (let o = at; o <= at + N; o += N) most = Math.max(most, by * Math.abs(c[o + p] - 2 * c[o + q] + c[o + r]), by * Math.abs(c[o + q] - 2 * c[o + r] + c[o + s]));
      };
      row(0, 3, 5, 1, 0.75); row(1, 6, 8, 2, 0.75); row(2, 7, 4, 0, 0.75);
      // from a corner to the middle there are two parts for three on a side
      row(0, 9, 15, 18, 1.7); row(1, 10, 16, 18, 1.7); row(2, 11, 17, 18, 1.7);
      for (let i = 0; i < 3; i++) pull(T[t + i], T[t + ((i + 1) % 3)]);
    }
    for (let m = 0; m < mid.length; m++) {
      const at = this.patch(m), q = mid[m];
      // a side from corner p to q, with the slopes along it at place `s` of a corner's numbers
      const row = (p: number, r: number, s: number): void => {
        for (let o = at; o <= at + B; o += B) { const d = b[o + r * 5] - b[o + p * 5], a0 = b[o + p * 5 + s], a1 = b[o + r * 5 + s]; most = Math.max(most, Math.abs(3 * d - 2 * a0 - a1) / 4, Math.abs(3 * d - a0 - 2 * a1) / 4); }
      };
      row(0, 1, 1); row(3, 2, 1); row(0, 3, 2); row(1, 2, 2);
      for (let i = 0; i < 4; i++) pull(q[i], q[(i + 1) % 4]);
    }
    return Math.max(1, Math.ceil(Math.sqrt((most * size) / off)));
  }
}
