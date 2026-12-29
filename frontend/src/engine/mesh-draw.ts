// The Mesh effect at a frame: where its points are, how the picture bends between them, and the triangles that draw it
// (in warpQuads's layout, so the same drawers take them, on the CPU and the GPU). A point has a move, a turn and a size:
// the picture round it follows all three. In between, each corner of a triangle says where a place would go if it were
// fixed to that corner, and the three answers are blended. With the net's `flat` that is a plain triangle mesh.
import { evalChannel, loopAt, spanAt } from '@formai/vector/motion/keys';
import type { Animated } from './keys';
import { PER, posedSkin, rigidMatrix, soleOf, weigher, type First, type Skin } from './bones';
import { netShape, type NetShape } from './mesh-net';
import type { Content, Key, KeyLane, MeshNet, Pose, Rig } from './types';
import { bentRect, grab, localToStage, warpActive, warpPoint, warpQuads, type Quads, type Rect } from './warp-draw';

/** Four numbers a point, in the net's order: its move x and y, its turn in degrees, and how much larger (above 0) or smaller it is. */
export type MeshVals = Float64Array;
/**
 * The Mesh at one frame; `rig` and `pose` when the block's bones carry the picture, so the net rides on them. `shared`: more
 * than one bone does, or its parts go one by one. The Mesh then bends the picture before the bones do, in one go with them
 * (meshFirst), and what lies outside the outline goes along: nothing is cut off a picture that bones hold.
 */
export interface MeshPose { net: MeshNet; v: MeshVals; moved: boolean; rig?: Rig; pose?: Pose | null; shared?: boolean }

export const meshId = (point: string, part: 'x' | 'y' | 'r' | 's'): string => `${point}.${part}`;
/** The point a channel of the lane is of. */
export const pointOf = (channel: string): string => channel.slice(0, Math.max(0, channel.lastIndexOf('.')));

const at = (keys: Key[] | undefined, f: number): number => { const v = keys?.length ? evalChannel(keys, f) : null; return v !== null && Number.isFinite(v) ? v : 0; };

/**
 * A point's move at a frame. Between two keys that also turn it or change its size it goes round as it turns, not straight
 * across: points that were turned together stay as far apart as they are, whatever they were turned about.
 */
function place(lane: KeyLane, id: string, f: number, out: MeshVals, o: number): void {
  const ch = lane.channels, xs = ch[`${id}.x`], ys = ch[`${id}.y`], rs = ch[`${id}.r`], ss = ch[`${id}.s`];
  out[o] = at(xs, f); out[o + 1] = at(ys, f);
  if (!xs || !ys || xs.length < 2 || (!rs?.length && !ss?.length)) return;
  const lx = loopAt(xs, f), ly = loopAt(ys, f);
  if (lx || ly) {
    if (!lx || !ly || lx.frame !== ly.frame || lx.passes !== ly.passes) return;
    place(lane, id, lx.frame, out, o);
    if (lx.passes) { out[o] += lx.passes * (at(xs, lx.end) - at(xs, lx.start)); out[o + 1] += lx.passes * (at(ys, lx.end) - at(ys, lx.start)); }
    return;
  }
  if (f <= xs[0].frame || f >= xs[xs.length - 1].frame) return;
  const i = spanAt(xs, f), a = xs[i], b = xs[i + 1], ya = ys.find((k) => k.frame === a.frame), yb = ys.find((k) => k.frame === b.frame);
  if (!ya || !yb || a.ease === 'hold') return;
  const turn = ((at(rs, b.frame) - at(rs, a.frame)) * Math.PI) / 180, s0 = Math.max(0.02, 1 + at(ss, a.frame)), s1 = Math.max(0.02, 1 + at(ss, b.frame));
  const er = (s1 / s0) * Math.cos(turn) - 1, ei = (s1 / s0) * Math.sin(turn), d = er * er + ei * ei;
  if (Math.abs(turn) < 1e-3 || d < 1e-4) return;
  const t = evalChannel([{ ...a, value: 0, loop: undefined }, { ...b, value: 1, loop: undefined }], f) ?? 0;
  const g = (s0 + t * (s1 - s0)) / s0, mr = g * Math.cos(turn * t) - 1, mi = g * Math.sin(turn * t);
  const zr = (mr * er + mi * ei) / d, zi = (mi * er - mr * ei) / d, dx = b.value - a.value, dy = yb.value - ya.value;
  out[o] = a.value + zr * dx - zi * dy;
  out[o + 1] = ya.value + zi * dx + zr * dy;
}

