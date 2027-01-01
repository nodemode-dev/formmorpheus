// Keep Line Width: a picture that a Warp, a Distort or a Mesh bends, with the lines drawn in it as wide as they were. The
// picture is taken along without its lines (ink-lines.ts finds them), and they are drawn again along their middles, each
// part with the piece of the picture it lies on, so a fold covers what is under it. A block drawn with paths needs none of
// this: its paths are bent themselves (bend-paths.ts, vector-mesh.ts).
import { memory } from '../platform/ipad-memory';
import { inkOf, type InkLine } from './ink-lines';
import type { Animated } from './keys';
import { bentRect, drawTriangles, localToStage, withMeshLines, type Quads, type Rect, type WarpView } from './warp-draw';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
/** Draws the flat block: `scale` pixels to one of its own, its place (x, y) at the corner. */
export type DrawFlat = (ctx: OffscreenCanvasRenderingContext2D, scale: number, x: number, y: number, w: number, h: number) => void;

/** The lines of a block in its own space, and what takes them out of its picture: the places of that, in rows of pixels (where each starts and how many they are), and what is there without them. */
interface Kept { colors: { css: string; lines: InkLine[] }[]; rows: Uint32Array; under: Uint8ClampedArray; w: number; h: number; box: Rect; flat?: { s: OffscreenCanvas; scale: number } }

/** Pixels the lines are looked for in at the most, and the longest side of the small picture that tells whether a block changed. */
const AREA = 2_900_000, PROBE = 480;
/** How many pictures are kept with their lines, so that a flipbook finds them again every time round, and of how many the picture without them is. */
const KEPT = 120, FLATS = 3;

const ids = new WeakMap<object, number>();
let lastId = 0;
const idOf = (o: object | null | undefined): number => { if (!o) return 0; let id = ids.get(o); if (!id) { id = ++lastId; ids.set(o, id); } return id; };

