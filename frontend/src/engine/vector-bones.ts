// Bones in a Vector drawing: every shape bends by itself, its own points moved by the bones that run through it, so an
// arm lifted in front of a body leaves the body as it is. Which bones move a shape is worked out from the drawing at
// rest (tiesOf); painted weights add to that. What cannot bend (text, pictures, live groups) turns as one piece.
import { xfAppearance, transformNode } from '@formai/vector/engine/transform';
import { cornered } from '@formai/vector/engine/corners';
import { bezSub, flattenSub, inflate, isLineSeg, pathBounds, segLength, segments } from '@formai/vector/engine/geometry';
import { gradientGeom } from '@formai/vector/engine/render';
import { nodeLabel } from '@formai/vector/engine/doc';
import type { Anchor, Appearance, GroupNode, LayerNode, PathData, PathNode, Rect, StrokeNode, VNode } from '@formai/vector/engine/types';
import { PER, bender, bentFirst, boneTip, buildSkin, hasPaint, holders, laid, ownPaint, reachIn, reachOf, rigidBone, weightAt, weigher, type Bender, type First, type Skin, type Weigher } from './bones';
import { asOne, letGo, listed, ownWays, polysOf, STILL, together } from './bone-ways';
import { alongInk, cellsOn, cornersOn, halfWidth } from './bone-ground';
import type { PartFit } from './bone-parts';
import { rigIndex } from './bone-pose';
import type { Bind, Pose, Rig } from './types';

type BoxOf = (n: VNode) => Rect;

/** How a shape lies on each bone at rest. */
interface Fit {
  /** The share of the bone inside the shape. */
  share: Float64Array;
  /** How near the middle of the shape the bone runs: 1 in the middle, 0 along its edge. */
  mid: Float64Array;
  /** The share of the shape's outline nearest to the bone. */
  near: Float64Array;
  /** Whether the shape encloses anything. */
  area: boolean;
}

/** A shape's own ground: each bone's distance from a point along the shape (null where the shape does not lead), and how far each reaches in it. */
interface Inside { reach: Float64Array; far(x: number, y: number): Float64Array | null }

interface Kept {
  by: Weigher; fits: WeakMap<VNode, Fit>; ties: WeakMap<LayerNode[], Map<string, Uint8Array>>; bound: WeakMap<VNode, Bound>; inside: WeakMap<VNode, Inside | null>;
  /** The bones as a shape has them (shapeRig), its own mesh, and its map of weights; how large all in a list is. */
  own: WeakMap<VNode, Rig>; grids: WeakMap<VNode, Skin>; tints: WeakMap<VNode, Skin>; sizes: WeakMap<readonly VNode[], number>;
  /** Whether anything was set bone by bone: a way of its own, or shapes picked for it by hand. */
  apart: boolean;
}
const kept = new WeakMap<Rig, Kept>();

const setApart = (rig: Rig): boolean => ownWays(rig.bones) || !!rig.bind?.bones || !!laid.get(rig)?.auto || Object.values(rig.bind?.shapes ?? {}).some((s) => s.bones);

function keptOf(rig: Rig): Kept {
  let k = kept.get(rig);
  if (!k) { k = { by: weigher(rig), fits: new WeakMap(), ties: new WeakMap(), bound: new WeakMap(), inside: new WeakMap(), own: new WeakMap(), grids: new WeakMap(), tints: new WeakMap(), sizes: new WeakMap(), apart: setApart(rig) }; kept.set(rig, k); }
  return k;
}

/**
 * How a shape is bound where it stands: its own way or that of what holds it, the polygons set for all in `under`, and what
 * is painted on it and on what holds it. `list`: the bones picked by hand for it or for what holds it. Of a shape whose
 * bones have ways of their own (heldIn): `solid`: those that keep the part nearest to them in one piece.
 */
interface Way { bind: Bind | undefined; polys: number; under: readonly VNode[]; paints: readonly NonNullable<Rig['paint']>[]; list?: Bind['bones']; solid?: Uint8Array | null }

const wayFrom = (rig: Rig, layers: readonly VNode[]): Way => ({ bind: rig.bind, polys: polysOf(rig.bind), under: layers, paints: [] });

function wayOf(rig: Rig, up: Way, n: VNode): Way {
  const own = rig.bind?.shapes?.[n.id];
  if (!own) return up;
  // the number that stands beside a shape picked by itself is for that shape
  const fresh = own.polys !== undefined || (own.how === 'mesh' && up.bind?.how !== 'mesh' && rig.bind?.polys === undefined);
  return { bind: own.how ? own : up.bind, polys: fresh ? polysOf(own) : up.polys, under: fresh ? [n] : up.under, paints: own.paint ? [...up.paints, own.paint] : up.paints, list: own.bones ?? up.list };
}

/** Whether a shape needs bones of its own, for what is painted on it alone or for the ways of the bones that hold it. */
const ownBones = (way: Way): boolean => way.paints.length > 0 || !!way.solid || Object.values(way.list ?? {}).includes(false);

/** The bones that hold a shape, the way they make of theirs together, and the bone that has all of it: -1 when they share it, STILL when none holds it. */
function heldIn(rig: Rig, n: VNode, way: Way, ties: Map<string, Uint8Array>, box: BoxOf): { only: Uint8Array; way: Way; sole: number } {
  const auto = ties.get(n.id) ?? new Uint8Array(rig.bones.length).fill(1), one = rigidBone(rig, way.bind);
  if (!keptOf(rig).apart) return { only: auto, way, sole: one };
  const only = way.list ? listed(rig.bones, way.list, holders(rig)) : one >= 0 ? Uint8Array.from(rig.bones, (_, i) => +(i === one)) : auto;
  const { sole, bind, solid } = together(rig.bones, { ...(way.bind ?? {}), polys: way.polys }, only), polys = polysOf(bind);
  return { only, sole, way: { ...way, bind, solid, under: [n], polys: way.under[0] === n ? polys : Math.max(2, Math.round((polys * areaOf(n, box)) / sizeOf(rig, way.under, box))) } };
}

/** Groups that work out their own picture from what they hold: they turn as one piece. */
const LIVE = ['trace', 'livePaint', 'dim', 'intertwine', 'shaper', 'graph', 'graphKey'] as const;
export const opens = (n: VNode): n is GroupNode | LayerNode => n.kind === 'layer' || (n.kind === 'group' && !LIVE.some((k) => n[k] !== undefined));
export const bends = (n: VNode): boolean => n.kind === 'path' || n.kind === 'stroke' || n.kind === 'compound';

// ---- Which bones move a shape ---------------------------------------------------------

const SAMPLES = 9;
const ROUND = 32;