export function meshVals(net: MeshNet, lane: KeyLane | null, f: number): MeshVals {
  const v = new Float64Array(net.points.length * 4);
  if (lane) net.points.forEach((p, i) => { place(lane, p.id, f, v, i * 4); v[i * 4 + 2] = at(lane.channels[`${p.id}.r`], f); v[i * 4 + 3] = Math.max(-0.98, at(lane.channels[`${p.id}.s`], f)); });
  return v;
}

/** A block's net at its own frame, with the bones that carry it; without a lane, at rest. */
export function netPose(c: Content, net: MeshNet, lane: KeyLane | null, f: number, pose: Pose | null): MeshPose {
  const v = meshVals(net, lane, f), rig = c.rig?.bones.length && pose ? c.rig : undefined;
  return { net, v, moved: v.some((q) => q !== 0), ...(c.rig && meshShared(c) ? { shared: true } : {}), ...(rig ? { rig: soleOf(c) === -1 && (rig.parts || rig.shapes) ? plainRig(rig) : rig, pose } : {}) };
}

/** The Mesh of a block at its own frame, or null where it changes nothing. */
export function meshPose(c: Content, lane: KeyLane | null, f: number, pose: Pose | null): MeshPose | null {
  if (!c.mesh || lane?.options.off === true) return null;
  const m = netPose(c, c.mesh, lane, f, pose);
  return m.moved || !(c.mesh.whole || c.mesh.outside || m.shared) ? m : null;
}

/** Whether a block's bones share its picture, so that its Mesh cuts nothing off it. */
export const meshShared = (c: Content): boolean => !!c.rig?.bones.length && soleOf(c) === -1;

const plain = new WeakMap<Rig, Rig>();
/** The bones without the ways single drawings or shapes are held: the net lies over all of them. */
function plainRig(rig: Rig): Rig {
  let r = plain.get(rig);
  if (!r) { const { bind: _b, ...rest } = rig; r = { ...rest, bones: rig.bones.map(({ how: _h, polys: _p, ...b }) => b) }; plain.set(rig, r); }
  return r;
}

// ---- How the picture bends --------------------------------------------------------

/** What each corner of the net does to the picture round it: a place p goes to (px, py) + J (p - corner), J in four numbers. */
interface Field { px: Float64Array; py: Float64Array; j: Float64Array }

/** The four numbers of every corner of a shape: those of the net's points, for the middle of a box the mean of its four, and rest for the corners outside. */
function valsOf(shape: NetShape, v: MeshVals): MeshVals {
  const all = new Float64Array(shape.x.length * 4);
  all.set(v.subarray(0, shape.own * 4));
  shape.mid.forEach((b, i) => { for (let k = 0; k < 4; k++) all[(shape.own + i) * 4 + k] = (v[b[0] * 4 + k] + v[b[1] * 4 + k] + v[b[2] * 4 + k] + v[b[3] * 4 + k]) / 4; });
  return all;
}

function fieldOf(net: MeshNet, shape: NetShape, own: MeshVals): Field {
  const n = shape.x.length, px = new Float64Array(n), py = new Float64Array(n), j = new Float64Array(n * 4), v = valsOf(shape, own), size = (i: number): number => 1 + v[i * 4 + 3], turn = (i: number): number => v[i * 4 + 2], held = shape.own + shape.mid.length;
  for (let i = 0; i < n; i++) { px[i] = shape.x[i] + v[i * 4]; py[i] = shape.y[i] + v[i * 4 + 1]; }
  for (let i = 0; i < n; i++) {
    let r = turn(i), s = size(i), a = 1, b = 0, c = 0, d = 1;
    const kin = shape.kin[i];
    if (!net.flat && kin.length > 1 && i < held) {
      // the turn and stretch that best takes the corner's neighbours to where they are now; what a corner is turned and sized
      // by itself counts only as far as its neighbours are not turned and sized with it
      let xx = 0, xy = 0, yy = 0, ax = 0, ay = 0, bx = 0, by = 0, mr = 0, ms = 0;
      for (const k of kin) {
        const ex = shape.x[k] - shape.x[i], ey = shape.y[k] - shape.y[i], w = 1 / Math.max(1e-9, ex * ex + ey * ey), fx = px[k] - px[i], fy = py[k] - py[i];
        xx += w * ex * ex; xy += w * ex * ey; yy += w * ey * ey;
        ax += w * fx * ex; ay += w * fx * ey; bx += w * fy * ex; by += w * fy * ey;
        mr += turn(k); ms += Math.log(size(k));
      }
      // neighbours nearly in one line say little about the way across it
      const tr = xx + yy, thin = 0.02 * tr * Math.max(0, 1 - (4 * (xx * yy - xy * xy)) / (tr * tr));
      xx += thin; yy += thin; ax += thin; by += thin;
      const det = xx * yy - xy * xy;
      if (det > 1e-9) { a = (ax * yy - ay * xy) / det; c = (ay * xx - ax * xy) / det; b = (bx * yy - by * xy) / det; d = (by * xx - bx * xy) / det; }
      r -= mr / kin.length; s /= Math.exp(ms / kin.length);
    }
    const cs = Math.cos((r * Math.PI) / 180) * s, sn = Math.sin((r * Math.PI) / 180) * s;
    j[i * 4] = cs * a - sn * b; j[i * 4 + 1] = sn * a + cs * b; j[i * 4 + 2] = cs * c - sn * d; j[i * 4 + 3] = sn * c + cs * d;
  }
  return { px, py, j };
}

