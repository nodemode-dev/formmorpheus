// Bones in a Vector drawing: every shape bends by itself, its own points moved by the bones that run through it, so an
// arm lifted in front of a body leaves the body as it is. Which bones move a shape is worked out from the drawing at
// rest (tiesOf); painted weights add to that. What cannot bend (text, pictures, live groups) turns as one piece.
import { xfAppearance, transformNode } from '@formai/vector/engine/transform';
import { cornered } from '@formai/vector/engine/corners';
import { bezSub, flattenSub, inflate, isLineSeg, pathBounds, segLength, segments } from '@formai/vector/engine/geometry';
import { gradientGeom } from '@formai/vector/engine/render';
import type { Anchor, Appearance, GroupNode, LayerNode, PathData, PathNode, Rect, StrokeNode, VNode } from '@formai/vector/engine/types';
import { PER, bender, boneTip, holders, reachIn, weigher, type Bender, type Weigher } from './bones';
import { alongInk, cornersOn, halfWidth } from './bone-ground';
import type { Pose, Rig } from './types';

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

interface Kept { by: Weigher; fits: WeakMap<VNode, Fit>; ties: WeakMap<LayerNode[], Map<string, Uint8Array>>; bound: WeakMap<VNode, Bound>; inside: WeakMap<VNode, Inside | null> }
const kept = new WeakMap<Rig, Kept>();

function keptOf(rig: Rig): Kept {
  let k = kept.get(rig);
  if (!k) { k = { by: weigher(rig), fits: new WeakMap(), ties: new WeakMap(), bound: new WeakMap(), inside: new WeakMap() }; kept.set(rig, k); }
  return k;
}

/** Groups that work out their own picture from what they hold: they turn as one piece. */
const LIVE = ['trace', 'livePaint', 'dim', 'intertwine', 'shaper', 'graph', 'graphKey'] as const;
const opens = (n: VNode): n is GroupNode | LayerNode => n.kind === 'layer' || (n.kind === 'group' && !LIVE.some((k) => n[k] !== undefined));
const bends = (n: VNode): boolean => n.kind === 'path' || n.kind === 'stroke' || n.kind === 'compound';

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
  for (const [, f] of all) for (let i = 0; i < nb; i++) if (f.share[i] >= IN && f.mid[i] > best[i]) best[i] = f.mid[i];
  for (const [n, f] of all) {
    const on = new Uint8Array(nb);
    let any = false;
    if (bends(n)) for (let i = 0; i < nb; i++) if (f.share[i] >= IN && f.mid[i] >= MIDDLE && f.mid[i] >= BESIDE * best[i]) { on[i] = 1; any = true; }
    if (!any) {
      const top = f.near.indexOf(Math.max(...f.near)), least = f.area ? 0.3 : 0.15;
      for (let i = 0; i < nb; i++) if (i === top || (bends(n) && f.near[i] >= least)) on[i] = 1;
    }
    out.set(n.id, on);
  }
  k.ties.set(layers, out);
  return out;
}

/** How finely a shape is looked at to tell its limbs apart: cells along its longer side. */
const FINE = 96;