/** The outline of a shape as lines (x, y pairs, one list to a part), and whether each part closes. */
function outline(n: VNode, box: BoxOf): { pts: number[]; closed: boolean }[] {
  if (n.kind === 'compound') return n.children.flatMap((p) => outline(p, box));
  if (n.kind === 'path') return cornered(n.d).filter((s) => s.pts.length).map((s) => ({ pts: flattenSub(s, 1.5).flatMap((p) => [p.x, p.y]), closed: s.closed }));
  if (n.kind === 'stroke') {
    const pts: number[] = [];
    for (let i = 0; i + 2 < n.pts.length; i += 3) pts.push(n.pts[i], n.pts[i + 1]);
    return [{ pts, closed: !!n.closed }];
  }
  const b = box(n);
  return [{ pts: [b.x, b.y, b.x + b.w, b.y, b.x + b.w, b.y + b.h, b.x, b.y + b.h], closed: true }];
}

const lengthOf = (pts: number[]): number => { let l = 0; for (let i = 2; i < pts.length; i += 2) l += Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]); return l; };

function fitOf(rig: Rig, n: VNode, box: BoxOf): Fit {
  const k = keptOf(rig), have = k.fits.get(n);
  if (have) return have;
  const nb = rig.bones.length, fit: Fit = { share: new Float64Array(nb), mid: new Float64Array(nb), near: new Float64Array(nb), area: false };
  const parts = outline(n, box), edges: number[] = [];
  let whole = 0;
  for (const p of parts) {
    const l = p.pts.length, len = lengthOf(p.pts);
    whole += len;
    if (l < 6) continue;
    // a line that comes back to about where it began encloses what it goes round, as a pencilled outline does
    const gap = Math.hypot(p.pts[0] - p.pts[l - 2], p.pts[1] - p.pts[l - 1]);
    if (!p.closed && gap > 0.12 * len && !n.ap.items.some((i) => i.kind === 'fill' && i.visible && i.paint.type !== 'none')) continue;
    fit.area = true;
    for (let i = 0; i < l; i += 2) edges.push(p.pts[i], p.pts[i + 1], p.pts[(i + 2) % l], p.pts[(i + 3) % l]);
  }
  const grip = holders(rig);
  if (fit.area) rig.bones.forEach((b, i) => {
    if (!grip[i]) return;
    const tip = boneTip(b), dx = tip[0] - b.x, dy = tip[1] - b.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    let inside = 0, mid = 0;
    for (let s = 0; s < SAMPLES; s++) {
      const t = (s + 0.5) / SAMPLES, px = b.x + dx * t, py = b.y + dy * t;
      let turns = 0, on = Infinity, back = Infinity;
      for (let e = 0; e < edges.length; e += 4) {
        const a0 = nx * (edges[e + 1] - py) - ny * (edges[e] - px), a1 = nx * (edges[e + 3] - py) - ny * (edges[e + 2] - px);
        if (a0 <= 0 === a1 <= 0) continue;
        const u = a0 / (a0 - a1), at = (edges[e] + u * (edges[e + 2] - edges[e]) - px) * nx + (edges[e + 1] + u * (edges[e + 3] - edges[e + 1]) - py) * ny;
        if (at > 0) { turns += a1 > a0 ? 1 : -1; if (at < on) on = at; } else if (-at < back) back = -at;
      }
      if (!turns || back === Infinity) continue;
      inside++;
      mid += Math.min(on, back) / Math.max(1e-6, on, back);
    }
    fit.share[i] = inside / SAMPLES; fit.mid[i] = inside ? mid / inside : 0;
  });
  // the outline walked in even steps, each step given to the bone nearest to it
  const step = whole / ROUND;
  let seen = 0;
  for (const p of parts) {
    if (p.pts.length === 2 || step <= 0) { fit.near[k.by.near(p.pts[0], p.pts[1])]++; seen++; continue; }
    let left = step / 2;
    for (let i = 2; i < p.pts.length; i += 2) {
      const x = p.pts[i - 2], y = p.pts[i - 1], dx = p.pts[i] - x, dy = p.pts[i + 1] - y, l = Math.hypot(dx, dy);
      while (left <= l && l > 0) { fit.near[k.by.near(x + (dx * left) / l, y + (dy * left) / l)]++; seen++; left += step; }
      left -= l;
    }
  }
  if (seen) for (let i = 0; i < nb; i++) fit.near[i] /= seen;
  k.fits.set(n, fit);
  return fit;
}

/** Bones run through a shape when this much of them lies in it, and this near its middle beside the shape they fit best. */
const IN = 0.2, MIDDLE = 0.2, BESIDE = 0.5;

/**
 * The bones that move each shape of a drawing at rest, by the shape's id. A bone moves the shapes it runs through the
 * middle of; a shape no bone runs through (an eye, a button) goes with the bones nearest to its outline.
 */
export function tiesOf(rig: Rig, layers: LayerNode[], box: BoxOf): Map<string, Uint8Array> {
  const k = keptOf(rig), have = k.ties.get(layers);
  if (have) return have;
  const all: [VNode, Fit][] = [], walk = (list: VNode[]): void => { for (const n of list) { if (opens(n)) walk(n.children); else all.push([n, fitOf(rig, n, box)]); } };
  walk(layers);
  const nb = rig.bones.length, best = new Float64Array(nb), out = new Map<string, Uint8Array>();
  // with bones picked by hand for the whole drawing, only those of them that run through a shape move it
  const may = laid.get(rig)?.auto ?? (rig.bind?.bones && !laid.has(rig) ? listed(rig.bones, rig.bind.bones, holders(rig)) : null);
  for (const [, f] of all) for (let i = 0; i < nb; i++) if (f.share[i] >= IN && f.mid[i] > best[i]) best[i] = f.mid[i];
  for (const [n, f] of all) {
    const on = new Uint8Array(nb);
    let any = false;
    if (bends(n)) for (let i = 0; i < nb; i++) if (f.share[i] >= IN && f.mid[i] >= MIDDLE && f.mid[i] >= BESIDE * best[i]) { on[i] = 1; any = true; }
    if (!any) {
      const top = f.near.indexOf(Math.max(...f.near)), least = f.area ? 0.3 : 0.15;
      for (let i = 0; i < nb; i++) if (i === top || (bends(n) && f.near[i] >= least)) on[i] = 1;
    }
    if (may) {
      let near = -1;
      for (let i = 0; i < nb; i++) { on[i] &= may[i]; if (may[i] && (near < 0 || f.near[i] > f.near[near])) near = i; }
      if (near >= 0 && !on.includes(1)) on[near] = 1;
    }
    out.set(n.id, on);
  }
  k.ties.set(layers, out);
  return out;
}

/** How finely a shape is looked at to tell its limbs apart: cells along its longer side. */
const FINE = 96;