const canvases: Record<string, OffscreenCanvas> = {};
/** A reused clear surface that is read back. */
function clean(slot: string, w: number, h: number): OffscreenCanvasRenderingContext2D {
  const s = canvases[slot] ??= new OffscreenCanvas(w, h);
  if (s.width !== w || s.height !== h) { s.width = w; s.height = h; }
  const g = s.getContext('2d', { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, h);
  return g;
}

const kept = new Map<string, Kept | null>(), flats: Kept[] = [];

/** What an Ink takes out, as rows of pixels: a picture is mostly empty of lines. */
function rowsOf(hole: Uint8Array, under: Uint8ClampedArray): { rows: Uint32Array; under: Uint8ClampedArray } {
  const rows: number[] = [];
  let all = 0;
  for (let i = 0; i < hole.length; i++) if (hole[i]) { const from = i; while (i < hole.length && hole[i]) i++; rows.push(from, i - from); all += i - from; }
  const out = new Uint8ClampedArray(all * 4);
  for (let k = 0, o = 0; k < rows.length; k += 2) { out.set(under.subarray(rows[k] * 4, (rows[k] + rows[k + 1]) * 4), o); o += rows[k + 1] * 4; }
  return { rows: Uint32Array.from(rows), under: out };
}

/** The lines of a block that is drawn in `rect` of its own space, null where it has none. `of`: what it is drawn from; looked for again only when that or the picture changes. */
export function linesOf(rect: Rect, of: ReadonlyArray<object | null | undefined>, draw: DrawFlat): Kept | null {
  const small = Math.min(1, PROBE / Math.max(rect.w, rect.h)), pw = Math.max(1, Math.round(rect.w * small)), ph = Math.max(1, Math.round(rect.h * small)), probe = clean('probe', pw, ph);
  draw(probe, small, rect.x, rect.y, pw, ph);
  const px = new Uint32Array(probe.getImageData(0, 0, pw, ph).data.buffer);
  let sum = 2166136261, x0 = pw, y0 = ph, x1 = -1, y1 = -1;
  for (let y = 0, i = 0; y < ph; y++) for (let x = 0; x < pw; x++, i++) { const v = px[i]; sum = Math.imul(sum ^ v, 16777619) ^ (sum >>> 15); if (v) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
  const key = `${of.map(idOf).join()}|${sum}|${rect.x},${rect.y},${rect.w},${rect.h}`, have = kept.get(key);
  if (have !== undefined) { kept.delete(key); kept.set(key, have); return have; }
  let out: Kept | null = null;
  if (x1 >= x0) {
    // only as much of it as is drawn on, and a little round that
    const bx = Math.max(rect.x, Math.floor(rect.x + (x0 - 2) / small)), by = Math.max(rect.y, Math.floor(rect.y + (y0 - 2) / small)), bw = Math.min(rect.x + rect.w, Math.ceil(rect.x + (x1 + 3) / small)) - bx, bh = Math.min(rect.y + rect.h, Math.ceil(rect.y + (y1 + 3) / small)) - by;
    // a small movie is drawn larger for it, or its thin lines would be a pixel wide
    const scale = Math.min(Math.max(1, Math.min(1.5, 1920 / Math.max(rect.w, rect.h))), Math.sqrt(Math.min(AREA, memory.get('flatArea') / 4) / (bw * bh))), w = Math.max(1, Math.ceil(bw * scale)), h = Math.max(1, Math.ceil(bh * scale)), g = clean('work', w, h);
    draw(g, scale, bx, by, w, h);
    const ink = inkOf(g.getImageData(0, 0, w, h).data, w, h);
    const at = (p: Float32Array): Float32Array => p.map((v, i) => (i % 3 === 2 ? v / scale : v / scale + (i % 3 ? by : bx)));
    if (ink) out = {
      colors: ink.colors.map(({ rgba, lines }) => ({ css: `rgba(${rgba[0]},${rgba[1]},${rgba[2]},${rgba[3] / 255})`, lines: lines.map((l) => ({ ...l, pts: at(l.pts) })) })),
      ...rowsOf(ink.hole, ink.under), w: ink.w, h: ink.h, box: { x: ink.x / scale + bx, y: ink.y / scale + by, w: ink.w / scale, h: ink.h / scale },
    };
  }
  while (kept.size >= KEPT) kept.delete(kept.keys().next().value as string);
  kept.set(key, out);
  return out;
}

/** The picture of a block without its lines, what is beside them going on to their middles: `rect` of its space, `scale` pixels to one of its own. Kept for the next frame. */
export function unlined(by: Kept, rect: Rect, scale: number, draw: DrawFlat): OffscreenCanvas {
  if (by.flat?.scale === scale) return by.flat.s;
  const w = Math.max(1, Math.ceil(rect.w * scale)), h = Math.max(1, Math.ceil(rect.h * scale)), old = by.flat ? flats.splice(flats.indexOf(by), 1)[0] : flats.length >= FLATS ? flats.shift() : undefined;
  const s = old?.flat?.s ?? new OffscreenCanvas(w, h), g = s.getContext('2d') as OffscreenCanvasRenderingContext2D;
  if (old) delete old.flat;
  if (s.width !== w || s.height !== h) { s.width = w; s.height = h; }
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, h);
  draw(g, scale, rect.x, rect.y, w, h);
  const hole = clean('hole', by.w, by.h), under = clean('under', by.w, by.h), cut = new ImageData(by.w, by.h), fill = new ImageData(by.w, by.h);
  for (let k = 0, o = 0; k < by.rows.length; k += 2) {
    const from = by.rows[k], n = by.rows[k + 1];
    for (let i = from; i < from + n; i++) cut.data[i * 4 + 3] = 255;
    fill.data.set(by.under.subarray(o * 4, (o + n) * 4), from * 4);
    o += n;
  }
  hole.putImageData(cut, 0, 0); under.putImageData(fill, 0, 0);
  const at = [(by.box.x - rect.x) * scale, (by.box.y - rect.y) * scale, by.box.w * scale, by.box.h * scale] as const;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.globalCompositeOperation = 'destination-out';
  g.drawImage(hole.canvas, ...at);
  g.globalCompositeOperation = 'lighter';
  g.drawImage(under.canvas, ...at);
  g.globalCompositeOperation = 'source-over';
  by.flat = { s, scale };
  flats.push(by);
  return s;
}

/** Tells on which triangle of a list a place of the picture lies, and where that takes it. */
class Spots {
  private readonly x0: number; private readonly y0: number; private readonly kx: number; private readonly ky: number;
  private readonly first: Uint32Array; private readonly list: Uint32Array;
  private static readonly N = 64;
  x = 0; y = 0;

  constructor(private readonly t: Float32Array) {
    const N = Spots.N, n = t.length / 12;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let p = 0; p < t.length; p += 12) for (let i = 0; i < 6; i += 2) { x0 = Math.min(x0, t[p + i]); x1 = Math.max(x1, t[p + i]); y0 = Math.min(y0, t[p + i + 1]); y1 = Math.max(y1, t[p + i + 1]); }
    this.x0 = x0; this.y0 = y0; this.kx = N / (x1 - x0 || 1); this.ky = N / (y1 - y0 || 1);
    const first = new Uint32Array(N * N + 1), each = (fn: (cell: number, tri: number) => void): void => {
      for (let q = 0; q < n; q++) {
        const p = q * 12, i0 = this.on((Math.min(t[p], t[p + 2], t[p + 4]) - x0) * this.kx), i1 = this.on((Math.max(t[p], t[p + 2], t[p + 4]) - x0) * this.kx), j0 = this.on((Math.min(t[p + 1], t[p + 3], t[p + 5]) - y0) * this.ky), j1 = this.on((Math.max(t[p + 1], t[p + 3], t[p + 5]) - y0) * this.ky);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * N + i, q);
      }
    };
    each((cell) => { first[cell + 1]++; });
    for (let i = 0; i < N * N; i++) first[i + 1] += first[i];
    const at = first.slice(), list = new Uint32Array(first[N * N]);
    each((cell, q) => { list[at[cell]++] = q; });
    this.first = first; this.list = list;
  }

  private on(v: number): number { return Math.min(Spots.N - 1, Math.max(0, Math.floor(v))); }

  /** The triangle the place lies on, -1 for none; `x` and `y` are then where it goes. */
  find(x: number, y: number): number {
    const cell = this.on((y - this.y0) * this.ky) * Spots.N + this.on((x - this.x0) * this.kx), t = this.t;
    for (let i = this.first[cell]; i < this.first[cell + 1]; i++) {
      const p = this.list[i] * 12, ux = t[p + 2] - t[p], uy = t[p + 3] - t[p + 1], vx = t[p + 4] - t[p], vy = t[p + 5] - t[p + 1], dx = x - t[p], dy = y - t[p + 1], det = ux * vy - uy * vx;
      if (Math.abs(det) < 1e-9) continue;
      const b = (dx * vy - dy * vx) / det, c = (ux * dy - uy * dx) / det;
      if (b < -1e-5 || c < -1e-5 || b + c > 1.00001) continue;
      this.x = t[p + 6] + b * (t[p + 8] - t[p + 6]) + c * (t[p + 10] - t[p + 6]);
      this.y = t[p + 7] + b * (t[p + 9] - t[p + 7]) + c * (t[p + 11] - t[p + 7]);
      return this.list[i];
    }
    return -1;
  }

  /** How much wider a triangle makes what runs the way (x, y) on it, across that way. */
  across(tri: number, x: number, y: number): number {
    const t = this.t, p = tri * 12, ux = t[p + 2] - t[p], uy = t[p + 3] - t[p + 1], vx = t[p + 4] - t[p], vy = t[p + 5] - t[p + 1], det = ux * vy - uy * vx, px = t[p + 8] - t[p + 6], py = t[p + 9] - t[p + 7], qx = t[p + 10] - t[p + 6], qy = t[p + 11] - t[p + 7];
    const b = (x * vy - y * vx) / det, c = (ux * y - uy * x) / det, l = Math.hypot(b * px + c * qx, b * py + c * qy);
    return l > 1e-6 ? (Math.abs((px * qy - py * qx) / det) * Math.hypot(x, y)) / l : 1;
  }
}

