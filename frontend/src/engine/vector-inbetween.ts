// In-betweens of a Vector block on formvector nodes. An in-between is worked out from the drawing before and the
// drawing after, layer by layer: each brush stroke is matched to the nearest like stroke of the other drawing, both
// are resampled to the same number of samples along their length, lined up (direction, and the start of a closed
// ring) and blended; paths with the same points blend point by point, filled areas of a different make blend as
// resampled rings. Anything without a partner fades out or in. Colors, widths and opacity blend too. Pure; no DOM.
import { rgb, toRgb } from '@formai/vector/engine/paint';
import type { Anchor, Appearance, Color, LayerNode, Paint, PathData, PathNode, StrokeNode, VNode } from '@formai/vector/engine/types';
import { makeStroke, vstrokeOf, type VStroke } from '@formai/vector/extras/vbrush/node';
import { uid } from './model';
import { POINT_KEYS, type VecDrawing, type VectorDoc } from './vector-doc';
import { mixPath } from './vector-keys';

export type TweenEase = 'linear' | 'in' | 'out' | 'inout';

export function easeT(t: number, e: TweenEase): number {
  if (e === 'in') return t * t;
  if (e === 'out') return 1 - (1 - t) * (1 - t);
  if (e === 'inout') return t * t * (3 - 2 * t);
  return t;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

function mixColor(a: Color, b: Color, t: number): Color {
  const x = toRgb(a), y = toRgb(b);
  return rgb(Math.round(lerp(x.r, y.r, t)), Math.round(lerp(x.g, y.g, t)), Math.round(lerp(x.b, y.b, t)));
}

function mixPaint(a: Paint, b: Paint, t: number): Paint {
  if (a.type === 'color' && b.type === 'color') return { ...(t < 0.5 ? a : b), color: mixColor(a.color, b.color, t) };
  return t < 0.5 ? a : b;
}

/** The appearance between two: items paired by place and kind, colors, widths and opacity blended. */
function mixAppearance(a: Appearance, b: Appearance, t: number): Appearance {
  if (a.items.length !== b.items.length || a.items.some((x, i) => x.kind !== b.items[i].kind)) return t < 0.5 ? a : b;
  return {
    ...a,
    items: a.items.map((x, i) => {
      const y = b.items[i];
      const base = { ...x, paint: mixPaint(x.paint, y.paint, t), opacity: lerp(x.opacity, y.opacity, t) };
      return x.kind === 'stroke' && y.kind === 'stroke' ? { ...base, width: lerp(x.width, y.width, t) } : base;
    }) as Appearance['items'],
  };
}

function resample(pts: number[], k: number, n: number, closed: boolean): number[] {
  const m = Math.floor(pts.length / k);
  if (m === 0) return [];
  const src = closed && m > 1 ? pts.concat(pts.slice(0, k)) : pts;
  const cnt = Math.floor(src.length / k);
  const acc = [0];
  for (let i = 1; i < cnt; i++) acc.push(acc[i - 1] + Math.hypot(src[i * k] - src[(i - 1) * k], src[i * k + 1] - src[(i - 1) * k + 1]));
  const total = acc[cnt - 1];
  const out: number[] = [];
  let j = 0;
  for (let s = 0; s < n; s++) {
    const want = total * (closed ? s / n : n === 1 ? 0 : s / (n - 1));
    while (j < cnt - 2 && acc[j + 1] < want) j++;
    const seg = cnt > 1 ? acc[j + 1] - acc[j] : 0;
    const u = seg > 0 ? Math.max(0, Math.min(1, (want - acc[j]) / seg)) : 0;
    const b = Math.min(j + 1, cnt - 1);
    for (let q = 0; q < k; q++) out.push(lerp(src[j * k + q], src[b * k + q], u));
  }
  return out;
}

function reversed(pts: number[], k: number): number[] {
  const out: number[] = [];
  for (let i = pts.length / k - 1; i >= 0; i--) for (let q = 0; q < k; q++) out.push(pts[i * k + q]);
  return out;
}

const rotated = (pts: number[], k: number, by: number): number[] => (by ? pts.slice(by * k).concat(pts.slice(0, by * k)) : pts);

function cost(a: number[], b: number[], k: number): number {
  let c = 0;
  for (let i = 0; i < a.length; i += k) c += (a[i] - b[i]) ** 2 + (a[i + 1] - b[i + 1]) ** 2;
  return c;
}

function align(a: number[], b: number[], k: number, closed: boolean): { pts: number[]; flipped: boolean } {
  const n = a.length / k;
  let best = { pts: b, flipped: false, c: Infinity };
  [b, reversed(b, k)].forEach((t, w) => {
    const step = closed ? Math.max(1, Math.floor(n / 64)) : n;
    for (let r = 0; r < n; r += step) {
      const p = closed ? rotated(t, k, r) : t;
      const c = cost(a, p, k);
      if (c < best.c) best = { pts: p, flipped: w === 1, c };
      if (!closed) break;
    }
  });
  return { pts: best.pts, flipped: best.flipped };
}

function lineLength(pts: number[], k: number): number {
  let l = 0;
  for (let i = k; i < pts.length; i += k) l += Math.hypot(pts[i] - pts[i - k], pts[i + 1] - pts[i - k + 1]);
  return l;
}

function centre(pts: number[], k: number): [number, number] {
  let x = 0, y = 0;
  const n = pts.length / k;
  for (let i = 0; i < pts.length; i += k) { x += pts[i]; y += pts[i + 1]; }
  return n ? [x / n, y / n] : [0, 0];
}

const sampleCount = (la: number, lb: number): number => Math.max(8, Math.min(256, Math.round(Math.max(la, lb) / 4)));

function tweenStroke(a: StrokeNode, ga: VStroke, b: StrokeNode, gb: VStroke, t: number): VNode {
  const closed = !!ga.closed && !!gb.closed;
  const n = sampleCount(lineLength(ga.pts, 3), lineLength(gb.pts, 3));
  const ra = resample(ga.pts, 3, n, closed);
  const al = align(ra, resample(gb.pts, 3, n, closed), 3, closed);
  const pts = ra.map((v, i) => lerp(v, al.pts[i], t));
  const ta = ga.taper ?? [0, 0], tb0 = gb.taper ?? [0, 0];
  const tb: [number, number] = al.flipped ? [tb0[1], tb0[0]] : tb0;
  const taper: [number, number] = [lerp(ta[0], tb[0], t), lerp(ta[1], tb[1], t)];
  const g: VStroke = { pts, size: lerp(ga.size, gb.size, t), thin: lerp(ga.thin ?? 0.85, gb.thin ?? 0.85, t), ...(taper[0] > 0 || taper[1] > 0 ? { taper } : {}), ...(closed ? { closed: true } : {}), ...(ga.bstyle ? { bstyle: ga.bstyle } : {}) };
  const { kind: _k, pts: _p, size: _s, thin: _t, taper: _tp, closed: _c, bstyle: _b, ids: _i, ...base } = a;
  // the in-between's samples are new, so the point keys of `a` (which pair with a's samples) do not come along
  const { [POINT_KEYS]: _keys, ...ext } = a.ext ?? {};
  return makeStroke(g, { ...base, ext: Object.keys(ext).length ? ext : undefined, id: uid('vn'), opacity: lerp(a.opacity, b.opacity, t), ap: mixAppearance(a.ap, b.ap, t), guide: a.guide && b.guide ? true : undefined });
}

type Ring = Array<[number, number]>;

function flattenSub(pts: Anchor[], closed: boolean): Ring {
  const out: Ring = [];
  const n = pts.length;
  if (!n) return out;
  out.push([pts[0].x, pts[0].y]);
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const straight = a.ox === a.x && a.oy === a.y && b.ix === b.x && b.iy === b.y;
    const steps = straight ? 1 : 12;
    for (let s = 1; s <= steps; s++) {
      const u = s / steps, v = 1 - u;
      out.push([v * v * v * a.x + 3 * v * v * u * a.ox + 3 * v * u * u * b.ix + u * u * u * b.x, v * v * v * a.y + 3 * v * v * u * a.oy + 3 * v * u * u * b.iy + u * u * u * b.y]);
    }
  }
  if (closed && out.length > 1) out.pop();
  return out;
}

