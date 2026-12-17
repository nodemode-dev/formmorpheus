// The Fill tool of a Vector drawing: the closed area under a click, bounded by the drawing's strokes and path lines, as an SVG path.
// The strokes are drawn into a mask grown by the gap (so a small break in a line still closes the area), the area is
// flooded from the click, grown again so it tucks under the lines, and its edges are traced into rings.
import type { VecFrame } from '../engine/vector-types';
import { pathOf } from '../engine/vector-draw';
import { pathD } from '../engine/vector-paths';
import { ringsToD, simplify, type Ring } from '../engine/vector-path';

export type FillResult = { d: string } | { error: 'leak' | 'line' | 'tiny' };

const MAX_SIDE = 2048;

function surface(w: number, h: number): CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c.getContext('2d', { willReadFrequently: true });
}

/** Grows the set pixels of `m` by `r` in every direction (a square reach, in two passes). */
function grow(m: Uint8Array, w: number, h: number, r: number): Uint8Array {
  if (r <= 0) return m;
  const tmp = new Uint8Array(m.length), out = new Uint8Array(m.length);
  for (let y = 0; y < h; y++) {
    let last = -Infinity;
    for (let x = 0; x < w; x++) { if (m[y * w + x]) last = x; if (x - last <= r) tmp[y * w + x] = 1; }
    last = Infinity;
    for (let x = w - 1; x >= 0; x--) { if (m[y * w + x]) last = x; if (last - x <= r) tmp[y * w + x] = 1; }
  }
  for (let x = 0; x < w; x++) {
    let last = -Infinity;
    for (let y = 0; y < h; y++) { if (tmp[y * w + x]) last = y; if (y - last <= r) out[y * w + x] = 1; }
    last = Infinity;
    for (let y = h - 1; y >= 0; y--) { if (tmp[y * w + x]) last = y; if (last - y <= r) out[y * w + x] = 1; }
  }
  return out;
}

/** The edges of the set pixels as closed rings of pixel corners (outer edges one way round, holes the other). */
function trace(m: Uint8Array, w: number, h: number): Ring[] {
  const at = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x] === 1;
  const next = new Map<number, number[]>();
  const key = (x: number, y: number): number => y * (w + 1) + x;
  const edge = (ax: number, ay: number, bx: number, by: number): void => {
    const k = key(ax, ay);
    const list = next.get(k);
    if (list) list.push(key(bx, by)); else next.set(k, [key(bx, by)]);
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!at(x, y)) continue;
    if (!at(x, y - 1)) edge(x + 1, y, x, y);
    if (!at(x, y + 1)) edge(x, y + 1, x + 1, y + 1);
    if (!at(x - 1, y)) edge(x, y, x, y + 1);
    if (!at(x + 1, y)) edge(x + 1, y + 1, x + 1, y);
  }
  const rings: Ring[] = [];
  for (const [start] of next) {
    let list = next.get(start);
    while (list && list.length) {
      const ring: Ring = [];
      let cur = start;
      for (let guard = 0; guard < w * h * 4; guard++) {
        ring.push([cur % (w + 1), Math.floor(cur / (w + 1))]);
        const outs = next.get(cur);
        if (!outs || !outs.length) break;
        const to = outs.pop() as number;
        cur = to;
        if (cur === start) break;
      }
      if (ring.length >= 4) rings.push(ring);
      list = next.get(start);
    }
  }
  return rings;
}

function chaikin(r: Ring, most: number): Ring {
  if (r.length < 3) return r;
  const out: Ring = [];
  for (let i = 0; i < r.length; i++) {
    const [ax, ay] = r[i], [bx, by] = r[(i + 1) % r.length];
    const len = Math.hypot(bx - ax, by - ay), k = len > 0 ? Math.min(0.25, most / len) : 0.25;
    out.push([ax + (bx - ax) * k, ay + (by - ay) * k], [bx + (ax - bx) * k, by + (ay - by) * k]);
  }
  return out;
}

/**
 * The area under (x, y) in movie pixels, closed by the frame's strokes with breaks up to `gap` pixels bridged. An
 * area that reaches the edge of the movie is not closed ('leak'); a click on a line is 'line'. An area narrower than
 * the grown lines is tried again with half the gap, down to none, before the click counts as on a line.
 */
export function fillAt(f: VecFrame, width: number, height: number, x: number, y: number, gap: number): FillResult {
  const mk = wallMask(f, width, height, gap);
  if (!mk) return { error: 'leak' };
  const { wall, w, h, s } = mk;
  const sx = Math.round(x * s + 1), sy = Math.round(y * s + 1);
  if (sx <= 0 || sy <= 0 || sx >= w - 1 || sy >= h - 1) return { error: 'leak' };
  if (wall[sy * w + sx]) return gap > 0 ? fillAt(f, width, height, x, y, Math.floor(gap / 2)) : { error: 'line' };
  const area = new Uint8Array(w * h);
  const count = flood(wall, area, w, h, sx, sy);
  if (count < 0) return { error: 'leak' };
  if (count < 4) return { error: 'tiny' };
  const rings = areaRings(area, w, h, s, gap);
  return rings.length ? { d: ringsToD(rings) } : { error: 'tiny' };
}