/** Lines as one outline, so that where two of them meet nothing is drawn twice: every part is added the same way round. */
class Ribbon {
  readonly path = new Path2D();
  private row: number[] = [];
  private sharp = new Set<number>();

  /** `sharp`: the line turns with a point here. */
  add(x: number, y: number, r: number, sharp = false): void { if (sharp) this.sharp.add(this.row.length / 3); this.row.push(x, y, r); }

  private face(...c: number[]): void {
    let sum = 0;
    for (let i = 0, n = c.length; i < n; i += 2) sum += c[i] * c[(i + 3) % n] - c[(i + 2) % n] * c[i + 1];
    const back = sum < 0;
    // left open: a fill closes it, and closing thousands of them in one path is slow
    for (let i = 0; i < c.length; i += 2) { const k = back ? c.length - 2 - i : i; if (i) this.path.lineTo(c[k], c[k + 1]); else this.path.moveTo(c[k], c[k + 1]); }
  }

  private dot(i: number): void { const [x, y, r] = this.row.slice(i * 3, i * 3 + 3); this.path.moveTo(x + r, y); this.path.arc(x, y, r, 0, Math.PI * 2); }

  /** Ends the line here. `round`: which of its ends are ends of the drawn line. */
  end(round: [boolean, boolean], closed = false): void {
    const q = this.row, n = q.length / 3, parts = closed ? n : n - 1;
    // the way every part runs, and across it at every place: halfway between its two parts, or at a point that of each
    const way: [number, number][] = [], across: [number, number][] = [];
    for (let i = 0; i < parts; i++) { const a = i * 3, b = ((i + 1) % n) * 3, x = q[b] - q[a], y = q[b + 1] - q[a + 1], l = Math.hypot(x, y); way.push(l ? [x / l, y / l] : way[i - 1] ?? [1, 0]); }
    const points = new Set<number>();
    for (let i = 0; i < n; i++) {
      const u = way[closed ? (i + parts - 1) % parts : Math.max(0, i - 1)] ?? [1, 0], v = way[closed ? i : Math.min(parts - 1, i)] ?? u, tx = u[0] + v[0], ty = u[1] + v[1], l = Math.hypot(tx, ty) || 1, cos = u[0] * v[0] + u[1] * v[1];
      across.push([-ty / l, tx / l]);
      if (cos > 0.94) continue;
      const x = q[i * 3], y = q[i * 3 + 1], r = q[i * 3 + 2], out = u[0] * v[1] - u[1] * v[0] > 0 ? -1 : 1, long = Math.sqrt(2 / Math.max(1e-6, 1 + cos));
      if (!this.sharp.has(i) || long > 10) { this.dot(i); continue; }
      points.add(i);
      this.face(x, y, x - u[1] * r * out, y + u[0] * r * out, x + across[i][0] * r * long * out, y + across[i][1] * r * long * out, x - v[1] * r * out, y + v[0] * r * out);
    }
    for (let i = 0; i < parts; i++) {
      const j = (i + 1) % n, a = i * 3, b = j * 3, own: [number, number] = [-way[i][1], way[i][0]], na = points.has(i) ? own : across[i], nb = points.has(j) ? own : across[j], ax = na[0] * q[a + 2], ay = na[1] * q[a + 2], bx = nb[0] * q[b + 2], by = nb[1] * q[b + 2];
      const c = [q[a] + ax, q[a + 1] + ay, q[b] + bx, q[b + 1] + by, q[b] - bx, q[b + 1] - by, q[a] - ax, q[a + 1] - ay], side = (o: number, p: number, r: number): number => (c[p] - c[o]) * (c[r + 1] - c[o + 1]) - (c[p + 1] - c[o + 1]) * (c[r] - c[o]), s = [side(0, 2, 4), side(2, 4, 6), side(4, 6, 0), side(6, 0, 2)];
      if (s.every((v) => v >= 0) || s.every((v) => v <= 0)) this.face(...c); else { this.face(c[0], c[1], c[2], c[3], c[6], c[7]); this.face(c[2], c[3], c[4], c[5], c[6], c[7]); }
    }
    if (n && !closed) { if (round[0]) this.dot(0); if (round[1] && n > 1) this.dot(n - 1); }
    this.row = []; this.sharp.clear();
  }
}