/** The cells a shape covers: `cols` by `rows` squares of side `s` from (x0, y0). */
interface Ground { x0: number; y0: number; s: number; cols: number; rows: number; on: Uint8Array }

/** Where a shape is, by its outline. `wide`: how far its line reaches to either side; `area`: whether it is filled. */
function groundOf(parts: { pts: number[]; closed: boolean }[], wide = 0, area = true): Ground | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const { pts } of parts) for (let i = 0; i < pts.length; i += 2) { x0 = Math.min(x0, pts[i] - wide); x1 = Math.max(x1, pts[i] + wide); y0 = Math.min(y0, pts[i + 1] - wide); y1 = Math.max(y1, pts[i + 1] + wide); }
  const s = Math.max(x1 - x0, y1 - y0) / FINE;
  if (!(s > 0)) return null;
  const cols = Math.max(1, Math.ceil((x1 - x0) / s)), rows = Math.max(1, Math.ceil((y1 - y0) / s)), on = new Uint8Array(cols * rows), far = Math.floor(wide / s);
  const mark = (x: number, y: number): void => {
    const i = Math.min(cols - 1, Math.floor((x - x0) / s)), j = Math.min(rows - 1, Math.floor((y - y0) / s));
    if (far) { for (let v = Math.max(0, j - far); v <= Math.min(rows - 1, j + far); v++) for (let u = Math.max(0, i - far); u <= Math.min(cols - 1, i + far); u++) if ((u - i) ** 2 + (v - j) ** 2 <= far * far) on[v * cols + u] = 1; } else on[j * cols + i] = 1;
  };
  if (area) for (let j = 0; j < rows; j++) {
    const y = y0 + (j + 0.5) * s, cross: [number, number][] = [];
    for (const { pts } of parts) for (let i = 0, l = pts.length; i < l; i += 2) {
      const ax = pts[i], ay = pts[i + 1], bx = pts[(i + 2) % l], by = pts[(i + 3) % l];
      if (ay <= y !== by <= y) cross.push([ax + ((y - ay) / (by - ay)) * (bx - ax), by > ay ? 1 : -1]);
    }
    cross.sort((a, b) => a[0] - b[0]);
    for (let i = 0, wind = 0; i + 1 < cross.length; i++) { wind += cross[i][1]; if (wind) for (let c = Math.max(0, Math.ceil((cross[i][0] - x0) / s - 0.5)); c < cols && x0 + (c + 0.5) * s < cross[i + 1][0]; c++) on[j * cols + c] = 1; }
  }
  // the outline too, so that its own points always lie on the shape
  for (const { pts, closed } of parts) for (let i = 0, l = pts.length; i < l; i += 2) {
    const last = i + 2 >= l && !closed && !area, dx = last ? 0 : pts[(i + 2) % l] - pts[i], dy = last ? 0 : pts[(i + 3) % l] - pts[i + 1], m = Math.ceil((2 * Math.hypot(dx, dy)) / (far ? Math.max(s, wide / 2) : s));
    for (let k = 0; k <= m; k++) mark(pts[i] + (dx * k) / Math.max(1, m), pts[i + 1] + (dy * k) / Math.max(1, m));
  }
  return { x0, y0, s, cols, rows, on };
}

/** Within one shape a bone reaches along the shape, not across its gaps. Null for a line, or a shape of one bone. */
function insideOf(rig: Rig, n: VNode, only: Uint8Array, box: BoxOf): Inside | null {
  let bones = 0;
  for (const v of only) bones += v;
  if (bones < 2 || !fitOf(rig, n, box).area) return null;
  const g = groundOf(outline(n, box).filter((p) => p.pts.length >= 6));
  if (!g) return null;
  const { x0, y0, s, cols, rows, on } = g, line = cols + 1, corners = cornersOn(on, cols, rows), nb = rig.bones.length, out = new Float64Array(nb);
  const inside = (x: number, y: number): boolean => { const i = Math.floor((x - x0) / s), j = Math.floor((y - y0) / s); return i >= 0 && j >= 0 && i < cols && j < rows && on[j * cols + i] === 1; };
  const ways = rig.bones.map((b, k) => {
    if (!only[k] && !hasPaint(rig)) return null;
    const [tx, ty] = boneTip(b), dx = tx - b.x, dy = ty - b.y, l2 = dx * dx + dy * dy || 1;
    const straight = Float32Array.from({ length: line * (rows + 1) }, (_, v) => { const x = x0 + (v % line) * s, y = y0 + Math.floor(v / line) * s, t = Math.min(1, Math.max(0, ((x - b.x) * dx + (y - b.y) * dy) / l2)); return Math.hypot(x - b.x - dx * t, y - b.y - dy * t); });
    return alongInk(straight, on, corners, cols, rows, s, s);
  });
  return {
    reach: reachIn(rig, (b) => { const t = boneTip(b); return halfWidth(inside, s / 2, b.x, b.y, t[0], t[1]); }),
    far: (x, y) => {
      const u = Math.min(cols - 1e-6, Math.max(0, (x - x0) / s)), v = Math.min(rows - 1e-6, Math.max(0, (y - y0) / s)), i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, at = j * line + i;
      let led = false;
      for (let k = 0; k < nb; k++) {
        const w = ways[k];
        let sum = 0, by = 0;
        if (w) for (const [q, m] of [[at, (1 - fu) * (1 - fv)], [at + 1, fu * (1 - fv)], [at + line, (1 - fu) * fv], [at + line + 1, fu * fv]]) if (w[q] < Infinity) { sum += w[q] * m; by += m; }
        out[k] = by > 1e-6 ? sum / by : Infinity;
        if (only[k] && out[k] < Infinity) led = true;
      }
      return led ? out : null;
    },
  };
}

// ---- Shapes bound to their bones ------------------------------------------------------

/** A shape cut finely enough to bend, every point and handle with the bones that move it. */
interface Bound {
  /** The rest points (x, y pairs) and their bones, PER to a point. */
  at: Float32Array;
  bi: Int16Array;
  bw: Float32Array;
  /** Per part how many points, whether it closes, and which of its anchors are smooth. */
  parts: { n: number; closed: boolean; smooth: boolean[] }[];
  /** The pressure of each point of a pencil line. */
  press: number[] | null;
  /** The middle of the shape, whose turn its gradients and patterns take: an index into `at`. */
  centre: number;
  box: Rect;
  /** The ids of the drawing's own points (a path's anchors, a pencil line's points), '' for one added by a cut. */
  ids: string[];
  /** On a mesh of its own the points go with the corners of the polygons they lie in: three to a point, and the share of each. */
  mesh: { skin: Skin; at: Int32Array; by: Float32Array } | null;
}