/** Where a place in the triangle a, b, c goes, by its shares of the three corners. */
function blend(F: Field, shape: NetShape, flat: boolean, a: number, b: number, c: number, wa: number, wb: number, wc: number, x: number, y: number, out: Float64Array | number[], o: number): void {
  if (!flat) { const A = wa * wa, B = wb * wb, C = wc * wc, s = A + B + C || 1; wa = A / s; wb = B / s; wc = C / s; }
  let ox = 0, oy = 0;
  for (const [i, w] of [[a, wa], [b, wb], [c, wc]] as const) {
    if (w === 0) continue;
    const dx = x - shape.x[i], dy = y - shape.y[i], k = i * 4;
    ox += w * (F.px[i] + F.j[k] * dx + F.j[k + 2] * dy);
    oy += w * (F.py[i] + F.j[k + 1] * dx + F.j[k + 3] * dy);
  }
  out[o] = ox; out[o + 1] = oy;
}

type Finder = (x: number, y: number, w: number[]) => number;
const finders = new WeakMap<NetShape, Finder>();

/** Tells which triangle of a net at rest a place lies in, with its shares of the three corners in `w`; -1 beside them all. */
function finderOf(shape: NetShape): Finder {
  const have = finders.get(shape);
  if (have) return have;
  const { x: X, y: Y, tris: T } = shape, n = Math.min(40, Math.ceil(Math.sqrt(T.length / 3))), cells: number[][] = Array.from({ length: n * n }, () => []);
  const x0 = Math.min(...X), y0 = Math.min(...Y), kx = n / (Math.max(...X) - x0 || 1), ky = n / (Math.max(...Y) - y0 || 1), on = (v: number): number => Math.min(n - 1, Math.max(0, Math.floor(v)));
  for (let t = 0; t < T.length; t += 3) {
    const xs = [X[T[t]], X[T[t + 1]], X[T[t + 2]]], ys = [Y[T[t]], Y[T[t + 1]], Y[T[t + 2]]];
    for (let j = on((Math.min(...ys) - y0) * ky); j <= on((Math.max(...ys) - y0) * ky); j++) for (let i = on((Math.min(...xs) - x0) * kx); i <= on((Math.max(...xs) - x0) * kx); i++) cells[j * n + i].push(t);
  }
  const find: Finder = (x, y, w) => {
    if (!n) return -1;
    for (const t of cells[on((y - y0) * ky) * n + on((x - x0) * kx)]) {
      const a = T[t], b = T[t + 1], c = T[t + 2], ax = X[a], ay = Y[a], ux = X[b] - ax, uy = Y[b] - ay, vx = X[c] - ax, vy = Y[c] - ay, det = ux * vy - uy * vx;
      w[1] = ((x - ax) * vy - (y - ay) * vx) / det; w[2] = ((y - ay) * ux - (x - ax) * uy) / det; w[0] = 1 - w[1] - w[2];
      if (w[0] >= -1e-6 && w[1] >= -1e-6 && w[2] >= -1e-6) return t;
    }
    return -1;
  };
  finders.set(shape, find);
  return find;
}

const nets = new WeakMap<MeshNet, number>();
let lastNet = 0;

const spread = (net: MeshNet): Rect => { const xs = net.points.map((p) => p.x), ys = net.points.map((p) => p.y), x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; };