/** Draws a bent block with its lines as wide as they were. `flat`: its picture without them (unlined); `t`: the triangles that bend it. */
export function drawEven(ctx: Ctx, flat: OffscreenCanvas, by: Kept, a: Animated, view: WarpView, w: number, h: number, rect: Rect, t: Quads): void {
  const ks = view.srcScale ?? view.scale, k = view.scale, spots = new Spots(t), sheets = t.sheets ?? [0], p = [0, 0], q = [0, 0], r = [0, 0];
  const src = a.lines ? withMeshLines(flat, a, ks, rect, view.fx, view.fy) : flat;
  localToStage(a, w, h, 0, 0, p); localToStage(a, w, h, 1, 0, q); localToStage(a, w, h, 0, 1, r);
  const size = k * Math.sqrt(Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])));
  // the sheet a place lies on, -1 where nothing of the picture is left
  const sheetOf = (x: number, y: number): number => { const at = spots.find(x, y); if (at < 0) return -1; let s = sheets.length - 1; while (s && sheets[s] > at) s--; return s; };
  const ribbons = by.colors.map(() => sheets.map(() => null as Ribbon | null)), ribbon = (c: number, s: number): Ribbon => (ribbons[c][s] ??= new Ribbon());
  const put = (to: Ribbon, half: number, sharp = false): void => to.add(view.ox + spots.x * k, view.oy + spots.y * k, half * size, sharp);
  by.colors.forEach(({ lines }, c) => {
    for (const { pts, closed, joins, flat: cut, sharp } of lines) {
      const n = pts.length / 3, points = new Set(sharp);
      // where it runs into a patch of the picture it is as wide as that has become, and evens out from there
      const swell = new Float32Array(joins ? n : 0).fill(1);
      if (joins) for (const end of [0, 1]) {
        if (!joins[end]) continue;
        const first = end ? n - 1 : 0, by = end ? -1 : 1, at = spots.find(pts[first * 3], pts[first * 3 + 1]);
        if (at < 0) continue;
        const wider = spots.across(at, pts[(first + by) * 3] - pts[first * 3], pts[(first + by) * 3 + 1] - pts[first * 3 + 1]) * (k / size), reach = 8 * pts[first * 3 + 2];
        for (let i = first, d = 0; i >= 0 && i < n && d < reach; i += by) { const u = d / reach, e = 1 - u * u * (3 - 2 * u); swell[i] *= 1 + (wider - 1) * e; if (i + by >= 0 && i + by < n) d += Math.hypot(pts[(i + by) * 3] - pts[i * 3], pts[(i + by) * 3 + 1] - pts[i * 3 + 1]); }
      }
      let on = -1, whole = true, from = true;
      const last = closed ? n : n - 1;
      for (let i = 0; i <= last; i++) {
        const o = (i % n) * 3, s = sheetOf(pts[o], pts[o + 1]), bx = spots.x, by1 = spots.y;
        if (i && s !== on) {
          // the line goes on in another sheet, or ends where the picture was cut: as near to that place as can be told
          whole = false;
          const b = ((i - 1) % n) * 3, mid = (u: number, e: number): number => pts[b + e] + (pts[o + e] - pts[b + e]) * u;
          let lo = 0, hi = 1;
          for (let z = 0; z < 9; z++) { const u = (lo + hi) / 2; if (sheetOf(mid(u, 0), mid(u, 1)) === on) lo = u; else hi = u; }
          if (on >= 0) { sheetOf(mid(lo, 0), mid(lo, 1)); put(ribbon(c, on), mid(lo, 2)); ribbon(c, on).end([from && !joins?.[0] && !cut?.[0], false]); }
          if (s >= 0 && sheetOf(mid(hi, 0), mid(hi, 1)) === s) put(ribbon(c, s), mid(hi, 2));
          from = false;
        }
        on = s;
        if (s < 0 || (closed && whole && i === last)) continue;
        spots.x = bx; spots.y = by1;
        put(ribbon(c, s), pts[o + 2] * (joins ? swell[i % n] : 1), points.has(i % n));
      }
      if (on >= 0) ribbon(c, on).end([from && !closed && !joins?.[0] && !cut?.[0], !closed && !joins?.[1] && !cut?.[1]], closed && whole);
    }
  });
  const grid = a.lines ? gridOn(a, rect, spots, sheetOf, sheets.length, view) : null;
  sheets.forEach((start, s) => {
    const part = t.subarray(start * 12, s + 1 < sheets.length ? sheets[s + 1] * 12 : t.length);
    if (part.length) drawTriangles(ctx, src, part, view);
    by.colors.forEach(({ css }, c) => {
      const one = ribbons[c][s];
      if (!one) return;
      ctx.fillStyle = css;
      ctx.fill(one.path, 'nonzero');
      if (!grid || !a.lines) return;
      ctx.save();
      ctx.clip(one.path, 'nonzero');
      ctx.strokeStyle = a.lines.color;
      ctx.lineWidth = Math.max(1, 1.5 * k);
      ctx.stroke(grid[s]);
      ctx.restore();
    });
  });
}

/** The Mesh lines over the lane's box, bent, for each sheet: on a line that is drawn again they are missing. */
function gridOn(a: Animated, rect: Rect, spots: Spots, sheetOf: (x: number, y: number) => number, count: number, view: WarpView): Path2D[] {
  const out = Array.from({ length: count }, () => new Path2D()), b = bentRect(a, rect), step = Math.max(b.w, b.h) / (a.lines?.count ?? 32);
  const line = (x: number, y: number, up: boolean): void => {
    const long = up ? b.h : b.w, n = Math.max(1, Math.ceil(long / (step / 4)));
    let on = -1;
    for (let i = 0; i <= n; i++) {
      const s = sheetOf(up ? x : x + (long * i) / n, up ? y + (long * i) / n : y);
      if (s >= 0) { const u = view.ox + spots.x * view.scale, v = view.oy + spots.y * view.scale; if (s === on) out[s].lineTo(u, v); else out[s].moveTo(u, v); }
      on = s;
    }
  };
  if (step > 0) { for (let x = b.x; x <= b.x + b.w + 1e-6; x += step) line(x, b.y, true); for (let y = b.y; y <= b.y + b.h + 1e-6; y += step) line(b.x, y, false); }
  return out;
}