/** Half the width of a shape's line. */
function halfLine(n: VNode, box: BoxOf): number {
  if (n.kind === 'compound' || n.kind === 'path') return n.ap.items.reduce((m, i) => (i.kind === 'stroke' && i.visible && i.paint.type !== 'none' ? Math.max(m, i.width / 2) : m), 0);
  if (n.kind !== 'stroke') return 0;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i + 1 < n.pts.length; i += 3) { x0 = Math.min(x0, n.pts[i]); x1 = Math.max(x1, n.pts[i]); y0 = Math.min(y0, n.pts[i + 1]); y1 = Math.max(y1, n.pts[i + 1]); }
  const b = box(n);
  return Math.max(0, Math.min(b.w - (x1 - x0), b.h - (y1 - y0)) / 2);
}

/** The bones as one shape has them: those that move it, its way to be bound, and what is painted on it and on what holds it. */
function shapeRig(rig: Rig, n: VNode, only: Uint8Array, way: Way): Rig {
  const k = keptOf(rig), have = k.own.get(n);
  if (have) return have;
  const base = laid.get(rig), out: Rig = { ...rig, bones: way.solid ? asOne(rig.bones, way.solid) : rig.bones, bind: way.bind?.how === 'mesh' ? { how: 'mesh', polys: way.polys } : undefined };
  laid.set(out, {
    only, not: new Set([...(base?.not ?? []), ...letGo(way.list)]), paints: new Set([...(base?.paints ?? []), ...way.paints.flatMap((p) => Object.keys(p.w))]),
    paint: base?.paint || way.paints.length ? (id, x, y) => way.paints.reduce((s, p) => s + ownPaint(p, id, x, y), base?.paint?.(id, x, y) ?? 0) : null,
  });
  k.own.set(n, out);
  return out;
}

const areaOf = (n: VNode, box: BoxOf): number => { const b = box(n); return Math.max(1, b.w * b.h); };
function sizeOf(rig: Rig, list: readonly VNode[], box: BoxOf): number {
  const k = keptOf(rig), have = k.sizes.get(list);
  if (have !== undefined) return have;
  const walk = (l: readonly VNode[]): number => l.reduce((s, n) => s + (n.hidden ? 0 : opens(n) ? walk(n.children) : areaOf(n, box)), 0), out = Math.max(1, walk(list));
  k.sizes.set(list, out);
  return out;
}

/** The mesh over one shape and nothing else: its share of the polygons set for all that is bound with it. */
function gridOf(rig: Rig, n: VNode, only: Uint8Array, box: BoxOf, way: Way): Skin | null {
  const k = keptOf(rig), have = k.grids.get(n);
  if (have) return have;
  const area = fitOf(rig, n, box).area, g = groundOf(outline(n, box).filter((p) => p.pts.length >= 4), halfLine(n, box), area);
  if (!g) return null;
  const rect: Rect = { x: g.x0, y: g.y0, w: g.cols * g.s, h: g.rows * g.s };
  const own = shapeRig(rig, n, only, { ...way, polys: way.under[0] === n ? way.polys : Math.max(2, Math.round((way.polys * areaOf(n, box)) / sizeOf(rig, way.under, box))) });
  const skin = buildSkin(own, rect, null, { key: '', box: rect, mask: { w: g.cols, h: g.rows, on: g.on }, share: g.on.reduce((s, v) => s + v, 0) / g.on.length });
  k.grids.set(n, skin);
  return skin;
}

/** Which corners of a mesh carry point (x, y), and how much each: those of the triangle that (px, py) lies in, also where the point itself lies beside it. */
function onMesh(skin: Skin, px: number, py: number, x: number, y: number, at: Int32Array, by: Float32Array, i: number): void {
  const { rect, cols, rows } = skin, u = ((px - rect.x) / rect.w) * cols, v = ((py - rect.y) / rect.h) * rows;
  const c = Math.min(cols - 1, Math.max(0, Math.floor(u))), r = Math.min(rows - 1, Math.max(0, Math.floor(v))), a = r * (cols + 1) + c, s = ((x - rect.x) / rect.w) * cols - c, t = ((y - rect.y) / rect.h) * rows - r;
  if (u - c + v - r <= 1) { at[i] = a; at[i + 1] = a + 1; at[i + 2] = a + cols + 1; by[i] = 1 - s - t; by[i + 1] = s; by[i + 2] = t; } else { at[i] = a + cols + 2; at[i + 1] = a + cols + 1; at[i + 2] = a + 1; by[i] = s + t - 1; by[i + 1] = 1 - s; by[i + 2] = 1 - t; }
}

/** A shape is cut into pieces of this share of its bones' length, so that it can bend between them. */
const PIECE = 0.12;
const PIECES = 64;

function pieceOf(rig: Rig, only: Uint8Array): number {
  let n = 0, sum = 0;
  for (let i = 0; i < only.length; i++) if (only[i] || hasPaint(rig)) { n++; sum += rig.bones[i].length; }
  return n <= 1 ? Infinity : Math.max(4, (PIECE * sum) / n);
}