function signedArea(r: Ring): number {
  let s = 0;
  for (let i = 0; i < r.length; i++) { const [x0, y0] = r[i], [x1, y1] = r[(i + 1) % r.length]; s += x0 * y1 - x1 * y0; }
  return s / 2;
}

const flat = (r: Ring): number[] => r.flatMap(([x, y]) => [x, y]);

function ringsOf(d: PathData): Ring[] {
  return d.map((sp) => flattenSub(sp.pts, true)).filter((r) => r.length >= 3).sort((x, y) => Math.abs(signedArea(y)) - Math.abs(signedArea(x)));
}

const corner = (x: number, y: number): Anchor => ({ x, y, ix: x, iy: y, ox: x, oy: y });

/** An area between two whose points do not pair up, as resampled rings; null when they hold a different number of rings. */
function tweenArea(a: PathNode, b: PathNode, t: number): PathData | null {
  const ra = ringsOf(a.d), rb = ringsOf(b.d);
  if (!ra.length || ra.length !== rb.length) return null;
  return ra.map((ringA, k) => {
    let ringB = rb[k];
    if (Math.sign(signedArea(ringA)) !== Math.sign(signedArea(ringB))) ringB = ringB.slice().reverse();
    const n = sampleCount(lineLength(flat(ringA).concat(flat(ringA).slice(0, 2)), 2), lineLength(flat(ringB).concat(flat(ringB).slice(0, 2)), 2));
    const sa = resample(flat(ringA), 2, n, true), sb = resample(flat(ringB), 2, n, true);
    let best = sb, bc = Infinity;
    for (let r = 0; r < n; r += Math.max(1, Math.floor(n / 96))) { const p = rotated(sb, 2, r); const c = cost(sa, p, 2); if (c < bc) { bc = c; best = p; } }
    const pts: Anchor[] = [];
    for (let i = 0; i < sa.length; i += 2) pts.push(corner(lerp(sa[i], best[i], t), lerp(sa[i + 1], best[i + 1], t)));
    return { closed: true, pts };
  });
}