/** The box round a net that bends the picture as a whole, for how much of it has to be drawn; null for any other. */
export const netBox = (m: MeshPose | null | undefined): Rect | null => (m && !m.shared ? spread(m.net) : null);

/** The triangles of a net for the picture it bends. Round one that bones share it ends in a wide margin, where its pull fades out. */
function shapeOf(m: MeshPose, outer: Rect | null): NetShape {
  if (!m.shared) return netShape(m.net, outer);
  const b = spread(m.net), d = Math.max(b.w, b.h) / 2;
  return netShape(m.net, { x: b.x - d, y: b.y - d, w: b.w + 2 * d, h: b.h + 2 * d }, true);
}

/** What the Mesh of a block does to its picture before the bones that share it do their part; null where they do not, or where it changes nothing. */
export function meshFirst(m: MeshPose | null | undefined): First | null {
  if (!m?.shared || !m.moved) return null;
  const shape = shapeOf(m, null), F = fieldOf(m.net, shape, m.v), T = shape.tris, find = finderOf(shape), flat = !!m.net.flat, w = [0, 0, 0], b = spread(m.net);
  let id = nets.get(m.net);
  if (id === undefined) { id = ++lastNet; nets.set(m.net, id); }
  return {
    sig: `${id}:${m.v.join()}`,
    piece: Math.max(4, Math.max(b.w, b.h) / 24),
    bend: (x, y, out) => {
      const t = find(x, y, w);
      if (t < 0) { out[0] = x; out[1] = y; } else blend(F, shape, flat, T[t], T[t + 1], T[t + 2], w[0], w[1], w[2], x, y, out, 0);
    },
  };
}

/** The bend of a net at rest places: where one goes, and how far the picture there is turned and sized. Outside every triangle the nearest point has it. */
export function bendOf(net: MeshNet, v: MeshVals): (x: number, y: number) => { x: number; y: number; r: number; s: number } {
  const shape = netShape(net), F = fieldOf(net, shape, v), T = shape.tris, find = finderOf(shape), w = [0, 0, 0], out = [0, 0], all4 = valsOf(shape, v), val = (i: number, k: number): number => all4[i * 4 + k];
  return (x, y) => {
    const t = find(x, y, w);
    if (t >= 0) {
      const a = T[t], b = T[t + 1], c = T[t + 2], all = (k: number): number => w[0] * val(a, k) + w[1] * val(b, k) + w[2] * val(c, k);
      blend(F, shape, !!net.flat, a, b, c, w[0], w[1], w[2], x, y, out, 0);
      return { x: out[0], y: out[1], r: all(2), s: all(3) };
    }
    let best = 0, bd = Infinity;
    for (let i = 0; i < shape.own; i++) { const d = Math.hypot(shape.x[i] - x, shape.y[i] - y); if (d < bd) { bd = d; best = i; } }
    if (bd === Infinity) return { x, y, r: 0, s: 0 };
    blend(F, shape, true, best, best, best, 1, 0, 0, x, y, out, 0);
    return { x: out[0], y: out[1], r: val(best, 2), s: val(best, 3) };
  };
}

// ---- The small triangles that are drawn ---------------------------------------------

interface Fine { x: Float64Array; y: Float64Array; /** Three corners and three shares a place. */ of: Uint32Array; w: Float64Array; tris: Uint32Array }
const fines = new WeakMap<NetShape, Map<number, Fine>>();