/** `whole`: the shape that `n` is a part of. `way`: how it is bound; where every point goes with one bone nothing is cut and nothing blended. */
function bind(all: Rig, n: VNode, only: Uint8Array, box: BoxOf, whole: VNode, way: Way): Bound {
  const have = keptOf(all).bound.get(n);
  if (have) return have;
  // what is painted on this shape is for it alone
  const alone = way.bind?.how === 'point', rig = ownBones(way) ? shapeRig(all, whole, only, way) : all, k = keptOf(rig);
  const share = pieceOf(rig, only), fine = alone ? Infinity : Math.min(share, pieces.get(all) ?? Infinity), grid = way.bind?.how === 'mesh' && share !== Infinity && bends(whole) ? gridOf(all, whole, only, box, way) : null;
  // on a mesh a line bends where the polygons meet
  const piece = grid ? Math.max(4, Math.min(fine, Math.max(grid.rect.w / grid.cols, grid.rect.h / grid.rows))) : fine;
  const pts: number[] = [], parts: Bound['parts'] = [], ids: string[] = [];
  let press: number[] | null = null;
  if (n.kind === 'path') {
    for (const sub of cornered(n.d)) {
      const own = sub.pts.map((a) => [a.ix, a.iy, a.x, a.y, a.ox, a.oy]), added: number[][][] = own.map(() => []);
      if (piece !== Infinity) segments(sub).forEach((s, i) => {
        const cuts = Math.min(PIECES, Math.ceil(segLength(s) / piece));
        if (cuts < 2) return;
        // the halves of a straight side meet in an even step, with handles of their own so that it can bow
        const straight = isLineSeg(s), from = s[0], to = s[3], at = (t: number): { x: number; y: number } => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
        let last = own[i];
        for (let c = 0; c < cuts; c++) {
          const [, h0, h1, end] = straight ? [from, at((c + 1 / 3) / cuts), at((c + 2 / 3) / cuts), at((c + 1) / cuts)] : bezSub(s, c / cuts, (c + 1) / cuts);
          last[4] = h0.x; last[5] = h0.y;
          if (c === cuts - 1) { const next = own[(i + 1) % own.length]; next[0] = h1.x; next[1] = h1.y; break; }
          last = [h1.x, h1.y, end.x, end.y, end.x, end.y];
          added[i].push(last);
        }
      });
      const smooth: boolean[] = [];
      own.forEach((a, i) => { pts.push(...a); smooth.push(!!sub.pts[i].smooth); ids.push(sub.pts[i].id ?? `${n.id}.${ids.length}`); for (const x of added[i]) { pts.push(...x); smooth.push(true); ids.push(''); } });
      parts.push({ n: smooth.length, closed: sub.closed, smooth });
    }
  } else if (n.kind === 'stroke') {
    press = [];
    const src = n.pts, m = Math.floor(src.length / 3);
    for (let i = 0; i < m; i++) {
      const x = src[i * 3], y = src[i * 3 + 1], p = src[i * 3 + 2], last = i === m - 1, j = last ? 0 : i + 1;
      pts.push(x, y); press.push(p); ids.push(n.ids?.[i] ?? `${n.id}.${i}`);
      if (last && !n.closed) break;
      const dx = src[j * 3] - x, dy = src[j * 3 + 1] - y, cuts = Math.min(PIECES, Math.ceil(Math.hypot(dx, dy) / piece));
      for (let c = 1; c < cuts; c++) { pts.push(x + (dx * c) / cuts, y + (dy * c) / cuts); press.push(p + ((src[j * 3 + 2] - p) * c) / cuts); ids.push(''); }
    }
    parts.push({ n: press.length, closed: !!n.closed, smooth: [] });
  }
  const b = n.kind === 'path' ? pathBounds(n.d) : n.kind === 'compound' ? pathBounds(n.children.flatMap((p) => p.d)) : box(n), centre = pts.length / 2;
  pts.push(b.x + b.w / 2, b.y + b.h / 2);
  const at = Float32Array.from(pts), count = pts.length / 2, bi = new Int16Array(count * PER), bw = new Float32Array(count * PER);
  let own = k.inside.get(whole);
  if (own === undefined) { own = insideOf(rig, whole, only, box); k.inside.set(whole, own); }
  const lone: number[] = [];
  for (let i = 0; i < count; i++) {
    const far = own?.far(at[i * 2], at[i * 2 + 1]) ?? null;
    if (own && !far && n.kind === 'path' && i % 3 !== 1 && i < centre) { lone.push(i); continue; }
    k.by.weigh(at[i * 2], at[i * 2 + 1], only, bi, bw, i * PER, far, own?.reach);
  }
  // a handle that reaches out of the shape goes with its point
  for (const i of lone) { const p = (i - (i % 3) + 1) * PER; bi.copyWithin(i * PER, p, p + PER); bw.copyWithin(i * PER, p, p + PER); }
  // points given by hand to a bone that does not blend are its own, also where others do
  const given = all.bind?.points, mine = way.solid ? all.bones.map((b, i) => way.solid?.[i] === 1 && b.how === 'point') : null;
  if (alone || (given && mine?.includes(true))) {
    const one = n.kind === 'path' ? 3 : 1, { index } = rigIndex(rig);
    for (let i = 0; i < count; i++) {
      // the handles of a point go with the point; the bone that weighs most comes first
      const own = i < centre ? Math.floor(i / one) : -1, p = own >= 0 && one === 3 ? own * 3 + 1 : i, id = own >= 0 ? given?.[ids[own]] : undefined, by = id !== undefined && way.list?.[id] !== false ? index.get(id) : undefined;
      if (!alone && (by === undefined || !mine?.[by])) continue;
      bi[i * PER] = by ?? bi[p * PER];
      bw.fill(0, i * PER, (i + 1) * PER);
      bw[i * PER] = 1;
    }
  }
  const mesh = grid ? { skin: grid, at: new Int32Array(centre * 3), by: new Float32Array(centre * 3) } : null;
  // the handles of a point lie on the polygon of the point, so that a smooth point stays smooth
  if (mesh) for (let i = 0; i < centre; i++) { const p = n.kind === 'path' ? i - (i % 3) + 1 : i; onMesh(mesh.skin, at[p * 2], at[p * 2 + 1], at[i * 2], at[i * 2 + 1], mesh.at, mesh.by, i * 3); }
  const out: Bound = { at, bi, bw, parts, press, centre, box: b, ids, mesh };
  keptOf(all).bound.set(n, out);
  return out;
}

/** Where a pose has the corners of a mesh. */
export function cornersIn(skin: Skin, by: Bender): Float32Array {
  const out = new Float32Array(skin.rx.length * 2), seen = skin.on ? cornersOn(skin.on, skin.cols, skin.rows) : null;
  for (let v = 0; v < skin.rx.length; v++) if (!seen || seen[v]) by.place(skin.rx[v], skin.ry[v], skin.bi, skin.bw, v * PER, out, v * 2);
  return out;
}

/** What a bound shape is in a pose. */
function placed(b: Bound, by: Bender): Float64Array {
  const n = b.at.length / 2, out = new Float64Array(n * 2);
  if (b.mesh) {
    const { skin, at, by: share } = b.mesh, q = cornersIn(skin, by);
    for (let i = 0; i < b.centre; i++) for (let s = i * 3; s < i * 3 + 3; s++) { out[i * 2] += share[s] * q[at[s] * 2]; out[i * 2 + 1] += share[s] * q[at[s] * 2 + 1]; }
    return out;
  }
  for (let i = 0; i < n; i++) by.place(b.at[i * 2], b.at[i * 2 + 1], b.bi, b.bw, i * PER, out, i * 2);
  return out;
}

/** What a pose does to the middle of a bound shape. */
const middle = (b: Bound, by: Bender): ReturnType<Bender['matrix']> => by.matrix(b.bi, b.bw, b.centre * PER, b.at[b.centre * 2], b.at[b.centre * 2 + 1]);

/** Gradients and patterns carried by a matrix with their shape. One that follows the shape's box is pinned to the box at rest first. */
export function paintsBy(ap: Appearance, box: () => Rect, m: () => ReturnType<Bender['matrix']>): Appearance {
  if (!ap.items.some((i) => i.paint.type === 'gradient' || i.paint.type === 'pattern')) return ap;
  const b = box(), items = ap.items.map((i) => (i.paint.type === 'gradient' && !i.paint.gradient.geom && i.paint.gradient.kind !== 'freeform' ? { ...i, paint: { ...i.paint, gradient: { ...i.paint.gradient, geom: gradientGeom(i.paint.gradient, i.kind === 'stroke' ? inflate(b, i.width / 2) : b) } } } : i));
  return xfAppearance({ ...ap, items }, m(), { strokes: false, patterns: true, gradients: true });
}

