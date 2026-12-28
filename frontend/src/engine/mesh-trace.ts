// Auto-Trace for the Mesh effect: the outline of what a picture shows, as rows of places for a net. Works on the picture's
// alpha at a reduced size: what counts as drawn, grown by the padding and closed over its bays, is walked round once a
// piece and thinned to as few points as the detail asks for. The outline is laid just outside, so it cuts nothing.
// Pure, no DOM: the caller draws the picture.

/** How a picture is traced, each from 0 to 1 but the padding, in the picture's pixels. */
export interface TraceSet {
  /** How closely small shapes are followed. */
  detail: number;
  /** How far the outline goes into bays. */
  concavity: number;
  /** How evenly the points are spaced. */
  uniform: number;
  /** How solid a pixel must be to count. */
  alpha: number;
  /** Room left round the picture. */
  padding: number;
}
export const TRACE_SET: TraceSet = { detail: 0.5, concavity: 0.7, uniform: 0.3, alpha: 0.1, padding: 4 };

/** The picture's alpha, `scale` cells to a pixel, with (0, 0) at `x`, `y`. */
export interface Alpha { w: number; h: number; a: Uint8Array | Uint8ClampedArray; x: number; y: number; scale: number }

/** Pieces of a picture that get an outline of their own, at most; closer ones are taken together until no more are left. */
const PIECES = 12;
const POINTS = 220;

/** Squared distances to the nearest cell that is on (two passes of the lower envelope of parabolas). */
function far(on: Uint8Array, w: number, h: number, want: 0 | 1): Float64Array {
  const INF = 1e12, d = new Float64Array(w * h), n = Math.max(w, h), f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let i = 0; i < d.length; i++) d[i] = on[i] === want ? 0 : INF;
  const run = (from: number, step: number, len: number): void => {
    for (let q = 0; q < len; q++) f[q] = d[from + q * step];
    let k = 0;
    v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
      v[++k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const e = q - v[k]; d[from + q * step] = e * e + f[v[k]]; }
  };
  for (let x = 0; x < w; x++) run(x, w, h);
  for (let y = 0; y < h; y++) run(y * w, 1, w);
  return d;
}

/** What is on, grown by `out` cells, then shrunk by `back`. */
function grown(on: Uint8Array, w: number, h: number, out: number, back: number): Uint8Array {
  const near = far(on, w, h, 1), r = new Uint8Array(w * h);
  for (let i = 0; i < r.length; i++) r[i] = near[i] <= out * out ? 1 : 0;
  if (back <= 0) return r;
  const off = far(r, w, h, 0);
  for (let i = 0; i < r.length; i++) r[i] = off[i] > back * back ? 1 : 0;
  return r;
}

/** Numbers each piece from 1; two cells that touch at a corner are one piece. */
function pieces(on: Uint8Array, w: number, h: number): { of: Int32Array; first: number[]; size: number[] } {
  const of = new Int32Array(w * h), first: number[] = [], size: number[] = [], todo: number[] = [];
  for (let i = 0; i < on.length; i++) {
    if (!on[i] || of[i]) continue;
    const id = first.push(i);
    let n = 0;
    of[i] = id; todo.push(i);
    while (todo.length) {
      const c = todo.pop() as number, x = c % w, y = (c - x) / w;
      n++;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy, k = Y * w + X;
        if (X >= 0 && Y >= 0 && X < w && Y < h && on[k] && !of[k]) { of[k] = id; todo.push(k); }
      }
    }
    size.push(n);
  }
  return { of, first, size };
}

/** Round the outside of a piece along the edges of its cells, from its topmost cell. */
function walk(of: Int32Array, w: number, h: number, id: number, start: number): Array<[number, number]> {
  const on = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && of[y * w + x] === id;
  // the piece lies on the right of the way; at each corner the cells ahead, on the left and on the right, say where to turn
  const sx = start % w, sy = (start - sx) / w, out: Array<[number, number]> = [], step = [[1, 0], [0, 1], [-1, 0], [0, -1]], left = [[0, -1], [0, 0], [-1, 0], [-1, -1]], right = [[0, 0], [-1, 0], [-1, -1], [0, -1]];
  let x = sx, y = sy, dir = 0;
  do {
    out.push([x, y]);
    x += step[dir][0]; y += step[dir][1];
    if (on(x + left[dir][0], y + left[dir][1])) dir = (dir + 3) % 4; else if (!on(x + right[dir][0], y + right[dir][1])) dir = (dir + 1) % 4;
  } while ((x !== sx || y !== sy || dir !== 0) && out.length < 4 * w * h);
  return out;
}