/** Every triangle cut into `k` a side. A place on an edge is one place for both its triangles, so no seam opens there. */
function fineOf(shape: NetShape, k: number): Fine {
  let kept = fines.get(shape);
  const have = kept?.get(k);
  if (have) return have;
  const T = shape.tris, seen = new Map<string, number>(), of: number[] = [], w: number[] = [], tris: number[] = [], x: number[] = [], y: number[] = [];
  const spot = (t: number, i: number, j: number): number => {
    const c = [T[t], T[t + 1], T[t + 2]], s = [k - i - j, i, j], on = [0, 1, 2].filter((q) => s[q] > 0).sort((p, q) => c[p] - c[q]);
    const key = on.length === 3 ? `${t}:${i}:${j}` : on.map((q) => `${c[q]}/${s[q]}`).join('|'), had = seen.get(key);
    if (had !== undefined) return had;
    const id = x.length;
    let px = 0, py = 0;
    for (let q = 0; q < 3; q++) { const m = on[q], corner = m === undefined ? c[on[0]] : c[m], share = m === undefined ? 0 : s[m] / k; of.push(corner); w.push(share); px += share * shape.x[corner]; py += share * shape.y[corner]; }
    x.push(px); y.push(py);
    seen.set(key, id);
    return id;
  };
  for (let t = 0; t < T.length; t += 3) for (let j = 0; j < k; j++) for (let i = 0; i < k - j; i++) {
    tris.push(spot(t, i, j), spot(t, i + 1, j), spot(t, i, j + 1));
    if (i + j + 1 < k) tris.push(spot(t, i + 1, j), spot(t, i + 1, j + 1), spot(t, i, j + 1));
  }
  const fine: Fine = { x: Float64Array.from(x), y: Float64Array.from(y), of: Uint32Array.from(of), w: Float64Array.from(w), tris: Uint32Array.from(tris) };
  if (!kept) { kept = new Map(); fines.set(shape, kept); }
  if (kept.size > 3) kept.delete(kept.keys().next().value as number);
  kept.set(k, fine);
  return fine;
}

/** How finely the triangles are cut: enough to look smooth, and about as many in all as a Warp draws; a net of many boxes takes more, since its edges would show corners. */
const cuts = (tris: number): number => Math.min(14, Math.max(tris <= 400 ? 3 : tris <= 900 ? 2 : 1, Math.round(Math.sqrt(900 / Math.max(1, tris)))));

const grips = new WeakMap<Rig, WeakMap<object, Skin>>();
/** Where the bones take places of the picture: x and y, then the turn and size there as a cosine and a sine. */
function carried(rig: Rig, pose: Pose | null, whole: MeshPose['net'] | object, xs: Float64Array, ys: Float64Array, sole: number): Float64Array {
  const n = xs.length, out = new Float64Array(n * 4);
  if (sole !== -1) {
    const m = sole >= 0 ? rigidMatrix(rig, pose, sole) : [1, 0, 0, 1, 0, 0];
    for (let i = 0; i < n; i++) { out[i * 4] = m[0] * xs[i] + m[2] * ys[i] + m[4]; out[i * 4 + 1] = m[1] * xs[i] + m[3] * ys[i] + m[5]; out[i * 4 + 2] = m[0]; out[i * 4 + 3] = m[1]; }
    return out;
  }
  let kept = grips.get(rig);
  if (!kept) { kept = new WeakMap(); grips.set(rig, kept); }
  let skin = kept.get(whole);
  if (!skin || skin.rx.length !== n * 2) {
    const rx = new Float32Array(n * 2), ry = new Float32Array(n * 2), bi = new Int16Array(n * 2 * PER), bw = new Float32Array(n * 2 * PER), by = weigher(rig);
    // each place and one a pixel beside it, held alike, tell the turn there
    for (let i = 0; i < n; i++) {
      rx[i * 2] = xs[i]; ry[i * 2] = ys[i]; rx[i * 2 + 1] = xs[i] + 8; ry[i * 2 + 1] = ys[i];
      by.weigh(xs[i], ys[i], null, bi, bw, i * 2 * PER);
      for (let q = 0; q < PER; q++) { bi[(i * 2 + 1) * PER + q] = bi[i * 2 * PER + q]; bw[(i * 2 + 1) * PER + q] = bw[i * 2 * PER + q]; }
    }
    skin = { rect: { x: 0, y: 0, w: 0, h: 0 }, cols: 0, rows: 0, rx, ry, per: PER, bi, bw };
    kept.set(whole, skin);
  }
  const p = posedSkin(rig, skin, pose);
  for (let i = 0; i < n; i++) { out[i * 4] = p[i * 4]; out[i * 4 + 1] = p[i * 4 + 1]; out[i * 4 + 2] = (p[i * 4 + 2] - p[i * 4]) / 8; out[i * 4 + 3] = (p[i * 4 + 3] - p[i * 4 + 1]) / 8; }
  return out;
}
const soleIn = (rig: Rig): number => soleOf({ rig, kind: 'image' } as Content);

/** The net as it shows at a frame, in the picture's space before any Warp, for the handles on the Stage. */
export interface NetView {
  /** Four numbers a point of the net: where it is, and the cosine and sine of how the bones turn the picture there. */
  at: Float64Array;
  /** The sides of the triangles, each a row of places from one point to another. */
  sides: Array<{ a: number; b: number; line: Float64Array }>;
}
interface Plan { x: Float64Array; y: Float64Array; sides: Array<[number, number]>; /** The sides that no triangle inside has. */ beside: Set<number> }
const plans = new WeakMap<NetShape, Plan>();
const SIDE = 6;