/**
 * Every closed area that reaches inside the lasso `ring` (movie pixels), each as its own SVG path: the empty pixels
 * inside the lasso are flooded one area at a time, and areas open to the outside are left out.
 */
export function fillAllIn(f: VecFrame, width: number, height: number, ring: Ring, gap: number): string[] {
  const mk = wallMask(f, width, height, gap);
  if (!mk || ring.length < 3) return [];
  const { wall, w, h, s } = mk;
  const lctx = surface(w, h);
  if (!lctx) return [];
  lctx.setTransform(s, 0, 0, s, 1, 1);
  lctx.beginPath();
  ring.forEach(([x, y], i) => (i ? lctx.lineTo(x, y) : lctx.moveTo(x, y)));
  lctx.closePath();
  lctx.fillStyle = '#000';
  lctx.fill();
  const inLasso = lctx.getImageData(0, 0, w, h).data;
  const seen = new Uint8Array(w * h);
  const out: string[] = [];
  for (let i = 0; i < w * h; i++) {
    if (seen[i] || wall[i] || inLasso[i * 4 + 3] < 128) continue;
    const area = new Uint8Array(w * h);
    const count = flood(wall, area, w, h, i % w, Math.floor(i / w), seen);
    if (count < 4) continue;
    const rings = areaRings(area, w, h, s, gap);
    if (rings.length) out.push(ringsToD(rings));
  }
  return out;
}

/** The lines of a drawing as a mask (grown by `gap`), at a scale that keeps it at most MAX_SIDE pixels, with a one-pixel margin. */
function wallMask(f: VecFrame, width: number, height: number, gap: number): { wall: Uint8Array; w: number; h: number; s: number } | null {
  const s = Math.min(1, MAX_SIDE / Math.max(width, height));
  const w = Math.ceil(width * s) + 2, h = Math.ceil(height * s) + 2;
  const ctx = surface(w, h);
  if (!ctx) return null;
  ctx.setTransform(s, 0, 0, s, 1, 1);
  ctx.fillStyle = '#000';
  ctx.strokeStyle = '#000';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(0.5, gap * 2);
  for (const st of f.strokes) {
    const p = pathOf(st);
    ctx.fill(p, 'nonzero');
    if (gap > 0) ctx.stroke(p);
  }
  for (const vp of f.paths ?? []) {
    if (!vp.stroke || vp.pts.length < 2) continue;
    const p = new Path2D(pathD(vp.pts, vp.closed));
    ctx.lineWidth = Math.max(0.5, (vp.width ?? 1) + gap * 2);
    ctx.stroke(p);
  }
  const img = ctx.getImageData(0, 0, w, h).data;
  const wall = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) wall[i] = img[i * 4 + 3] > 96 ? 1 : 0;
  return { wall, w, h, s };
}

/**
 * Floods the empty pixels connected to (sx, sy) into `area` (and `seen`, when given): the count of pixels, or -1 when
 * the area reaches the margin and so is open to the outside.
 */
function flood(wall: Uint8Array, area: Uint8Array, w: number, h: number, sx: number, sy: number, seen?: Uint8Array): number {
  const stack: number[] = [sx, sy];
  let count = 0, leak = false;
  while (stack.length) {
    const py = stack.pop() as number, px0 = stack.pop() as number;
    if (area[py * w + px0]) continue;
    let lx = px0;
    while (lx > 0 && !wall[py * w + lx - 1] && !area[py * w + lx - 1]) lx--;
    let rx = px0;
    while (rx < w - 1 && !wall[py * w + rx + 1] && !area[py * w + rx + 1]) rx++;
    // reaching the margin means the area is open to the outside; with `seen` the flood goes on so the whole open area is marked
    if (lx <= 0 || rx >= w - 1 || py <= 0 || py >= h - 1) { if (!seen) return -1; leak = true; }
    for (let xx = lx; xx <= rx; xx++) {
      if (area[py * w + xx]) continue;
      area[py * w + xx] = 1;
      if (seen) seen[py * w + xx] = 1;
      count++;
      for (const ny of [py - 1, py + 1]) {
        if (ny < 0 || ny >= h) continue;
        const i = ny * w + xx;
        if (!wall[i] && !area[i] && (xx === lx || wall[i - 1] || area[i - 1])) stack.push(xx, ny);
      }
    }
  }
  return leak ? -1 : count;
}

/** The outline of a flooded area, grown by the gap so it tucks under the lines, in movie pixels. */
function areaRings(area: Uint8Array, w: number, h: number, s: number, gap: number): Ring[] {
  const grown = grow(area, w, h, Math.max(1, Math.ceil((gap + 1.5) * s)));
  // a tolerance over one mask pixel takes out the staircase, and one corner-cutting pass rounds what is left
  return trace(grown, w, h)
    .map((r) => chaikin(simplify(r.map(([px, py]): [number, number] => [(px - 1) / s, (py - 1) / s]), 1.1 / s, true), 2 / s))
    .filter((r) => r.length >= 3);
}