/** Within one shape a bone reaches along the shape, not across its gaps. Null for a line, or a shape of one bone. */
function insideOf(rig: Rig, n: VNode, only: Uint8Array, box: BoxOf): Inside | null {
  let bones = 0;
  for (const v of only) bones += v;
  if (bones < 2 || !fitOf(rig, n, box).area) return null;
  const parts = outline(n, box).filter((p) => p.pts.length >= 6);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const { pts } of parts) for (let i = 0; i < pts.length; i += 2) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]); }
  const s = Math.max(x1 - x0, y1 - y0) / FINE;
  if (!(s > 0)) return null;
  const cols = Math.max(1, Math.ceil((x1 - x0) / s)), rows = Math.max(1, Math.ceil((y1 - y0) / s)), on = new Uint8Array(cols * rows);
  const mark = (x: number, y: number): void => { on[Math.min(rows - 1, Math.floor((y - y0) / s)) * cols + Math.min(cols - 1, Math.floor((x - x0) / s))] = 1; };
  for (let j = 0; j < rows; j++) {
    const y = y0 + (j + 0.5) * s, cross: [number, number][] = [];
    for (const { pts } of parts) for (let i = 0, l = pts.length; i < l; i += 2) {
      const ax = pts[i], ay = pts[i + 1], bx = pts[(i + 2) % l], by = pts[(i + 3) % l];
      if (ay <= y !== by <= y) cross.push([ax + ((y - ay) / (by - ay)) * (bx - ax), by > ay ? 1 : -1]);
    }
    cross.sort((a, b) => a[0] - b[0]);
    for (let i = 0, wind = 0; i + 1 < cross.length; i++) { wind += cross[i][1]; if (wind) for (let c = Math.max(0, Math.ceil((cross[i][0] - x0) / s - 0.5)); c < cols && x0 + (c + 0.5) * s < cross[i + 1][0]; c++) on[j * cols + c] = 1; }
  }
  // the outline too, so that its own points always lie on the shape
  for (const { pts } of parts) for (let i = 0, l = pts.length; i < l; i += 2) {
    const dx = pts[(i + 2) % l] - pts[i], dy = pts[(i + 3) % l] - pts[i + 1], m = Math.ceil((2 * Math.hypot(dx, dy)) / s);
    for (let k = 0; k <= m; k++) mark(pts[i] + (dx * k) / Math.max(1, m), pts[i + 1] + (dy * k) / Math.max(1, m));
  }
  const line = cols + 1, corners = cornersOn(on, cols, rows), nb = rig.bones.length, out = new Float64Array(nb);
  const inside = (x: number, y: number): boolean => { const i = Math.floor((x - x0) / s), j = Math.floor((y - y0) / s); return i >= 0 && j >= 0 && i < cols && j < rows && on[j * cols + i] === 1; };
  const ways = rig.bones.map((b, k) => {
    if (!only[k] && !rig.paint) return null;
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
}

/** A shape is cut into pieces of this share of its bones' length, so that it can bend between them. */
const PIECE = 0.12;
const PIECES = 64;

function pieceOf(rig: Rig, only: Uint8Array): number {
  let n = 0, sum = 0;
  for (let i = 0; i < only.length; i++) if (only[i] || rig.paint) { n++; sum += rig.bones[i].length; }
  return n <= 1 ? Infinity : Math.max(4, (PIECE * sum) / n);
}

/** `whole`: the shape that `n` is a part of. */
function bind(rig: Rig, n: VNode, only: Uint8Array, box: BoxOf, whole: VNode = n): Bound {
  const k = keptOf(rig), have = k.bound.get(n);
  if (have) return have;
  const pts: number[] = [], parts: Bound['parts'] = [], piece = pieceOf(rig, only);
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
      own.forEach((a, i) => { pts.push(...a); smooth.push(!!sub.pts[i].smooth); for (const x of added[i]) { pts.push(...x); smooth.push(true); } });
      parts.push({ n: smooth.length, closed: sub.closed, smooth });
    }
  } else if (n.kind === 'stroke') {
    press = [];
    const src = n.pts, m = Math.floor(src.length / 3);
    for (let i = 0; i < m; i++) {
      const x = src[i * 3], y = src[i * 3 + 1], p = src[i * 3 + 2], last = i === m - 1, j = last ? 0 : i + 1;
      pts.push(x, y); press.push(p);
      if (last && !n.closed) break;
      const dx = src[j * 3] - x, dy = src[j * 3 + 1] - y, cuts = Math.min(PIECES, Math.ceil(Math.hypot(dx, dy) / piece));
      for (let c = 1; c < cuts; c++) { pts.push(x + (dx * c) / cuts, y + (dy * c) / cuts); press.push(p + ((src[j * 3 + 2] - p) * c) / cuts); }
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
  const out: Bound = { at, bi, bw, parts, press, centre, box: b };
  k.bound.set(n, out);
  return out;
}

/** What a bound shape is in a pose. */
function placed(b: Bound, by: Bender): Float64Array {
  const n = b.at.length / 2, out = new Float64Array(n * 2);
  for (let i = 0; i < n; i++) by.place(b.at[i * 2], b.at[i * 2 + 1], b.bi, b.bw, i * PER, out, i * 2);
  return out;
}

/** Gradients and patterns turned with the middle of their shape. One that follows the shape's box is pinned to the box at rest first. */
function painted(ap: Appearance, b: Bound, by: Bender): Appearance {
  if (!ap.items.some((i) => i.paint.type === 'gradient' || i.paint.type === 'pattern')) return ap;
  const items = ap.items.map((i) => (i.paint.type === 'gradient' && !i.paint.gradient.geom && i.paint.gradient.kind !== 'freeform' ? { ...i, paint: { ...i.paint, gradient: { ...i.paint.gradient, geom: gradientGeom(i.paint.gradient, i.kind === 'stroke' ? inflate(b.box, i.width / 2) : b.box) } } } : i));
  return xfAppearance({ ...ap, items }, by.matrix(b.bi, b.bw, b.centre * PER), { strokes: false, patterns: true, gradients: true });
}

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

/** The layers of a drawing as shown at a frame, bent by the bones. `stored` are the same layers as drawn, by which the bones find their shapes. */
export function bendLayers(rig: Rig, stored: LayerNode[], shown: LayerNode[], pose: Pose, box: BoxOf): LayerNode[] {
  const sig = JSON.stringify(pose), was = shownAs.get(shown);
  if (was && was.rig === rig && was.sig === sig) return was.out;
  const ties = tiesOf(rig, stored, box), by = bender(rig, pose), none = new Uint8Array(rig.bones.length).fill(1);
  const bend = (n: VNode, whole: VNode | null): VNode => {
    if (n.hidden) return n;
    const only = ties.get((whole ?? n).id) ?? none;
    let m: VNode;
    if (opens(n)) m = { ...n, children: n.children.map((x) => bend(x, null)) };
    else if (n.kind === 'path') m = pathAt(n, bind(rig, n, only, box, whole ?? n), by);
    else if (n.kind === 'stroke') m = strokeAt(n, bind(rig, n, only, box), by);
    else if (n.kind === 'compound') m = { ...n, ap: painted(n.ap, bind(rig, n, only, box), by), children: n.children.map((x) => bend(x, n) as PathNode) };
    else { const b = bind(rig, n, only, box); return transformNode(n, by.matrix(b.bi, b.bw, b.centre * PER)); }
    return n.mask?.linked ? { ...m, mask: { ...n.mask, art: bend(n.mask.art, null) } } as VNode : m;
  };
  const out = shown.map((l) => bend(l, null) as LayerNode);
  shownAs.set(shown, { rig, sig, out });
  return out;
}

/** The points of every shape in a pose for the weight view: x, y as posed, x, y at rest, and how far bone index `bone` moves it. */
export function weighedPoints(rig: Rig, stored: LayerNode[], shown: LayerNode[], pose: Pose | null, bone: number, box: BoxOf): Float32Array {
  const ties = tiesOf(rig, stored, box), by = bender(rig, pose), out: number[] = [], q = [0, 0], all = new Uint8Array(rig.bones.length).fill(1);
  const add = (n: VNode, whole: VNode | null): void => {
    if (n.hidden) return;
    const only = ties.get((whole ?? n).id) ?? all;
    if (opens(n)) { for (const x of n.children) add(x, null); return; }
    if (n.kind === 'compound') { for (const x of n.children) add(x, n); return; }
    const b = bind(rig, n, only, box, whole ?? n), one = n.kind === 'path' ? 3 : 1, count = bends(n) ? b.centre : b.centre + 1;
    // of a path its anchors, not their handles
    for (let i = one === 3 ? 1 : 0; i < count; i += one) {
      by.place(b.at[i * 2], b.at[i * 2 + 1], b.bi, b.bw, i * PER, q, 0);
      let w = 0;
      for (let s = i * PER; s < (i + 1) * PER; s++) if (b.bi[s] === bone) w += b.bw[s];
      out.push(q[0], q[1], b.at[i * 2], b.at[i * 2 + 1], w);
    }
  };
  for (const l of shown) add(l, null);
  return Float32Array.from(out);
}