function planOf(shape: NetShape): Plan {
  let p = plans.get(shape);
  if (p) return p;
  const sides: Array<[number, number]> = [], xs = Array.from(shape.x), ys = Array.from(shape.y);
  const mid = (i: number): boolean => i >= shape.own && i < shape.own + shape.mid.length;
  shape.kin.forEach((kin, a) => { for (const b of kin) if (a < b && (a < shape.own || b < shape.own) && !mid(a) && !mid(b)) sides.push([a, b]); });
  for (const [a, b] of sides) for (let i = 1; i < SIDE; i++) { xs.push(shape.x[a] + ((shape.x[b] - shape.x[a]) * i) / SIDE); ys.push(shape.y[a] + ((shape.y[b] - shape.y[a]) * i) / SIDE); }
  const n = shape.x.length, inn = new Set<number>();
  for (let t = shape.rim * 3; t < shape.tris.length; t += 3) for (let i = 0; i < 3; i++) { const a = shape.tris[t + i], b = shape.tris[t + ((i + 1) % 3)]; inn.add(Math.min(a, b) * n + Math.max(a, b)); }
  p = { x: Float64Array.from(xs), y: Float64Array.from(ys), sides, beside: new Set(sides.flatMap(([a, b], i) => (inn.has(a * n + b) ? [] : [i]))) };
  plans.set(shape, p);
  return p;
}

export function netView(m: MeshPose, outer: Rect): NetView {
  const shape = shapeOf(m, outer), plan = planOf(shape), F = fieldOf(m.net, shape, m.v), n = shape.x.length, ride = m.rig ? carried(m.rig, m.pose ?? null, plan, plan.x, plan.y, soleIn(m.rig)) : null, o = [0, 0];
  const put = (i: number, x: number, y: number, out: Float64Array, k: number): void => {
    if (!ride) { out[k] = x; out[k + 1] = y; return; }
    const dx = x - plan.x[i], dy = y - plan.y[i], r = i * 4;
    out[k] = ride[r] + ride[r + 2] * dx - ride[r + 3] * dy; out[k + 1] = ride[r + 1] + ride[r + 3] * dx + ride[r + 2] * dy;
  };
  const pts = new Float64Array(n * 4);
  for (let i = 0; i < n; i++) { put(i, F.px[i], F.py[i], pts, i * 4); pts[i * 4 + 2] = ride ? ride[i * 4 + 2] : 1; pts[i * 4 + 3] = ride ? ride[i * 4 + 3] : 0; }
  const sides = plan.sides.map(([a, b], s) => {
    const line = new Float64Array((SIDE + 1) * 2);
    line.set([pts[a * 4], pts[a * 4 + 1]], 0); line.set([pts[b * 4], pts[b * 4 + 1]], SIDE * 2);
    for (let i = 1; i < SIDE; i++) { const k = n + s * (SIDE - 1) + i - 1; blend(F, shape, !!m.net.flat, a, b, b, 1 - i / SIDE, i / SIDE, 0, plan.x[k], plan.y[k], o, 0); put(k, o[0], o[1], line, i * 2); }
    return { a, b, line };
  }).filter((_, i) => m.net.outside || !plan.beside.has(i));
  return { at: pts.slice(0, shape.own * 4), sides };
}

const TOP = 7;
/**
 * Which layer each triangle lies in when a net folds over itself: one that covers another lies a layer above it, in the order
 * they come. Null where nothing folds, which the middles of a grid of cells tell: no two triangles then hold the same one.
 */