const sameShape = (a: PathData, b: PathData): boolean => a.length === b.length && a.every((sp, i) => sp.pts.length === b[i].pts.length && sp.closed === b[i].closed);

function tweenPath(a: PathNode, b: PathNode, t: number): VNode | null {
  const d = sameShape(a.d, b.d) && a.d.length ? mixPath(a.d, b.d, t) : a.d.every((sp) => sp.closed) && b.d.every((sp) => sp.closed) ? tweenArea(a, b, t) : null;
  if (!d) return null;
  const { [POINT_KEYS]: _k, ...ext } = a.ext ?? {};
  return { ...a, id: uid('vn'), d, opacity: lerp(a.opacity, b.opacity, t), ap: mixAppearance(a.ap, b.ap, t), ext: Object.keys(ext).length ? ext : undefined };
}

interface Item { node: VNode; g: VStroke | null; c: [number, number]; l: number; closed: boolean }

function itemOf(n: VNode): Item | null {
  const g = vstrokeOf(n);
  if (g) return { node: n, g, c: centre(g.pts, 3), l: lineLength(g.pts, 3), closed: !!g.closed };
  if (n.kind !== 'path') return null;
  const pts = n.d.flatMap((sp) => sp.pts.flatMap((p) => [p.x, p.y]));
  return { node: n, g: null, c: centre(pts, 2), l: pts.length * 10, closed: n.d.every((sp) => sp.closed) };
}

function pairUp(as: Item[], bs: Item[], c: (a: Item, b: Item, i: number, j: number) => number): Array<[number, number]> {
  const all: Array<[number, number, number]> = [];
  as.forEach((a, i) => bs.forEach((b, j) => { if (!!a.g === !!b.g) all.push([c(a, b, i, j), i, j]); }));
  all.sort((x, y) => x[0] - y[0]);
  const ua = new Set<number>(), ub = new Set<number>(), out: Array<[number, number]> = [];
  for (const [, i, j] of all) { if (ua.has(i) || ub.has(j)) continue; ua.add(i); ub.add(j); out.push([i, j]); }
  return out.sort((x, y) => x[0] - y[0]);
}

const middle = (ks: Item[]): [number, number] => (ks.length ? [ks.reduce((s, k) => s + k.c[0], 0) / ks.length, ks.reduce((s, k) => s + k.c[1], 0) / ks.length] : [0, 0]);

const faded = (n: VNode, w: number): VNode => ({ ...n, id: uid('vn'), opacity: n.opacity * w } as VNode);