/** Those of a bound shape turned with its middle. */
const painted = (ap: Appearance, b: Bound, by: Bender): Appearance => paintsBy(ap, () => b.box, () => middle(b, by));

function pathAt(n: PathNode, b: Bound, by: Bender): PathNode {
  const q = placed(b, by), d: PathData = [];
  let o = 0;
  for (const p of b.parts) {
    const pts: Anchor[] = [];
    for (let i = 0; i < p.n; i++, o += 6) pts.push({ ix: q[o], iy: q[o + 1], x: q[o + 2], y: q[o + 3], ox: q[o + 4], oy: q[o + 5], ...(p.smooth[i] ? { smooth: true } : {}) });
    d.push({ pts, closed: p.closed });
  }
  const { live: _live, ...rest } = n;
  return { ...rest, d, ap: painted(n.ap, b, by) };
}

function strokeAt(n: StrokeNode, b: Bound, by: Bender): StrokeNode {
  const q = placed(b, by), press = b.press as number[], pts: number[] = [];
  press.forEach((p, i) => pts.push(q[i * 2], q[i * 2 + 1], p));
  const { ids: _ids, ...rest } = n;
  return { ...rest, pts, ap: painted(n.ap, b, by) };
}

const shownAs = new WeakMap<LayerNode[], { rig: Rig; sig: string; out: LayerNode[] }>();

/** How a rig carried into the space of a drawing moves its points there, and what tells one such pose from another (bone-parts.ts). `still`: how a Mesh moves those that no bone holds. */
export interface Moved { by: Bender; sig: string; still?: Bender }

/** The bones of a block at work after its Mesh has bent the shapes; null without one, and then the pose says it all. */
export const meshedBones = (rig: Rig, pose: Pose | null, first: First | null): Moved | null => (first ? { by: bentFirst(bender(rig, pose), first), still: bentFirst(bender(rig, null), first), sig: `${JSON.stringify(pose)}|${first.sig}` } : null);

/** How long a side of a shape may be in the rigs that `finer` gave. */
const pieces = new WeakMap<Rig, number>();
const finers = new WeakMap<Rig, Rig>();

/** The rig for shapes that a Mesh bends before the bones do: cut finely enough for it, also where one bone has all of a shape. */
function finer(rig: Rig, piece: number): Rig {
  const have = finers.get(rig);
  if (have && pieces.get(have) === piece) return have;
  const out: Rig = { ...rig }, more = laid.get(rig);
  if (more) laid.set(out, more);
  pieces.set(out, piece);
  finers.set(rig, out);
  return out;
}

/** A bound shape as one bone alone has it. */
const onOne = (b: Bound, bone: number): Bound => {
  const bi = new Int16Array(b.bi.length).fill(bone), bw = Float32Array.from(b.bw, (_, i) => (i % PER ? 0 : 1));
  return { ...b, bi, bw, mesh: null };
};

/** The bones one weight each: what a bone alone does to a shape. */
const only1 = (i: number): [Int16Array, Float32Array] => [Int16Array.from({ length: PER }, () => i), Float32Array.from({ length: PER }, (_, s) => (s ? 0 : 1))];

/** Whether anything a layer or a group holds is bound in a way of its own. */
const boundIn = (rig: Rig, n: GroupNode | LayerNode): boolean => !!rig.bind?.shapes && n.children.some((x) => !!rig.bind?.shapes?.[x.id]?.how || (opens(x) && boundIn(rig, x)));

/** The layers of a drawing as shown at a frame, bent by the bones. `stored` are the same layers as drawn, by which the bones find their shapes. */
export function bendLayers(rig: Rig, stored: LayerNode[], shown: LayerNode[], pose: Pose | null, box: BoxOf, moved: Moved | null = null): LayerNode[] {
  const sig = moved?.sig ?? JSON.stringify(pose), was = shownAs.get(shown);
  if (was && was.rig === rig && was.sig === sig) return was.out;
  const all = moved?.by ?? bender(rig, pose), first = all.first ?? null, given = rig;
  // a Mesh bends every shape, also those that one bone has all of, or none
  if (first) rig = finer(rig, first.piece);
  const ties = tiesOf(rig, stored, box), none = new Uint8Array(rig.bones.length).fill(1), { apart } = keptOf(rig);
  const bend = (n: VNode, whole: VNode | null, up: Way): VNode => {
    if (n.hidden) return n;
    const own = wayOf(rig, up, n), { only, way, sole } = opens(n) && apart ? { only: none, way: own, sole: -1 } : heldIn(rig, whole ?? n, own, ties, box);
    if (sole === STILL && !first) return n;
    // a shape in here may still go another way
    if (sole >= 0 && !first && !(opens(n) && boundIn(rig, n))) { const [bi, bw] = only1(sole); return transformNode(n, all.matrix(bi, bw, 0)); }
    const by = sole === STILL ? moved?.still ?? all : all, held = (of: VNode): Bound => { const b = bind(rig, n, only, box, of, way); return first && sole !== -1 ? onOne(b, Math.max(0, sole)) : b; };
    let m: VNode;
    if (opens(n)) m = { ...n, children: n.children.map((x) => bend(x, null, own)) };
    else if (n.kind === 'path') m = pathAt(n, held(whole ?? n), by);
    else if (n.kind === 'stroke') m = strokeAt(n, held(n), by);
    else if (n.kind === 'compound') m = { ...n, ap: painted(n.ap, held(n), by), children: n.children.map((x) => bend(x, n, own) as PathNode) };
    else return transformNode(n, middle(held(n), by));
    return n.mask?.linked ? { ...m, mask: { ...n.mask, art: bend(n.mask.art, null, own) } } as VNode : m;
  };
  const root = wayFrom(rig, shown), out = shown.map((l) => bend(l, null, root) as LayerNode);
  shownAs.set(shown, { rig: given, sig, out });
  return out;
}

/**
 * The points of every shape in a pose for the weight view: x, y as posed, x, y at rest, and how far bone index `bone`
 * moves it. With `shape` only those of that shape. `ids`, when given, takes the id of each, and `ends` how many there are
 * at the end of each line, below 0 for one that closes.
 */
