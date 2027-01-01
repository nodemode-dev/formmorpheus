// The drawn lines of a picture: which of its colors the lines are in, the middle of every line with how wide it is there, and
// what the picture would be without them, the colors on both sides going on to the middle. A bend can then take the picture
// along without its lines and draw them again along their middles, as wide as they were (even-lines.ts).
// What is as thick as it is long (a pupil, black hair) is no line and stays in the picture. Pure, no DOM.
import { cornersOf, depths, evened, runsOf, thin, type Run } from './ink-middle';

/** A line: x, y and half its width, in pixels of the picture, for every place along it. `closed`: its end goes on to its start. `sharp`: the places where it turns with a point. */
export interface InkLine { pts: Float32Array; closed: boolean; sharp?: number[]; /** Which of its ends run into a patch that stays in the picture. */ joins?: [boolean, boolean]; /** Which of them are cut straight, where the others are round. */ flat?: [boolean, boolean] }
export interface InkColor { rgba: [number, number, number, number]; lines: InkLine[] }
/** `under`: the picture without the lines, where `hole` is 255 and nowhere else; both only as large as the lines, from (x, y) on. */
export interface Ink { colors: InkColor[]; x: number; y: number; w: number; h: number; hole: Uint8Array; under: Uint8ClampedArray<ArrayBuffer> }

const CLEAR = 254, NONE = 255;
/** Pixels: how far beside a line its soft edge reaches, and how far that of one that was drawn larger than it was painted. */
const EDGE = 3, BLUR = 12;
/** The widest half of a line, as a share of the picture's diagonal. */
const THICK = 0.045;
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];

interface Tone { r: number; g: number; b: number; n: number }

/** The colors a picture is mostly painted in, the commonest first, and which of them each of 4096 steps of color is. */
function tonesOf(px: Uint8ClampedArray, n: number): { tones: Tone[]; of: Uint8Array } {
  const count = new Uint32Array(4096), sum = new Float64Array(4096 * 3);
  let solid = 0;
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    if (px[p + 3] < 200) continue;
    const k = ((px[p] >> 4) << 8) | ((px[p + 1] >> 4) << 4) | (px[p + 2] >> 4);
    count[k]++; solid++; sum[k * 3] += px[p]; sum[k * 3 + 1] += px[p + 1]; sum[k * 3 + 2] += px[p + 2];
  }
  const least = Math.max(24, solid * 4e-4), tones: Tone[] = [], of = new Uint8Array(4096).fill(NONE);
  const far = (t: Tone, r: number, g: number, b: number): number => Math.hypot(t.r - r, t.g - g, t.b - b);
  const nearest = (r: number, g: number, b: number, within: number): number => { let at = -1, d = within; tones.forEach((t, i) => { const e = far(t, r, g, b); if (e < d) { d = e; at = i; } }); return at; };
  const order = Array.from(count.keys()).filter((k) => count[k] >= least).sort((a, b) => count[b] - count[a]);
  for (const k of order) {
    const c = count[k], r = sum[k * 3] / c, g = sum[k * 3 + 1] / c, b = sum[k * 3 + 2] / c, at = nearest(r, g, b, 36);
    if (at < 0) { if (tones.length < 24) tones.push({ r, g, b, n: c }); continue; }
    const t = tones[at], all = t.n + c;
    t.r = (t.r * t.n + r * c) / all; t.g = (t.g * t.n + g * c) / all; t.b = (t.b * t.n + b * c) / all; t.n = all;
  }
  for (let k = 0; k < 4096; k++) if (count[k]) { const c = count[k], at = nearest(sum[k * 3] / c, sum[k * 3 + 1] / c, sum[k * 3 + 2] / c, 46); if (at >= 0) of[k] = at; }
  return { tones, of };
}

