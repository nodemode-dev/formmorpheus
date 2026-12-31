// The ground a skeleton's mesh stands on: where a Drawing, a Flipbook or a picture has ink, cell by cell, and how far a
// bone is from each corner of the mesh along that ink. An arm that hangs beside a body is near it across the gap but far
// from it by way of the shoulder, so the body stays when the arm is lifted. Pure apart from reading the ink.
import { canvasOf } from './canvas';
import type { InkMask, InkOf } from './ink';
import { flipIndexAt } from './model';
import { srcFrame } from './retime';
import type { Content, Movie } from './types';
import { vectorHooks } from './vector-hooks';
import { contentRect, type Rect } from './warp-draw';

/** The ink of a block at a frame, in the rectangle of the content it covers. */
export interface Cover { key: string; box: Rect; mask: InkMask; /** The share of the rectangle that has ink. */ share: number }

const shareOf = (m: InkMask): number => { let n = 0; for (const v of m.on) n += v; return n / m.on.length; };

const covers = new Map<string, Cover | null>();
const COVERS_KEPT = 96;

/** The pictures a block draws at its own local frame `local`; null for what is not made of pictures. */
function pictures(c: Content, local: number): string[] | null {
  const shown = (layers: Content['layers']): string[] => layers.flatMap((l) => (l.group || !l.visible || l.opacity <= 0 || !l.pixels ? [] : [l.pixels]));
  if (c.kind === 'image') return c.asset ? [c.asset] : null;
  if (c.kind === 'drawing') return shown(c.layers);
  if (c.kind !== 'flipbook') return null;
  const f = srcFrame(c, local);
  return c.flip.flatMap((t) => { const i = t.hidden || t.opacity <= 0 ? -1 : flipIndexAt(t, f); return i < 0 ? [] : shown(t.frames[i].layers); });
}

/** Where a block has ink at a frame; null where that says nothing: another kind of block, a picture that fills its frame, or one still decoding. */
export function coverOf(c: Content, movie: Movie, local: number, ink: InkOf | null): Cover | null {
  const ids = ink?.mask ? pictures(c, local) : null;
  if (!ids?.length || !ink?.mask) return null;
  const box = c.kind === 'image' ? contentRect(c, movie) : canvasOf(c, movie), key = `${box.x},${box.y},${box.w},${box.h}|${ids.join()}`;
  const have = covers.get(key);
  if (have !== undefined) return have;
  let all: InkMask | null = null;
  for (const id of ids) {
    const m = ink.mask(id);
    if (m === undefined) return null;
    if (!m) continue;
    if (!all) { all = { w: m.w, h: m.h, on: m.on.slice() }; continue; }
    for (let y = 0; y < all.h; y++) for (let x = 0; x < all.w; x++) if (m.on[Math.floor((y * m.h) / all.h) * m.w + Math.floor((x * m.w) / all.w)]) all.on[y * all.w + x] = 1;
  }
  const out: Cover | null = all && all.on.includes(0) ? { key, box, mask: all, share: shareOf(all) } : null;
  if (covers.size >= COVERS_KEPT) covers.delete(covers.keys().next().value as string);
  covers.set(key, out);
  return out;
}

const DRAWN = 512;

/** The ink of a Vector drawing at a frame, by drawing it small; for one look at it, so not kept. */
export function drawnCover(c: Content, movie: Movie, local: number): Cover | null {
  const box = canvasOf(c, movie), k = DRAWN / Math.max(box.w, box.h), w = Math.max(1, Math.round(box.w * k)), h = Math.max(1, Math.round(box.h * k));
  const g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  if (!g || !vectorHooks.draw) return null;
  g.setTransform(k, 0, 0, k, -box.x * k, -box.y * k);
  vectorHooks.draw(g, { ...c, rig: undefined, mesh: undefined }, local, movie, null, null, null, []);
  const px = g.getImageData(0, 0, w, h).data;
  const mask = { w, h, on: Uint8Array.from({ length: w * h }, (_, i) => (px[i * 4 + 3] > 0 ? 1 : 0)) };
  return { key: '', box, mask, share: shareOf(mask) };
}