export function weighedPoints(rig: Rig, stored: LayerNode[], shown: LayerNode[], pose: Pose | null, bone: number, box: BoxOf, moved: Moved | null = null, shape: string | null = null, ids: string[] | null = null, ends: number[] | null = null): Float32Array {
  const ties = tiesOf(rig, stored, box), by = moved?.by ?? bender(rig, pose), out: number[] = [], q = [0, 0];
  const add = (n: VNode, whole: VNode | null, up: Way, on: boolean): void => {
    if (n.hidden) return;
    const own = wayOf(rig, up, n);
    on ||= n.id === shape;
    if (opens(n)) { for (const x of n.children) add(x, null, own, on); return; }
    if (n.kind === 'compound') { for (const x of n.children) add(x, n, own, on); return; }
    if (!on) return;
    const { only, way, sole } = heldIn(rig, whole ?? n, own, ties, box), b = bind(rig, n, only, box, whole ?? n, way), one = n.kind === 'path' ? 3 : 1, count = bends(n) ? b.centre : b.centre + 1, [si, sw] = only1(Math.max(0, sole));
    let last = out.length / 5;
    if (ends) for (const p of b.parts) { last += p.n; ends.push(p.closed ? -last : last); }
    const grid = sole === -1 ? b.mesh : null, there = grid ? placed(b, by) : null;
    // of a path its anchors, not their handles
    for (let i = one === 3 ? 1 : 0; i < count; i += one) {
      if (sole === STILL && moved?.still) moved.still.place(b.at[i * 2], b.at[i * 2 + 1], si, sw, 0, q, 0); else if (sole === STILL) { q[0] = b.at[i * 2]; q[1] = b.at[i * 2 + 1]; } else if (there) { q[0] = there[i * 2]; q[1] = there[i * 2 + 1]; } else if (sole >= 0) by.place(b.at[i * 2], b.at[i * 2 + 1], si, sw, 0, q, 0); else by.place(b.at[i * 2], b.at[i * 2 + 1], b.bi, b.bw, i * PER, q, 0);
      let w = sole === bone ? 1 : 0;
      if (grid) for (let s = i * 3; s < i * 3 + 3; s++) w += grid.by[s] * weightAt(grid.skin, bone, grid.at[s]);
      else if (sole === -1) for (let s = i * PER; s < (i + 1) * PER; s++) if (b.bi[s] === bone) w += b.bw[s];
      out.push(q[0], q[1], b.at[i * 2], b.at[i * 2 + 1], w);
      ids?.push(bends(n) ? b.ids[Math.floor(i / one)] ?? '' : '');
    }
  };
  const root = wayFrom(rig, shown);
  for (const l of shown) add(l, null, root, shape === null);
  return Float32Array.from(out);
}

// ---- The weights of a shape as a picture ----------------------------------------------

/** What the bones move of one shape, to be shown in the colors of its weights. */
export interface ShapeMap {
  /** The shape as `shapesIn` lists it, and whether every point of it goes with one bone. */
  id: string; point: boolean;
  /** The weights over the shape: its own mesh (`lines`), or a fine one for the picture alone. `pts`: its corners as posed. Null for a plain line. */
  skin: Skin | null; pts: Float32Array; lines: boolean;
  /** The bone all of it goes with; -1 when it has more than one. */
  sole: number;
  /** Its outline as posed, a list to each part; empty for a line. */
  edge: number[][];
  /** A line's points as in weighedPoints, how many there are at the end of each part, and its width. */
  line: { q: Float32Array; ends: number[]; width: number } | null;
}

/** Cells along the longer side of all that is drawn, for the picture of the weights. */
const TINT = 90;

/** A fine mesh over a filled shape whose corners have the bones the shape's points would have there. */
function tintOf(rig: Rig, n: VNode, only: Uint8Array, box: BoxOf, way: Way, step: number): Skin | null {
  const k = keptOf(rig), have = k.tints.get(n);
  if (have) return have;
  const g = groundOf(outline(n, box).filter((p) => p.pts.length >= 6));
  if (!g) return null;
  const rect: Rect = { x: g.x0, y: g.y0, w: g.cols * g.s, h: g.rows * g.s }, cols = Math.max(1, Math.ceil(rect.w / step)), rows = Math.max(1, Math.ceil(rect.h / step)), nv = (cols + 1) * (rows + 1);
  const on = cellsOn({ key: '', box: rect, mask: { w: g.cols, h: g.rows, on: g.on }, share: 1 }, rect.x, rect.y, rect.w / cols, rect.h / rows, cols, rows), seen = on ? cornersOn(on, cols, rows) : null;
  const own = ownBones(way) ? shapeRig(rig, n, only, way) : rig, by = keptOf(own).by, inside = insideOf(own, n, only, box);
  const skin: Skin = { rect, cols, rows, rx: new Float32Array(nv), ry: new Float32Array(nv), per: PER, bi: new Int16Array(nv * PER), bw: new Float32Array(nv * PER), on };
  for (let v = 0; v < nv; v++) {
    skin.rx[v] = rect.x + ((v % (cols + 1)) / cols) * rect.w; skin.ry[v] = rect.y + (Math.floor(v / (cols + 1)) / rows) * rect.h;
    if (!seen || seen[v]) by.weigh(skin.rx[v], skin.ry[v], only, skin.bi, skin.bw, v * PER, inside?.far(skin.rx[v], skin.ry[v]) ?? null, inside?.reach);
  }
  k.tints.set(n, skin);
  return skin;
}