/** Which of the tones are those of lines: long and thin, and not shut in by thinner lines themselves. */
function inksOf(lab: Uint8Array, w: number, h: number, tones: Tone[]): { inks: number[]; half: number } {
  const n = w * h, d = new Uint16Array(n), T = tones.length, most = THICK * Math.hypot(w, h), cap = Math.ceil(most) + 2;
  const step = (i: number, j: number, by: number): void => { const v = lab[j] === lab[i] ? d[j] + by : by; if (v < d[i]) d[i] = v; };
  // how far every pixel is from the next color, in thirds of a pixel
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    d[i] = 65000;
    if (lab[i] >= CLEAR) { d[i] = 0; continue; }
    if (x) step(i, i - 1, 3); else d[i] = 3;
    if (y) { step(i, i - w, 3); if (x) step(i, i - w - 1, 4); if (x < w - 1) step(i, i - w + 1, 4); } else d[i] = 3;
  }
  const ridge = Array.from({ length: T }, () => new Float64Array(cap)), near = Array.from({ length: T }, () => new Float64Array(T)), all = new Float64Array(T);
  for (let y = h - 1, i = n - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--, i--) {
    if (lab[i] >= CLEAR) continue;
    if (x < w - 1) step(i, i + 1, 3); else d[i] = 3;
    if (y < h - 1) { step(i, i + w, 3); if (x < w - 1) step(i, i + w + 1, 4); if (x) step(i, i + w - 1, 4); } else d[i] = 3;
  }
  for (let y = 1, i = w + 1; y < h - 1; y++, i += 2) for (let x = 1; x < w - 1; x++, i++) {
    const k = lab[i];
    if (k >= CLEAR) continue;
    const v = d[i];
    if (v >= 5 && v >= d[i - 1] && v >= d[i + 1] && v >= d[i - w] && v >= d[i + w]) { const r = Math.round(v / 3); if (r < cap) ridge[k][r]++; }
    if (v > 4) continue;
    // what lies on the other side of the soft edge
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      let q = NONE;
      for (let s = 1; s <= EDGE + 1 && q === NONE; s++) { const u = x + dx * s, t = y + dy * s; if (u < 0 || t < 0 || u >= w || t >= h) { q = CLEAR; break; } q = lab[t * w + u]; }
      if (q === k) continue;
      all[k]++;
      if (q < T) near[k][q]++;
    }
  }
  const seen: { k: number; half: number; rank: number }[] = [];
  for (let k = 0; k < T; k++) {
    const row = ridge[k];
    let half = 0, best = 0;
    for (let r = 2; r < cap; r++) { let s = 0; for (let q = Math.max(2, Math.floor(r * 0.8)); q <= Math.min(cap - 1, Math.ceil(r * 1.25)); q++) s += row[q]; if (s > best) { best = s; half = r; } }
    let long = 0;
    for (let q = Math.max(2, Math.floor(half * 0.5)); q <= Math.min(cap - 1, Math.ceil(half * 1.7)); q++) long += row[q];
    if (half && half <= most && long > Math.max(24, 10 * half)) seen.push({ k, half, rank: half * (1 + (tones[k].r * 0.3 + tones[k].g * 0.59 + tones[k].b * 0.11) / 128) });
  }
  const inks: number[] = [];
  let least = 0;
  for (const { k, half } of seen.sort((a, b) => a.rank - b.rank)) {
    if (least && half > 3 * least) continue;
    if (inks.reduce((s, j) => s + near[k][j], 0) > 0.5 * all[k]) continue;
    inks.push(k);
    if (!least) least = half;
  }
  return { inks, half: least };
}