function layers(T: Uint32Array, d: Float32Array, order: number[]): Uint8Array | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < d.length; i += 2) { x0 = Math.min(x0, d[i]); x1 = Math.max(x1, d[i]); y0 = Math.min(y0, d[i + 1]); y1 = Math.max(y1, d[i + 1]); }
  if (!(x1 > x0) || !(y1 > y0) || !Number.isFinite(x1 - x0 + y1 - y0)) return null;
  // some 16 cells for a triangle of the usual size
  const cell = Math.sqrt(((x1 - x0) * (y1 - y0)) / (order.length * 16)), cols = Math.ceil((x1 - x0) / cell) + 1, rows = Math.ceil((y1 - y0) / cell) + 1;
  if (cols * rows > order.length * 64 + 4096) return null;
  const top = new Uint8Array(cols * rows), up = new Uint8Array(order.length), held: number[] = [], small: number[] = [], corner = new Uint8Array(d.length / 2);
  let folds = false;
  for (const t of order) {
    const a = T[t * 3] * 2, b = T[t * 3 + 1] * 2, c = T[t * 3 + 2] * 2, ax = d[a], ay = d[a + 1], ux = d[b] - ax, uy = d[b + 1] - ay, vx = d[c] - ax, vy = d[c + 1] - ay, det = ux * vy - uy * vx;
    let under = 0;
    held.length = 0;
    if (Math.abs(det) > 1e-6) for (let j = Math.max(0, Math.ceil((ay + Math.min(0, uy, vy) - y0) / cell - 0.5)); (j + 0.5) * cell + y0 <= ay + Math.max(0, uy, vy); j++) for (let i = Math.max(0, Math.ceil((ax + Math.min(0, ux, vx) - x0) / cell - 0.5)); (i + 0.5) * cell + x0 <= ax + Math.max(0, ux, vx); i++) {
      const px = (i + 0.5) * cell + x0 - ax, py = (j + 0.5) * cell + y0 - ay, wb = (px * vy - py * vx) / det, wc = (py * ux - px * uy) / det;
      if (wb > 1e-3 && wc > 1e-3 && wb + wc < 0.999) { const k = j * cols + i; held.push(k); under = Math.max(under, top[k]); }
    }
    if (!held.length) { small.push(t); continue; }
    if (under) folds = true;
    up[t] = Math.min(TOP, under);
    for (const k of held) top[k] = up[t] + 1;
    for (const v of [a, b, c]) corner[v / 2] = Math.max(corner[v / 2], up[t]);
  }
  // one too small to hold a cell goes with those round it
  for (const t of small) up[t] = Math.max(corner[T[t * 3]], corner[T[t * 3 + 1]], corner[T[t * 3 + 2]]);
  return folds ? up : null;
}

/** The triangles of bones that a Mesh went before (`first`) with those that cover others in layers of their own; `sheets` stand for them where none does. */
export function inLayers(t: Float32Array, sheets: number[] | null, first: First | null | undefined): { t: Float32Array; sheets: number[] | null } {
  if (!first) return { t, sheets };
  const n = t.length / 12, d = new Float32Array(n * 6), order = Array.from({ length: n }, (_, i) => i);
  for (let i = 0; i < n; i++) for (let k = 0; k < 6; k++) d[i * 6 + k] = t[i * 12 + 6 + k];
  const up = layers(Uint32Array.from({ length: n * 3 }, (_, i) => i), d, order);
  if (!up) return { t, sheets };
  const out = new Float32Array(t.length), starts: number[] = [];
  order.sort((p, q) => up[p] - up[q]);
  order.forEach((from, i) => { if (!i || up[from] !== up[order[i - 1]]) starts.push(i); out.set(t.subarray(from * 12, from * 12 + 12), i * 12); });
  return { t: out, sheets: starts };
}