/** Which cells of a grid have ink: `cols` by `rows` cells from (x, y), each w by h. Null when all have, or none has. */
export function cellsOn(cover: Cover, x: number, y: number, w: number, h: number, cols: number, rows: number): Uint8Array | null {
  const { box, mask } = cover, kx = mask.w / box.w, ky = mask.h / box.h, on = new Uint8Array(cols * rows);
  let n = 0;
  for (let j = 0; j < rows; j++) {
    const y0 = Math.max(0, Math.floor((y + j * h - box.y) * ky + 1e-6)), y1 = Math.min(mask.h, Math.ceil((y + (j + 1) * h - box.y) * ky - 1e-6));
    for (let i = 0; i < cols; i++) {
      const x0 = Math.max(0, Math.floor((x + i * w - box.x) * kx + 1e-6)), x1 = Math.min(mask.w, Math.ceil((x + (i + 1) * w - box.x) * kx - 1e-6));
      let hit = 0;
      for (let v = y0; v < y1 && !hit; v++) for (let u = x0; u < x1; u++) if (mask.on[v * mask.w + u]) { hit = 1; break; }
      on[j * cols + i] = hit; n += hit;
    }
  }
  return n === 0 || n === on.length ? null : on;
}

/** The corners of the cells that have ink. */
export function cornersOn(on: Uint8Array, cols: number, rows: number): Uint8Array {
  const out = new Uint8Array((cols + 1) * (rows + 1));
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (on[j * cols + i]) { const v = j * (cols + 1) + i; out[v] = out[v + 1] = out[v + cols + 1] = out[v + cols + 2] = 1; }
  return out;
}

/**
 * How far each corner of the grid is from a bone along the ink; Infinity where no ink leads there. `straight` has the
 * plain distances. A way that is no detour counts as the plain distance, so in a solid picture nothing changes.
 */
export function alongInk(straight: Float32Array, on: Uint8Array, corners: Uint8Array, cols: number, rows: number, w: number, h: number): Float32Array {
  // kept in full precision: rounded up, a distance would be found shorter again and again without end
  const nv = straight.length, step = Math.hypot(w, h), far = new Float64Array(nv).fill(Infinity), heap: number[] = [], cost: number[] = [];
  const push = (v: number, d: number): void => {
    let i = heap.length;
    heap.push(v); cost.push(d);
    while (i > 0) { const p = (i - 1) >> 1; if (cost[p] <= d) break; heap[i] = heap[p]; cost[i] = cost[p]; i = p; }
    heap[i] = v; cost[i] = d;
  };
  const pop = (): [number, number] => {
    const v = heap[0], d = cost[0], lv = heap.pop() as number, ld = cost.pop() as number, n = heap.length;
    if (n) {
      let i = 0;
      for (;;) { let k = 2 * i + 1; if (k >= n) break; if (k + 1 < n && cost[k + 1] < cost[k]) k++; if (cost[k] >= ld) break; heap[i] = heap[k]; cost[i] = cost[k]; i = k; }
      heap[i] = lv; cost[i] = ld;
    }
    return [v, d];
  };
  // the way starts at the corners the bone runs past, or at the nearest ink when it lies beside the picture
  let near = Infinity;
  for (let v = 0; v < nv; v++) if (corners[v] && straight[v] < near) near = straight[v];
  if (near === Infinity) return Float32Array.from(far);
  for (let v = 0; v < nv; v++) if (corners[v] && straight[v] <= Math.max(near + 1e-3, 0) + step) { far[v] = straight[v]; push(v, straight[v]); }
  const line = cols + 1, cell = (i: number, j: number): boolean => i >= 0 && j >= 0 && i < cols && j < rows && on[j * cols + i] === 1;
  while (heap.length) {
    const [v, d] = pop();
    if (d > far[v] + 1e-3) continue;
    const i = v % line, j = (v - i) / line, a = cell(i - 1, j - 1), b = cell(i, j - 1), c = cell(i - 1, j), e = cell(i, j);
    const go = (open: boolean, to: number, by: number): void => { if (open && d + by < far[to] - 1e-6) { far[to] = d + by; push(to, d + by); } };
    go(a || c, v - 1, w); go(b || e, v + 1, w); go(a || b, v - line, h); go(c || e, v + line, h);
    go(a, v - line - 1, step); go(b, v - line + 1, step); go(c, v + line - 1, step); go(e, v + line + 1, step);
  }
  // steps along the grid are up to a twelfth longer than the straight way: only what is longer still is a detour
  for (let v = 0; v < nv; v++) if (far[v] !== Infinity) far[v] = straight[v] + Math.max(0, far[v] - 1.0824 * straight[v] - step);
  return Float32Array.from(far);
}