/** The weights of every shape in a pose, the top one last. With `shape` only those of that shape or layer. */
export function shapeMaps(rig: Rig, stored: LayerNode[], shown: LayerNode[], pose: Pose | null, bone: number, box: BoxOf, moved: Moved | null = null, shape: string | null = null): ShapeMap[] {
  const ties = tiesOf(rig, stored, box), by = moved?.by ?? bender(rig, pose), out: ShapeMap[] = [], posed = new Map<string, VNode>();
  const note = (n: VNode): void => { posed.set(n.id, n); if (opens(n)) n.children.forEach(note); };
  bendLayers(rig, stored, shown, pose, box, moved).forEach(note);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const l of shown) for (const n of l.children) if (!l.hidden && !n.hidden) { const b = box(n); if (b.w > 0 && b.h > 0) { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); } }
  const step = Math.max(1, x1 - x0, y1 - y0) / TINT;
  const add = (n: VNode, up: Way, on: boolean, id: string | null): void => {
    if (n.hidden || ((n.kind === 'path' || n.kind === 'stroke') && n.guide)) return;
    const own = wayOf(rig, up, n);
    on ||= n.id === shape;
    if (opens(n)) { for (const x of n.children) add(x, own, on, n.kind === 'layer' ? null : id ?? n.id); return; }
    if (!on) return;
    const { only, way, sole } = heldIn(rig, n, own, ties, box), fit = fitOf(rig, n, box), mesh = way.bind?.how === 'mesh' && bends(n), point = way.bind?.how === 'point' && bends(n);
    // a line, and a drawing whose points go one by one, show the points they have
    const line = bends(n) && (!fit.area || point) ? lineOf(n) : null, skin = mesh ? gridOf(rig, n, only, box, way) : line ? null : tintOf(rig, n, only, box, way, step);
    let pts: Float32Array = new Float32Array(0);
    if (skin && sole !== -1 && by.first) {
      const [si, sw] = only1(Math.max(0, sole)), go = sole === STILL ? moved?.still ?? by : by;
      pts = new Float32Array(skin.rx.length * 2);
      for (let v = 0; v < skin.rx.length; v++) go.place(skin.rx[v], skin.ry[v], si, sw, 0, pts, v * 2);
    } else if (skin && sole === STILL) pts = Float32Array.from({ length: skin.rx.length * 2 }, (_, i) => (i & 1 ? skin.ry : skin.rx)[i >> 1]);
    else if (skin && (sole >= 0 || !bends(n))) {
      const b = bind(rig, n, only, box, n, way), [si, sw] = only1(Math.max(0, sole)), m = sole >= 0 ? by.matrix(si, sw, 0) : middle(b, by);
      pts = Float32Array.from({ length: skin.rx.length * 2 }, (_, i) => { const x = skin.rx[i >> 1], y = skin.ry[i >> 1]; return i & 1 ? m[1] * x + m[3] * y + m[5] : m[0] * x + m[2] * y + m[4]; });
    } else if (skin) pts = cornersIn(skin, by);
    out.push({ id: id ?? n.id, point, skin, pts, lines: mesh, sole, edge: fit.area ? outline(posed.get(n.id) ?? n, box).filter((p) => p.pts.length >= 6).map((p) => p.pts) : [], line });
  };
  const lineOf = (n: VNode): ShapeMap['line'] => { const ends: number[] = [], q = weighedPoints(rig, stored, shown, pose, bone, box, moved, n.id, null, ends); return { q, ends, width: halfLine(n, box) * 2 }; };
  const root = wayFrom(rig, shown);
  for (const l of shown) add(l, root, shape === null, null);
  return out;
}

/** How each shape of a drawing lies on the bones. */
export function fitsOfLayers(rig: Rig, layers: LayerNode[], box: BoxOf): PartFit[] {
  const out: PartFit[] = [], walk = (list: VNode[]): void => {
    for (const n of list) {
      if (n.hidden) continue;
      if (opens(n)) { walk(n.children); continue; }
      const b = box(n);
      out.push({ ...fitOf(rig, n, box), size: Math.max(1, Math.hypot(b.w, b.h)) });
    }
  };
  walk(layers);
  return out;
}

/** How far bone index `bone` reaches in the shapes it moves, or in those of `shape` alone: the farthest in any of them. */
export function reachAcross(rig: Rig, stored: LayerNode[], bone: number, box: BoxOf, shape: string | null = null): number {
  const ties = tiesOf(rig, stored, box), k = keptOf(rig);
  let most = 0;
  const walk = (list: VNode[], up: Way, on: boolean): void => {
    for (const n of list) {
      if (n.hidden) continue;
      const its = wayOf(rig, up, n), mine = on || n.id === shape;
      if (opens(n)) { walk(n.children, its, mine); continue; }
      const { only, way } = heldIn(rig, n, its, ties, box);
      if (!mine || !only[bone]) continue;
      if (way.bind?.how === 'mesh') { most = Math.max(most, gridOf(rig, n, only, box, way)?.reach?.[bone] ?? 0); continue; }
      let own = k.inside.get(n);
      if (own === undefined) { own = insideOf(rig, n, only, box); k.inside.set(n, own); }
      if (own) most = Math.max(most, own.reach[bone]);
    }
  };
  walk(stored, wayFrom(rig, stored), shape === null);
  return most || reachOf(rig.bones[bone]);
}

/** The layers of a drawing and the shapes on them, the top one first, to bind one by one. A drawing with one layer lists its shapes alone. */
export function shapesIn(layers: LayerNode[]): { id: string; name: string; deep: number }[] {
  const out: { id: string; name: string; deep: number }[] = [], many = layers.filter((l) => !l.hidden).length > 1, top = <T>(l: T[]): T[] => [...l].reverse();
  for (const l of top(layers)) {
    if (l.hidden) continue;
    if (many) out.push({ id: l.id, name: nodeLabel(l), deep: 0 });
    for (const n of top(l.children)) if (!n.hidden && !((n.kind === 'path' || n.kind === 'stroke') && n.guide)) out.push({ id: n.id, name: nodeLabel(n), deep: many ? 1 : 0 });
  }
  return out;
}

/** A shape that nothing else is in and the bones that hold it. `rows`: its own id and those of the groups and the layer it is in; `auto`: the bones that would hold it with none picked by hand; `hand`: those with something painted on it or points of it given to them; `how`: the way it is bound for a bone with none of its own. */
export interface ShapeHeld { id: string; rows: string[]; on: Uint8Array; auto: Uint8Array; hand: ReadonlySet<string>; how: NonNullable<Bind['how']> }

/** Every shape of a drawing with the bones that hold it. */
export function shapesHeld(rig: Rig, stored: LayerNode[], shown: LayerNode[], box: BoxOf): ShapeHeld[] {
  const ties = tiesOf(rig, stored, box), given = rig.bind?.points, out: ShapeHeld[] = [];
  const add = (n: VNode, up: Way, rows: string[]): void => {
    if (n.hidden || ((n.kind === 'path' || n.kind === 'stroke') && n.guide)) return;
    const own = wayOf(rig, up, n), all = [...rows, n.id];
    if (opens(n)) { for (const x of n.children) add(x, own, all); return; }
    const { only, way, sole } = heldIn(rig, n, own, ties, box), one = rigidBone(rig, own.bind), hand = new Set(way.paints.flatMap((p) => Object.keys(p.w).filter((id) => Object.values(p.w[id]).some((v) => v > 0))));
    if (given && bends(n)) for (const x of n.kind === 'compound' ? n.children : [n]) for (const id of bind(rig, x, only, box, n, way).ids) if (given[id] !== undefined) hand.add(given[id]);
    const is = (k: number): Uint8Array => Uint8Array.from(rig.bones, (_, i) => +(i === k));
    out.push({ id: n.id, rows: all, on: sole >= 0 ? is(sole) : only, auto: one >= 0 ? is(one) : ties.get(n.id) ?? only, hand, how: own.bind?.how ?? 'weight' });
  };
  for (const l of shown) add(l, wayFrom(rig, shown), []);
  return out;
}

/** The shape of a layer that holds node `id`. */
export function shapeWith(layers: LayerNode[], id: string): string | null {
  const has = (n: VNode): boolean => n.id === id || (('children' in n && Array.isArray(n.children)) && (n.children as VNode[]).some(has));
  for (const l of layers) for (const n of l.children) if (has(n)) return n.id;
  return null;
}