/** The drawn lines of a picture (straight alpha, four bytes a pixel); null where it has none to speak of. */
export function inkOf(px: Uint8ClampedArray, w: number, h: number): Ink | null {
  const n = w * h;
  if (w < 8 || h < 8) return null;
  const { tones, of } = tonesOf(px, n), lab = new Uint8Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) lab[i] = px[p + 3] < 24 ? CLEAR : px[p + 3] < 200 ? NONE : of[((px[p] >> 4) << 8) | ((px[p + 1] >> 4) << 4) | (px[p + 2] >> 4)];
  const { inks, half } = inksOf(lab, w, h, tones);
  if (!inks.length) return null;

  // what is ink, and how much of every pixel at its edge
  const isInk = new Uint8Array(256), m = new Uint8Array(n), soft = new Uint8Array(n), hue = new Uint8Array(n), hole = new Uint8Array(n);
  inks.forEach((k) => { isInk[k] = 1; });
  let ring: number[] = [];
  const from = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) if (isInk[lab[i]]) { m[i] = 1; soft[i] = 255; hole[i] = 1; hue[i] = lab[i]; }
  for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) if (m[i] && !(m[i - 1] && m[i + 1] && m[i - w] && m[i + w])) ring.push(i);
  const mix = (i: number, r: number, g: number, b: number, a: number, k: Tone): number => {
    const p = i * 4, al = px[p + 3] / 255, kr = k.r - r, kg = k.g - g, kb = k.b - b, ka = 255 - a, d = kr * kr + kg * kg + kb * kb + ka * ka;
    return d ? ((px[p] * al - r) * kr + (px[p + 1] * al - g) * kg + (px[p + 2] * al - b) * kb + (px[p + 3] - a) * ka) / d : 0;
  };
  const more: number[] = [];
  for (const i of ring) from[i] = i;
  for (let layer = 1; layer <= BLUR && ring.length; layer++) {
    const next: number[] = [], on: number[] = [];
    for (const i of ring) {
      const x = i % w, y = (i - x) / w;
      if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) continue;
      for (let k = 0; k < 8; k++) {
        const j = i + DX[k] + DY[k] * w;
        if (m[j] || from[j] >= 0) continue;
        from[j] = from[i];
        next.push(j);
      }
    }
    for (const j of next) {
      const s = from[j], jx = j % w, jy = (j - jx) / w, sx = s % w, sy = (s - sx) / w, d = Math.hypot(jx - sx, jy - sy) || 1, ink = tones[hue[s] || lab[s]];
      // the color the edge runs out into, straight on from the line
      let q = lab[j];
      for (let t = 1; q === NONE && t <= 6; t++) { const u = Math.round(jx + ((jx - sx) / d) * t), v = Math.round(jy + ((jy - sy) / d) * t); q = u < 0 || v < 0 || u >= w || v >= h ? CLEAR : lab[v * w + u]; if (isInk[q]) q = NONE; }
      const side = (i: number): number => (q < tones.length ? mix(i, tones[q].r, tones[q].g, tones[q].b, 255, ink) : mix(i, 0, 0, 0, 0, ink)), t = side(j);
      // the outermost pixels of the ink are seldom all ink
      if (layer === 1) soft[s] = Math.min(soft[s], Math.max(128, Math.round(side(s) * 255)));
      if (layer > EDGE) {
        // no more than a shade of the fill, unless it still runs out of the line
        const u = Math.round(jx + ((jx - sx) / d) * 3), v = Math.round(jy + ((jy - sy) / d) * 3), p = (v * w + u) * 4;
        if (t < 0.02 || u < 0 || v < 0 || u >= w || v >= h || mix(j, (px[p] * px[p + 3]) / 255, (px[p + 1] * px[p + 3]) / 255, (px[p + 2] * px[p + 3]) / 255, px[p + 3], ink) < 0.03) continue;
      }
      on.push(j);
      hue[j] = hue[s];
      soft[j] = Math.max(0, Math.min(255, Math.round(t * 255)));
      if (lab[j] === NONE ? t > 0.5 : false) more.push(j);
      // what has nothing of the line in it keeps its own color: between two lines there may be no more of it than that
      hole[j] = layer > 1 && lab[j] !== NONE && Math.abs(t) < 0.02 ? 2 : 1;
    }
    ring = on;
  }
  for (const j of more) m[j] = 1;

  // pinholes in a line that was drawn with a rough brush
  const small = Math.max(3, half * half * 0.8), held = new Uint8Array(n);
  for (let i = w; i < n - w; i++) {
    if (m[i] || held[i] || !(m[i - 1] || m[i - w])) continue;
    const flood = [i];
    held[i] = 1;
    let open = false;
    for (let k = 0; k < flood.length && !open; k++) for (const e of [1, -1, w, -w]) {
      const j = flood[k] + e;
      if (j < 0 || j >= n || held[j] === 2) { open = true; break; }
      if (!m[j] && !held[j]) { held[j] = 1; flood.push(j); if (flood.length > small) { open = true; break; } }
    }
    for (const j of flood) if (open) held[j] = 2; else { m[j] = 1; soft[j] = 255; hole[j] = 1; hue[j] = hue[i - 1] || hue[i - w]; }
  }

  const deep = depths(m, w, h), middle = thin(m, w, h), wide = (i: number): number => Math.sqrt(deep[i]);
  const endsOf = (list: Run[]): Map<number, number> => { const out = new Map<number, number>(); for (const { px: row, closed } of list) if (!closed) for (const i of [row[0], row[row.length - 1]]) out.set(i, (out.get(i) ?? 0) + 1); return out; };
  // A short piece that only goes from a line to its edge is a corner of it or a rough place: a corner is found by the turn of
  // the line itself, and what is left of either stays in the picture
  let runs = runsOf(middle, w), ends = endsOf(runs);
  for (let pass = 0; pass < 3; pass++) {
    let rough = false;
    for (const { px: row, closed } of runs) {
      const a = row[0], b = row[row.length - 1], tip = ends.get(a) === 1, root = tip ? b : a;
      // the one into the point of a sharp corner is longer, and runs out in it
      if (closed || tip === (ends.get(b) === 1) || row.length > (wide(tip ? a : b) < 0.5 * wide(root) + 0.5 ? 7 : 2.4) * wide(root) + 2) continue;
      for (const i of row) if (i !== root) middle[i] = 0;
      rough = true;
    }
    if (!rough) break;
    runs = runsOf(middle, w); ends = endsOf(runs);
  }
  // what is as thick as it is long is a patch and stays in the picture
  const patch = new Uint8Array(n), limit = 2.3 * half, disc = (to: Uint8Array, x: number, y: number, r: number): void => {
    for (let v = Math.max(0, Math.ceil(y - r)); v <= Math.min(h - 1, y + r); v++) { const e = Math.sqrt(Math.max(0, r * r - (v - y) * (v - y))); to.fill(1, v * w + Math.max(0, Math.ceil(x - e)), v * w + Math.min(w - 1, Math.floor(x + e)) + 1); }
  };
  const stamp = (row: number[], a = 0, b = row.length): void => { for (let k = a; k < b; k++) disc(patch, row[k] % w, Math.floor(row[k] / w), wide(row[k]) + 1); };
  const lone = (row: number[], closed: boolean): boolean => !closed && (row.length === 1 || (ends.get(row[0]) === 1 && ends.get(row[row.length - 1]) === 1));
  for (const { px: row, closed } of runs) {
    if (lone(row, closed) && row.length < 2.5 * wide(row[row.length >> 1])) { stamp(row); continue; }
    for (let a = 0; a < row.length; a++) {
      if (wide(row[a]) <= limit) continue;
      let b = a, top = 0;
      while (b < row.length && wide(row[b]) > limit) top = Math.max(top, wide(row[b++]));
      // a line that is only thick goes on about as wide as this
      let lo = a, hi = b;
      while (lo > 0 && wide(row[lo - 1]) > 0.6 * top) lo--;
      while (hi < row.length && wide(row[hi]) > 0.6 * top) hi++;
      if (hi - lo < 5 * top) stamp(row, a, b);
      a = b;
    }
  }
  const extent = (x: number, y: number, nx: number, ny: number, most: number): number => {
    // how far the ink goes on this way, to a part of a pixel
    let was = 1;
    for (let s = 0.5; s <= most; s += 0.5) {
      const u = x + nx * s, v = y + ny * s, x0 = Math.floor(u), y0 = Math.floor(v);
      if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) return s;
      const fx = u - x0, fy = v - y0, o = y0 * w + x0, now = ((soft[o] * (1 - fx) + soft[o + 1] * fx) * (1 - fy) + (soft[o + w] * (1 - fx) + soft[o + w + 1] * fx) * fy) / 255;
      if (now < 0.5) return s - 0.5 + (0.5 * (was - 0.5)) / (was - now || 1);
      was = now;
    }
    return Infinity;
  };
  const solid = (x: number, y: number): boolean => { const u = Math.round(x), v = Math.round(y); return u >= 0 && v >= 0 && u < w && v < h && m[v * w + u] === 1; };
  /** The middle of the line beside a place of a row and half its width there, by how far the ink goes across it; null where that cannot be told, as in a crossing. */
  const across = (row: number[], closed: boolean, i: number): [number, number, number] | null => {
    const c = row.length, j = row[i], x = j % w, y = (j - x) / w, r = wide(j), reach = Math.max(3, Math.min(8, Math.round(r))), a = closed ? row[(i + c - reach) % c] : row[Math.max(0, i - reach)], b = closed ? row[(i + reach) % c] : row[Math.min(c - 1, i + reach)];
    const tx = (b % w) - (a % w), ty = Math.floor(b / w) - Math.floor(a / w), l = Math.hypot(tx, ty), most = Math.max(3, 0.6 * r);
    if (!l) return null;
    const nx = -ty / l, ny = tx / l, e = extent(x, y, nx, ny, r + most + 1), f = extent(x, y, -nx, -ny, r + most + 1);
    return Number.isFinite(e + f) && Math.abs(e - f) < most ? [x + (nx * (e - f)) / 2, y + (ny * (e - f)) / 2, (e + f) / 2] : null;
  };
  // the parts of a row between patches; a short one belongs to the patch it runs out of
  const partsOf = (row: number[]): [number, number][] => { const out: [number, number][] = []; for (let a = 0, b = 0; a < row.length; a = b + 1) { b = a; while (b < row.length && !patch[row[b]]) b++; if (b > a) out.push([a, b]); } return out; };
  for (const { px: row, closed } of runs) {
    const parts = partsOf(row);
    if (parts.length === 1 && parts[0][1] - parts[0][0] === row.length) continue;
    for (const [a, b] of parts) {
      const all = row.slice(a, b).map(wide).sort((p, q) => p - q), usual = all[all.length >> 1];
      if (b - a < 4 * usual) { stamp(row, a, b); continue; }
      // and so does the end of a longer one, where the two run together
      let lo = a, hi = b;
      const apart = (k: number): boolean => { const at = across(row, closed, k); return !!at && at[2] < 1.15 * usual + 0.7; };
      if (a) while (lo < hi && !apart(lo)) lo++;
      if (b < row.length) while (hi > lo && !apart(hi - 1)) hi--;
      if (lo > a) stamp(row, a, lo);
      if (hi < b) stamp(row, hi, b);
    }
  }

  const colors = new Map<number, InkColor>(), drawn = new Uint8Array(n);
  const put = (row: number[], closed: boolean, joins: [boolean, boolean], tips: [boolean, boolean]): void => {
    const k = hue[row[row.length >> 1]], n0 = row.length, sure = new Uint8Array(n0), list = row.map((j, i): [number, number, number] => { const own = across(row, closed, i); if (own) sure[i] = 1; return own ?? [j % w, Math.floor(j / w), Math.max(0.4, wide(j) - 0.35)]; });
    const corners = cornersOf(Float32Array.from(list.flat()), closed, solid);
    for (const { at, x, y, reach } of corners) {
      const a = list[(at - reach + n0) % n0], b = list[(at + reach) % n0], r = (a[2] + b[2]) / 2;
      for (let s = -reach + 1; s < reach; s++) { const o = (at + s + n0) % n0, e = s < 0 ? a : b, t = Math.abs(s) / reach; list[o] = [x + (e[0] - x) * t, y + (e[1] - y) * t, r + (e[2] - r) * t]; sure[o] = 1; }
    }
    // straight on over a place where the width cannot be told, if it is a short one
    const told = list.slice();
    for (let i = 0; i < n0; i++) {
      if (sure[i]) continue;
      const reach = Math.ceil(2.5 * wide(row[i])) + 2;
      let a = 1, b = 1;
      while (a <= reach && (closed || i - a >= 0) && !sure[(i - a + n0) % n0]) a++;
      while (b <= reach && (closed || i + b < n0) && !sure[(i + b) % n0]) b++;
      if (a > reach || b > reach || (!closed && (i - a < 0 || i + b >= n0))) continue;
      const p = told[(i - a + n0) % n0], q = told[(i + b) % n0], t = a / (a + b);
      list[i] = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
    }
    // a little way into a patch, whose edge is round there
    let before = 0;
    for (const end of [0, 1]) {
      if (!joins[end] || list.length < 4) continue;
      const a = list[end ? list.length - 1 : 0], b = list[end ? Math.max(0, list.length - 7) : Math.min(list.length - 1, 6)], l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
      for (let d = 1; d <= a[2] + 1; d++) { const next: [number, number, number] = [a[0] + ((a[0] - b[0]) / l) * d, a[1] + ((a[1] - b[1]) / l) * d, a[2]]; if (end) list.push(next); else { list.unshift(next); before++; } }
    }
    // and out to where the line ends, which may be cut straight there
    const flat: [boolean, boolean] = [false, false];
    for (const end of [0, 1]) {
      if (!tips[end] || list.length < 4) continue;
      const a = list[end ? list.length - 1 : 0], b = list[end ? Math.max(0, list.length - 7) : Math.min(list.length - 1, 6)], r = Math.max(a[2], b[2]), l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, tx = (a[0] - b[0]) / l, ty = (a[1] - b[1]) / l, e = extent(a[0], a[1], tx, ty, 3 * r + 3);
      if (!Number.isFinite(e)) continue;
      const near = (k: number): boolean => solid(a[0] + tx * (e - 1) - ty * k, a[1] + ty * (e - 1) + tx * k);
      flat[end] = r > 1.5 && near(0.75 * r) && near(-0.75 * r);
      for (let d = 1, to = flat[end] ? e : e - a[2]; to > 0.5; d++) { const at = Math.min(d, to), next: [number, number, number] = [a[0] + tx * at, a[1] + ty * at, flat[end] ? r : a[2]]; if (end) list.push(next); else { list.unshift(next); before++; } if (d >= to) break; }
    }
    const c = list.length, p = Float32Array.from(list.flat()), pins = corners.map((o) => o.at + before), pin = new Set(pins);
    const half0 = p[(c >> 1) * 3 + 2], q = evened(evened(p, closed, Math.max(2, half0 / 3), pins), closed, Math.max(8, half0), pins, 2);
    // as many places as the line needs: fewer on a thick one
    const pts: number[] = [], sharp: number[] = [];
    let gone = Infinity;
    for (let i = 0; i < c; i++) {
      const o = i * 3, r = q[o + 2];
      disc(drawn, q[o], q[o + 1], 1.15 * r + 1.2);
      if (i) gone += Math.hypot(q[o] - q[o - 3], q[o + 1] - q[o - 2]);
      if (!pin.has(i) && gone < Math.max(1.5, Math.min(4, r * 0.15)) && (closed || i < c - 1)) continue;
      if (pin.has(i)) {
        sharp.push(pts.length / 3);
        // the point of the corner
        const a = ((i - 1 + c) % c) * 3, b = ((i + 1) % c) * 3, ul = Math.hypot(q[o] - q[a], q[o + 1] - q[a + 1]) || 1, vl = Math.hypot(q[b] - q[o], q[b + 1] - q[o + 1]) || 1, ox = (q[o] - q[a]) / ul - (q[b] - q[o]) / vl, oy = (q[o + 1] - q[a + 1]) / ul - (q[b + 1] - q[o + 1]) / vl, l = Math.hypot(ox, oy) || 1, sin = Math.sqrt(Math.max(0.01, 1 - (l * l) / 4));
        for (let s = 1; s < r / sin; s++) disc(drawn, q[o] + (ox / l) * s, q[o + 1] + (oy / l) * s, r - s * sin + 0.15 * r + 1.2);
      }
      pts.push(q[o] + 0.5, q[o + 1] + 0.5, r);
      gone = 0;
    }
    // a brush may paint less than solid, and what it painted over a fill is solid again
    const clear = row.map((j) => px[j * 4 + 3]).sort((a, b) => a - b)[row.length >> 1], group = k * 32 + Math.round(clear / 12);
    let to = colors.get(group);
    if (!to) { const t = tones[k] ?? tones[inks[0]]; to = { rgba: [Math.round(t.r), Math.round(t.g), Math.round(t.b), clear > 250 ? 255 : clear], lines: [] }; colors.set(group, to); }
    to.lines.push({ pts: Float32Array.from(pts), closed, ...(sharp.length ? { sharp } : {}), ...(joins[0] || joins[1] ? { joins } : {}), ...(flat[0] || flat[1] ? { flat } : {}) });
  };
  for (const { px: row, closed } of runs) {
    const parts = partsOf(row);
    const tips: [boolean, boolean] = [!closed && ends.get(row[0]) === 1, !closed && ends.get(row[row.length - 1]) === 1];
    if (parts.length === 1 && parts[0][1] - parts[0][0] === row.length) put(row, closed, [false, false], tips);
    else for (const [a, b] of parts) if (b - a > 2) put(row.slice(a, b), false, [a > 0, b < row.length], [!a && tips[0], b === row.length && tips[1]]);
  }
  if (!colors.size) return null;
  // what no line covers stays in the picture too
  const left = (i: number): boolean => m[i] === 1 && !drawn[i] && !patch[i], spare: number[] = [];
  for (let i = w; i < n - w; i++) if (left(i) && (patch[i - 1] || patch[i + 1] || patch[i - w] || patch[i + w])) spare.push(i);
  // all that hangs together with a patch is of it
  while (spare.length) { const i = spare.pop() as number; if (!left(i)) continue; patch[i] = 1; for (const e of [1, -1, w, -w]) if (i + e >= w && i + e < n - w && left(i + e)) spare.push(i + e); }
  for (let i = w; i < n - w; i++) if (left(i) && left(i - 1) && left(i + 1) && left(i - w) && left(i + w)) spare.push(i);
  for (const i of spare) for (let k = 0; k < 8; k++) { const j = i + DX[k] + DY[k] * w; if (m[j]) patch[j] = 1; patch[i] = 1; }

  // the picture without its lines
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let i = 0; i < n; i++) {
    if (!hole[i]) continue;
    // nothing is taken out of a patch, its soft edge included
    let by = patch[i] === 1;
    for (let k = 0; k < 8 && !by; k++) { const u = (i % w) + DX[k] * 2, j = i + DX[k] * 2 + DY[k] * 2 * w; if (u >= 0 && u < w && j >= 0 && j < n) by = patch[j] === 1; }
    if (by) { hole[i] = 0; patch[i] = 2; continue; }
    const x = i % w, y = (i - x) / w;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  if (x1 < x0) return null;
  from.fill(-1);
  const off = (i: number, s: number): number => { const x = i % w, sx = s % w, dx = x - sx, dy = (i - x - s + sx) / w; return dx * dx + dy * dy; };
  let wave: number[] = [];
  for (let y = y0; y <= y1; y++) for (let x = x0, i = y * w + x0; x <= x1; x++, i++) {
    if (!hole[i]) continue;
    if (hole[i] === 2) from[i] = i;
    else for (let k = 0; k < 8; k++) { const u = x + DX[k], v = y + DY[k], j = v * w + u; if (u < 0 || v < 0 || u >= w || v >= h || hole[j] || patch[j]) continue; if (from[i] < 0 || off(i, j) < off(i, from[i])) from[i] = j; }
    if (from[i] >= 0) wave.push(i);
  }
  while (wave.length) {
    const next: number[] = [];
    for (const i of wave) { const x = i % w; for (let k = 0; k < 8; k++) { const u = x + DX[k], j = i + DX[k] + DY[k] * w; if (u < 0 || u >= w || j < 0 || j >= n || !hole[j]) continue; if (from[j] < 0) { from[j] = from[i]; next.push(j); } else if (off(j, from[i]) < off(j, from[j]) - 0.01) { from[j] = from[i]; next.push(j); } } }
    wave = next;
  }
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1, cut = new Uint8Array(cw * ch), under = new Uint8ClampedArray(cw * ch * 4);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const i = (y + y0) * w + x + x0, o = y * cw + x;
    if (!hole[i]) continue;
    cut[o] = 255;
    const s = from[i] * 4;
    if (s >= 0) { under[o * 4] = px[s]; under[o * 4 + 1] = px[s + 1]; under[o * 4 + 2] = px[s + 2]; under[o * 4 + 3] = px[s + 3]; }
  }
  return { colors: [...colors.values()], x: x0, y: y0, w: cw, h: ch, hole: cut, under };
}