/** The triangles of a block bent by its Mesh, then by its Warp or Distort. */
function meshQuads(a: Animated, m: MeshPose, w: number, h: number, outer: Rect): Quads {
  const shape = netShape(m.net, outer), n = shape.tris.length / 3, warped = warpActive(a), turned = m.v.some((q, i) => i % 4 > 1 && q !== 0);
  const k = warped || (m.moved && (!m.net.flat || turned)) ? cuts(n) : 1, fine = fineOf(shape, k), F = fieldOf(m.net, shape, m.v), nv = fine.x.length;
  // a picture that goes with one of its bones was turned and moved by it already
  const sole = m.rig ? soleIn(m.rig) : -1, M = sole >= 0 && m.rig ? rigidMatrix(m.rig, m.pose ?? null, sole) : null;
  const dst = grab('mesh-pts', nv * 2), went = grab('mesh-went', nv * 2), o = new Float64Array(2), s = [0, 0], box = warped ? bentRect(a, outer) : outer;
  for (let i = 0; i < nv; i++) {
    const q = i * 3, x = fine.x[i], y = fine.y[i];
    if (m.moved) blend(F, shape, !!m.net.flat, fine.of[q], fine.of[q + 1], fine.of[q + 2], fine.w[q], fine.w[q + 1], fine.w[q + 2], x, y, o, 0); else { o[0] = x; o[1] = y; }
    went[i * 2] = o[0] - x; went[i * 2 + 1] = o[1] - y;
    if (M) { s[0] = M[0] * o[0] + M[2] * o[1] + M[4]; s[1] = M[1] * o[0] + M[3] * o[1] + M[5]; } else { s[0] = o[0]; s[1] = o[1]; }
    if (warped) warpPoint(a, box, (s[0] - box.x) / box.w, (s[1] - box.y) / box.h, s);
    localToStage(a, w, h, s[0], s[1], s);
    dst[i * 2] = s[0]; dst[i * 2 + 1] = s[1];
  }
  const T = fine.tris, out: Quads = grab('quads', T.length * 4), lies = grab('mesh-lies', T.length / 3);
  // how each triangle lies: near 0 where it is squeezed flat, below 0 where the picture is turned over there
  let way = 0;
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t], b = T[t + 1], c = T[t + 2], ux = fine.x[b] - fine.x[a], uy = fine.y[b] - fine.y[a], vx = fine.x[c] - fine.x[a], vy = fine.y[c] - fine.y[a], det = ux * vy - uy * vx || 1e-9;
    const px = dst[b * 2] - dst[a * 2], py = dst[b * 2 + 1] - dst[a * 2 + 1], qx = dst[c * 2] - dst[a * 2], qy = dst[c * 2 + 1] - dst[a * 2 + 1], turn = px * qy - py * qx;
    const m0 = (px * vy - qx * uy) / det, m1 = (qx * ux - px * vx) / det, m2 = (py * vy - qy * uy) / det, m3 = (qy * ux - py * vx) / det;
    lies[t / 3] = (turn / det) / (m0 * m0 + m1 * m1 + m2 * m2 + m3 * m3 || 1);
    way += turn * Math.sign(det);
  }
  const over = way < 0 ? -1 : 1;
  // Triangles are drawn a little larger than they are, over the ones before them. What one that is squeezed flat or turned over
  // draws past its edges is off, so those go first.
  const order = Array.from(lies, (_, t) => t), low = (t: number): number => (lies[t] * over > 0.12 ? 1 : 0);
  let up = m.moved ? layers(T, dst, order) : null;
  if (up) {
    // on a net that folds over itself, what went farthest lies on top, whatever all of it went together left aside
    const mid = (k: number): number => { const all = Float32Array.from({ length: nv }, (_, i) => went[i * 2 + k]).sort(); return all[nv >> 1]; }, mx = mid(0), my = mid(1), rim = (shape.rim * T.length) / (3 * n);
    const far = order.map((t) => (t < rim ? -2 : lies[t] * over < 0 ? -1 : [0, 1, 2].reduce((sum, i) => sum + Math.hypot(went[T[t * 3 + i] * 2] - mx, went[T[t * 3 + i] * 2 + 1] - my), 0)));
    up = layers(T, dst, order.sort((p, q) => far[p] - far[q])) as Uint8Array;
    const at = up;
    order.sort((p, q) => at[p] - at[q] || low(p) - low(q));
    out.sheets = [];
    order.forEach((t, i) => { if (!i || at[t] !== at[order[i - 1]]) out.sheets?.push(i); });
  } else order.sort((p, q) => low(p) - low(q));
  let p = 0;
  for (const tri of order) {
    const t = tri * 3;
    for (let i = 0; i < 3; i++) { const x = fine.x[T[t + i]], y = fine.y[T[t + i]]; out[p++] = M ? M[0] * x + M[2] * y + M[4] : x; out[p++] = M ? M[1] * x + M[3] * y + M[5] : y; }
    for (let i = 0; i < 3; i++) { const c = T[t + i]; out[p++] = dst[c * 2]; out[p++] = dst[c * 2 + 1]; }
  }
  return out;
}

/** Whether a Mesh bends the picture as a whole. One on a block whose bones share it is part of what the bones do (meshFirst). */
const alone = (a: Animated): boolean => !!a.mesh && !a.mesh.shared;

/** Whether a Warp, a Distort or a Mesh bends the picture as a whole. */
export const bent = (a: Animated): boolean => warpActive(a) || alone(a);

/** The triangles of a bent block, whatever bends it. */
export const bentQuads = (a: Animated, w: number, h: number, outer: Rect = { x: 0, y: 0, w, h }): Quads => (a.mesh && alone(a) ? meshQuads(a, a.mesh, w, h, outer) : warpQuads(a, w, h, outer));