const EVEN = 4;

/**
 * Evens out the weights of neighbouring corners along the ink, so that the edge of a limb stays an even line where the
 * bones change over. `bi` and `bw` hold `per` bones to a corner; corners held by a bone in `fast` keep what they have.
 * `passes`: how often each corner is evened out with its neighbours.
 */
export function evenOut(bi: Int16Array, bw: Float32Array, per: number, nb: number, fast: (bone: number) => boolean, on: Uint8Array, cols: number, rows: number, passes = EVEN): void {
  const line = cols + 1, nv = line * (rows + 1), hold = new Uint8Array(nv);
  let w = new Float32Array(nv * nb), next = new Float32Array(nv * nb);
  for (let v = 0; v < nv; v++) for (let s = v * per; s < (v + 1) * per; s++) if (bw[s] > 0) { w[v * nb + bi[s]] += bw[s]; if (fast(bi[s])) hold[v] = 1; }
  const cell = (i: number, j: number): boolean => i >= 0 && j >= 0 && i < cols && j < rows && on[j * cols + i] === 1;
  // the corners that take part, each with the neighbours the ink joins it to
  const list: [number, number[]][] = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const v = j * line + i, a = cell(i - 1, j - 1), b = cell(i, j - 1), c = cell(i - 1, j), e = cell(i, j);
    if (!(a || b || c || e)) continue;
    list.push([v, hold[v] ? [] : [a || c ? v - 1 : -1, b || e ? v + 1 : -1, a || b ? v - line : -1, c || e ? v + line : -1].filter((q) => q >= 0 && !hold[q])]);
  }
  // only the bones that move any of it
  const some = Array.from({ length: nb }, (_, k) => k).filter((k) => list.some(([v]) => w[v * nb + k] > 0));
  for (let pass = 0; pass < passes; pass++) {
    for (const [v, by] of list) {
      const o = v * nb;
      for (const k of some) { let sum = 2 * w[o + k]; for (const q of by) sum += w[q * nb + k]; next[o + k] = sum / (2 + by.length); }
    }
    [w, next] = [next, w];
  }
  for (const [v] of list) {
    if (hold[v]) continue;
    const row = w.subarray(v * nb, (v + 1) * nb);
    let sum = 0;
    for (let s = v * per; s < (v + 1) * per; s++) {
      let best = 0;
      for (let k = 1; k < nb; k++) if (row[k] > row[best]) best = k;
      bi[s] = best; bw[s] = row[best]; sum += row[best]; row[best] = 0;
    }
    for (let s = v * per; s < (v + 1) * per; s++) bw[s] /= sum || 1;
  }
}

const ALONG = 9;

/**
 * Half the width of the limb a bone runs through, taken across the bone where the picture is narrow (the lower quarter
 * of a few places along it, so a shoulder or a hip does not count as arm or leg). 0 for a bone beside the ink.
 */
export function halfWidth(inside: (x: number, y: number) => boolean, step: number, x: number, y: number, tx: number, ty: number): number {
  const dx = tx - x, dy = ty - y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, most = Math.max(l * 4, step * 8), got: number[] = [];
  const out = (px: number, py: number, s: number): number => { let d = step; while (d < most && inside(px + nx * d * s, py + ny * d * s)) d += step; return d - step / 2; };
  for (let i = 0; i < ALONG; i++) {
    const t = (i + 0.5) / ALONG, px = x + dx * t, py = y + dy * t;
    if (inside(px, py)) got.push((out(px, py, 1) + out(px, py, -1)) / 2);
  }
  got.sort((a, b) => a - b);
  return got.length ? got[Math.floor((got.length - 1) * 0.25)] : 0;
}

/** Whether a point of the content lies on ink. */
export function onInk(cover: Cover): (x: number, y: number) => boolean {
  const { box, mask } = cover, kx = mask.w / box.w, ky = mask.h / box.h;
  return (x, y) => { const i = Math.floor((x - box.x) * kx), j = Math.floor((y - box.y) * ky); return i >= 0 && j >= 0 && i < mask.w && j < mask.h && mask.on[j * mask.w + i] === 1; };
}