/** The items of one layer between a and b at t; anything that is not a path (a group, an image) holds as it is in a. */
function blendItems(as: VNode[], bs: VNode[], t: number): VNode[] {
  const ia = as.map(itemOf), ib = bs.map(itemOf);
  const ka = ia.filter((x): x is Item => !!x), kb = ib.filter((x): x is Item => !!x);
  const ma = middle(ka), mb = middle(kb);
  const scale = Math.max(1, ...ka.map((k) => k.l), ...kb.map((k) => k.l));
  const pairs = pairUp(ka, kb, (x, y, i, j) => {
    const dx = (x.c[0] - ma[0]) - (y.c[0] - mb[0]), dy = (x.c[1] - ma[1]) - (y.c[1] - mb[1]);
    const order = Math.abs(i / Math.max(1, ka.length) - j / Math.max(1, kb.length));
    return Math.hypot(dx, dy) + 0.5 * Math.abs(x.l - y.l) + (x.closed !== y.closed ? 2 * scale : 0) + 0.25 * scale * order;
  });
  const usedA = new Set<number>(), usedB = new Set<number>(), out: Array<{ at: number; node: VNode }> = [];
  for (const [i, j] of pairs) {
    const x = ka[i], y = kb[j];
    const m = x.g && y.g ? tweenStroke(x.node as StrokeNode, x.g, y.node as StrokeNode, y.g, t) : tweenPath(x.node as PathNode, y.node as PathNode, t);
    if (!m) continue;
    usedA.add(i); usedB.add(j);
    out.push({ at: as.indexOf(x.node), node: m });
  }
  ka.forEach((x, i) => { if (!usedA.has(i) && t < 1) out.push({ at: as.indexOf(x.node), node: faded(x.node, 1 - t) }); });
  kb.forEach((y, j) => { if (!usedB.has(j) && t > 0) out.push({ at: as.length + bs.indexOf(y.node), node: faded(y.node, t) }); });
  as.forEach((n, k) => { if (!ia[k]) out.push({ at: k, node: { ...n, id: uid('vn') } as VNode }); });
  return out.sort((x, y) => x.at - y.at).map((x) => x.node);
}

function blendLayers(a: LayerNode[], b: LayerNode[], t: number): LayerNode[] {
  return a.map((la) => {
    const lb = b.find((x) => x.id === la.id);
    const subA = la.children.filter((c): c is LayerNode => c.kind === 'layer');
    const itemsA = la.children.filter((c) => c.kind !== 'layer');
    const itemsB = lb ? lb.children.filter((c) => c.kind !== 'layer') : [];
    const subB = lb ? lb.children.filter((c): c is LayerNode => c.kind === 'layer') : [];
    return { ...la, children: [...blendItems(itemsA, itemsB, t), ...blendLayers(subA, subB, t)] };
  });
}

/** The drawing between a and b at t (0 is a, 1 is b), holding `hold` frames. */
export function tweenDrawing(a: VecDrawing, b: VecDrawing, t: number, hold: number): VecDrawing {
  return { id: uid('vf'), hold, layers: blendLayers(a.layers, b.layers, t) };
}

/**
 * `count` in-betweens put after drawing i, blending towards drawing i + 1 with the easing. When drawing i holds long
 * enough, its frames are shared out among it and the in-betweens so the timing stays; otherwise each in-between holds
 * one frame and the drawings after move along. Null when there is no next drawing.
 */
export function insertInbetweens(doc: VectorDoc, i: number, count: number, ease: TweenEase): VectorDoc | null {
  const a = doc.frames[i], b = doc.frames[i + 1];
  if (!a || !b || count < 1) return null;
  const parts = count + 1;
  const holds = a.hold >= parts
    ? Array.from({ length: parts }, (_, k) => Math.floor(a.hold / parts) + (k < a.hold % parts ? 1 : 0))
    : [a.hold, ...Array.from({ length: count }, () => 1)];
  const mids = Array.from({ length: count }, (_, k) => tweenDrawing(a, b, easeT((k + 1) / parts, ease), holds[k + 1]));
  const frames = doc.frames.slice();
  frames.splice(i, 1, { ...a, hold: holds[0] }, ...mids);
  return { ...doc, frames };
}
