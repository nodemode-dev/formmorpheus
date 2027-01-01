// A Warp or a Distort on paths, and one bend after the other. A block drawn with paths alone (mesh-draw.ts onlyPaths) is
// not bent as a picture: its curves go where the effect takes them and the lines are drawn along them, so no part of a
// picture is stretched, and the empty space round the drawing is never laid over what is beside it. Pure, no DOM.
import type { Animated } from './keys';
import { goAlong, SIDE, slopesAt, type Carry } from './mesh-draw';
import { apply, invert, mul, type Mat } from './transform';
import { liesIn, warpActive, warpPoint } from './warp-draw';

/** How far (share of the box) the slope of a Warp or Distort is measured across. */
const STEP = 1e-4;

/** How the Warp or Distort of a block bends its paths; null for one that bends a picture. `only`: what lies beside the lane's box is left out. */
export function warpCarry(a: Animated, only = false): Carry | null {
  const b = a.wbox;
  if (!a.paths || !b || !warpActive(a)) return null;
  const p = [0, 0], q = [0, 0], within = (v: number): number => Math.min(1, Math.max(0, v)), size = Math.max(b.w, b.h);
  const on = (u: number, v: number, out: Float64Array | number[]): void => {
    for (let k = 0; k < 2; k++) {
      const s = k ? v : u, s0 = Math.max(0, s - STEP), s1 = Math.min(1, s + STEP), d = (s1 - s0) * (k ? b.h : b.w);
      warpPoint(a, b, k ? u : s0, k ? s0 : v, p);
      warpPoint(a, b, k ? u : s1, k ? s1 : v, q);
      out[2 + k * 2] = (q[0] - p[0]) / d; out[3 + k * 2] = (q[1] - p[1]) / d;
    }
    warpPoint(a, b, u, v, p);
    out[0] = p[0]; out[1] = p[1];
  };
  const past = (x: number, y: number, out: Float64Array | number[]): void => { const u = within((x - b.x) / b.w), v = within((y - b.y) / b.h); on(u, v, out); goAlong(out, x - b.x - u * b.w, y - b.y - v * b.h, size / 8); };
  return {
    sig: `${a.distort ? a.distort.join() : `${a.warp?.n}:${a.warp?.dx.join()}:${a.warp?.dy.join()}`}|${a.bilinear ? 1 : 0}|${b.x},${b.y},${b.w},${b.h}`,
    piece: Math.max(8, Math.max(b.w, b.h) / 24),
    rim: null,
    only,
    on: (r) => liesIn(r, b),
    to: (x, y, out) => {
      // a part of a path past the box goes along with the nearest place of its edge
      if (x < b.x || x > b.x + b.w || y < b.y || y > b.y + b.h) { past(x, y, out); slopesAt(past, x, y, size * STEP, out); } else on((x - b.x) / b.w, (y - b.y) / b.h, out);
      if (!Number.isFinite(out[0] + out[1] + out[2] + out[3] + out[4] + out[5])) { out[0] = x; out[1] = y; out[2] = 1; out[3] = 0; out[4] = 0; out[5] = 1; }
    },
  };
}

/** The bends of a group as a block inside it takes them; `m` leads from the block's own space to the group's. */
export function carriedInto(list: Carry[], m: Mat): Carry[] {
  const back = invert(m), size = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1;
  if (!back) return [];
  return list.map((by) => ({
    ...by,
    sig: `${by.sig}@${m.join()}`,
    piece: by.piece / size,
    rim: by.rim?.map((row) => { const out: number[] = []; for (let i = 0; i < row.length; i += 2) out.push(...apply(back, row[i], row[i + 1])); return out; }) ?? null,
    ...(by.on ? { on: ({ x, y, w, h }) => { const c = [apply(m, x, y), apply(m, x + w, y), apply(m, x + w, y + h), apply(m, x, y + h)], xs = c.map((p) => p[0]), ys = c.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys); return by.on?.({ x: x0, y: y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0 }) ?? true; } } : {}),
    to: (x, y, out) => {
      by.to(...apply(m, x, y), out);
      const j = mul(back, mul([out[2], out[3], out[4], out[5], 0, 0], m)), p = apply(back, out[0], out[1]);
      out[0] = p[0]; out[1] = p[1]; out[2] = j[0]; out[3] = j[1]; out[4] = j[2]; out[5] = j[3];
    },
  }));
}

/** A row of x, y pairs taken along by bends, one after the other. */
function takenBy(row: number[], list: Carry[]): number[] {
  const out = row.slice(), q = [0, 0, 0, 0, 0, 0];
  for (const by of list) if (!by.still) for (let i = 0; i < out.length; i += 2) { by.to(out[i], out[i + 1], q); out[i] = q[0]; out[i + 1] = q[1]; }
  return out;
}

/** The outlines a block is cut out by, set after set: those of each bend, taken along by the ones after it. */
export const cutsOf = (list: Carry[]): number[][][] => list.flatMap((by, i) => (by.rim ? [by.rim.map((row) => takenBy(row, list.slice(i + 1)))] : []));

/** The square grid of the Mesh lines option over a lane's box, bent as the paths are. */
export function gridOf(a: Animated, list: Carry[]): Path2D {
  const p = new Path2D(), b = a.wbox, ml = a.lines;
  if (!b || !ml) return p;
  const step = Math.max(b.w, b.h) / ml.count, part = step / SIDE;
  const line = (x: number, y: number, up: boolean): void => {
    const long = up ? b.h : b.w, n = Math.max(1, Math.ceil(long / part)), row = takenBy(Array.from({ length: n + 1 }, (_, i) => [up ? x : x + (long * i) / n, up ? y + (long * i) / n : y]).flat(), list);
    for (let i = 0; i < row.length; i += 2) if (i) p.lineTo(row[i], row[i + 1]); else p.moveTo(row[i], row[i + 1]);
  };
  for (let x = b.x; x <= b.x + b.w + 1e-6; x += step) line(x, b.y, true);
  for (let y = b.y; y <= b.y + b.h + 1e-6; y += step) line(b.x, y, false);
  return p;
}