const smooth = (p: Array<[number, number]>, times: number): Array<[number, number]> => {
  for (let t = 0; t < times; t++) p = p.map(([x, y], i) => { const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length]; return [(a[0] + 2 * x + b[0]) / 4, (a[1] + 2 * y + b[1]) / 4]; });
  return p;
};

/** The places of a closed row that matter at `tol` (Douglas and Peucker), as indices in order. */
function thin(p: Array<[number, number]>, tol: number): number[] {
  let far = 0, fd = -1;
  for (let i = 1; i < p.length; i++) { const d = Math.hypot(p[i][0] - p[0][0], p[i][1] - p[0][1]); if (d > fd) { fd = d; far = i; } }
  const keep = new Set([0, far]), todo: Array<[number, number]> = [[0, far], [far, p.length]];
  while (todo.length) {
    const [i, j] = todo.pop() as [number, number], a = p[i], b = p[j % p.length], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
    let at = -1, best = tol;
    for (let k = i + 1; k < j; k++) { const d = l < 1e-9 ? Math.hypot(p[k][0] - a[0], p[k][1] - a[1]) : Math.abs((p[k][0] - a[0]) * dy - (p[k][1] - a[1]) * dx) / l; if (d > best) { best = d; at = k; } }
    if (at > 0) { keep.add(at); todo.push([i, at], [at, j]); }
  }
  return [...keep].sort((x, y) => x - y);
}

/** The places kept, drawn toward even steps along the row: with `uniform` at 1 every step is as long as the next. */
function spaced(p: Array<[number, number]>, at: number[], uniform: number): Array<[number, number]> {
  const run = [0];
  for (let i = 1; i <= p.length; i++) { const a = p[i - 1], b = p[i % p.length]; run.push(run[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const all = run[p.length], place = (s: number): [number, number] => {
    let lo = 0, hi = p.length;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (run[m] <= s) lo = m; else hi = m; }
    const a = p[lo], b = p[hi % p.length], t = (s - run[lo]) / (run[hi] - run[lo] || 1);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  if (uniform >= 0.99) { const n = Math.max(3, at.length); return Array.from({ length: n }, (_, i) => place((all * i) / n)); }
  if (uniform <= 0.01) return at.map((i) => p[i]);
  const longest = (all / at.length) * (1 + 3 * (1 - uniform) ** 2), out: Array<[number, number]> = [];
  at.forEach((i, k) => {
    const s0 = run[i], s1 = k + 1 < at.length ? run[at[k + 1]] : all + run[at[0]], n = Math.max(1, Math.round((s1 - s0) / longest));
    for (let q = 0; q < n; q++) out.push(place((s0 + ((s1 - s0) * q) / n) % all));
  });
  return out;
}

const area = (p: ReadonlyArray<readonly [number, number]>): number => { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return s / 2; };

/** The outlines of a picture in its own pixels, the largest first; none for an empty one. */
export function traceAlpha(src: Alpha, set: TraceSet): Array<Array<[number, number]>> {
  const least = Math.max(1, Math.min(255, Math.round(set.alpha * 255))), long = Math.max(src.w, src.h), tol = Math.max(0.6, long * (0.035 * (1 - set.detail) ** 2 + 0.0022));
  // room for what is grown past the picture's edge
  let close = (1 - set.concavity) ** 2 * 0.3 * long;
  const pad = Math.max(0, set.padding) * src.scale + tol + 0.8;
  for (let round = 0; ; round++) {
    const m = Math.ceil(pad + close) + 2, w = src.w + 2 * m, h = src.h + 2 * m, on = new Uint8Array(w * h);
    let any = false;
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) if (src.a[y * src.w + x] >= least) { on[(y + m) * w + x + m] = 1; any = true; }
    if (!any) return [];
    const shape = grown(on, w, h, pad + close, close), found = pieces(shape, w, h);
    if (found.first.length > PIECES && round < 8) { close = Math.max(close * 1.6, long * 0.01); continue; }
    const rows = found.first.map((start, i) => smooth(walk(found.of, w, h, i + 1, start), 3)).filter((p) => p.length > 5).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a))).slice(0, PIECES * 2);
    const count = (t: number): number[][] => rows.map((p) => thin(p, t));
    let t = tol, at = count(t);
    while (at.reduce((s, r) => s + r.length, 0) > POINTS && t < long) { t *= 1.35; at = count(t); }
    return rows.map((p, i) => spaced(p, at[i], set.uniform)).filter((p) => p.length > 2).map((p) => p.map(([x, y]): [number, number] => [src.x + (x - m) / src.scale, src.y + (y - m) / src.scale]));
  }
}
