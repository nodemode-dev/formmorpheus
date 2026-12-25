// Point animation of a drawing's paths and brush strokes (Animate Points). A path or stroke node may carry keys in
// ext['formmorpheus.keys']: whole sets of its points at frames counted from the start of its drawing, each with the
// easing to the next key. A path key holds its anchors and handles (`d`); a stroke key holds its samples and their
// ids (`d: { pts, ids }`). Between keys every point moves from one key to the next (stroke samples paired by id when
// both keys carry the same ids); before the first key and after the last the node holds. Every key has the node's
// shape (as many sub-paths and points, or samples). Pure; no DOM.
import type { Anchor, LayerNode, PathData, PathNode, StrokeNode, VNode, WidthPoint } from '@formai/vector/engine/types';
import { firstStroke, withFirstStroke } from '@formai/vector/engine/paint';
import { loopAt, type KeyLoop } from '@formai/vector/motion/keys';
import { mappedLoop } from './key-loops';
import { POINT_KEYS } from './vector-doc';

export type PathEase = 'linear' | 'smooth' | 'hold';

/** A brush stroke's samples (x, y, pressure, three numbers each) and the id of each sample. */
export interface Samples { pts: number[]; ids?: string[] }

/** The points of a node: a path's anchors, or a stroke's samples. */
export type Geom = PathData | Samples;

/** A node that can carry point keys. */
export type KeyedNode = PathNode | StrokeNode;

/** The points of a path or stroke at one frame of its drawing, and, once the Width tool has keyed it, the width
 *  profile of its first stroke there (`null`: no profile, an even line). */
export interface PointKey { frame: number; d: Geom; ease?: PathEase; w?: WidthPoint[] | null; loop?: KeyLoop }

/** The width profile of the node's first stroke (null when it has none, or no stroke). */
export function profileOf(n: VNode): WidthPoint[] | null {
  return n.kind === 'text' || !n.ap ? null : firstStroke(n.ap)?.profile ?? null;
}

/** The node with its first stroke's width profile set (a node with no stroke is unchanged). */
export function withProfile<N extends VNode>(n: N, w: WidthPoint[] | null): N {
  if (n.kind === 'text' || !n.ap || !firstStroke(n.ap) || profileOf(n) === w) return n;
  return { ...n, ap: withFirstStroke(n.ap, { profile: w }) };
}

export const sameProfile = (a: WidthPoint[] | null, b: WidthPoint[] | null): boolean =>
  a === b || (!!a && !!b && a.length === b.length && a.every((p, i) => p.t === b[i].t && p.l === b[i].l && p.r === b[i].r));

const EVEN: WidthPoint[] = [{ t: 0, l: 1, r: 1 }, { t: 1, l: 1, r: 1 }];

/** A profile's two widths at place `t` along the line, between its points, as the library reads it when it draws. */
function widthAt(prof: WidthPoint[], t: number): { l: number; r: number } {
  const p = [...prof].sort((a, b) => a.t - b.t);
  if (!p.length) return { l: 1, r: 1 };
  if (t <= p[0].t) return { l: p[0].l, r: p[0].r };
  for (let i = 0; i < p.length - 1; i++) {
    if (t <= p[i + 1].t) { const u = (t - p[i].t) / Math.max(1e-9, p[i + 1].t - p[i].t); return { l: p[i].l + (p[i + 1].l - p[i].l) * u, r: p[i].r + (p[i + 1].r - p[i].r) * u }; }
  }
  const last = p[p.length - 1];
  return { l: last.l, r: last.r };
}

/** Two profiles mixed: matched point for point when they have as many, otherwise both read at every place either has a
 *  point (no profile is an even line), so a width grows out of a plain line smoothly. */
function mixProfile(a: WidthPoint[] | null, b: WidthPoint[] | null, t: number): WidthPoint[] | null {
  if (!a && !b) return null;
  const m = (x: number, y: number): number => x + (y - x) * t;
  if (a && b && a.length === b.length) return a.map((p, i) => ({ t: m(p.t, b[i].t), l: m(p.l, b[i].l), r: m(p.r, b[i].r) }));
  const A = a ?? EVEN, B = b ?? EVEN, at = [...new Set([...A, ...B].map((p) => p.t))].sort((x, y) => x - y);
  return at.map((s) => { const p = widthAt(A, s), q = widthAt(B, s); return { t: s, l: m(p.l, q.l), r: m(p.r, q.r) }; });
}

export function keysOf(n: VNode | null | undefined): PointKey[] {
  const raw = n?.ext?.[POINT_KEYS];
  return Array.isArray(raw) ? (raw as PointKey[]) : [];
}

export const isKeyable = (n: VNode | null | undefined): n is KeyedNode => !!n && (n.kind === 'path' || n.kind === 'stroke');

export const isAnimated = (n: VNode | null | undefined): n is KeyedNode => isKeyable(n) && keysOf(n).length > 0;

const isPathData = (g: Geom): g is PathData => Array.isArray(g);

/** The node's own points. */
export function geomOf(n: KeyedNode): Geom {
  return n.kind === 'path' ? n.d : n.ids ? { pts: n.pts, ids: n.ids } : { pts: n.pts };
}

/** Whether `g` is the node's own points (the same arrays, not a copy). */
export function isOwnGeom(n: KeyedNode, g: Geom): boolean {
  if (n.kind === 'path') return g === n.d;
  return !isPathData(g) && g.pts === n.pts && (g.ids ?? undefined) === (n.ids ?? undefined);
}

/** The node with points `g` (a stroke with samples that carry no ids loses its old ids). */
export function withGeom<N extends KeyedNode>(n: N, g: Geom): N {
  if (n.kind === 'path') return (isPathData(g) ? { ...n, d: g } : n) as N;
  if (isPathData(g)) return n;
  const { ids: _i, ...rest } = n as StrokeNode;
  return (g.ids ? { ...rest, pts: g.pts, ids: g.ids } : { ...rest, pts: g.pts }) as N;
}

export function sortedKeys(n: VNode): PointKey[] {
  return keysOf(n).slice().sort((a, b) => a.frame - b.frame);
}

const ease = (kind: PathEase | undefined, t: number): number => (kind === 'hold' ? 0 : kind === 'smooth' ? t * t * (3 - 2 * t) : t);

const samePathShape = (a: PathData, b: PathData): boolean => a.length === b.length && a.every((sp, i) => sp.pts.length === b[i].pts.length);

/** Whether two sets of points pair up: as many sub-paths and points, or as many samples. */
export function sameShape(a: Geom, b: Geom): boolean {
  if (isPathData(a) || isPathData(b)) return isPathData(a) && isPathData(b) && samePathShape(a, b);
  return a.pts.length === b.pts.length;
}

function mixAnchor(a: Anchor, b: Anchor, t: number): Anchor {
  const m = (x: number, y: number): number => x + (y - x) * t;
  const out: Anchor = { x: m(a.x, b.x), y: m(a.y, b.y), ix: m(a.ix, b.ix), iy: m(a.iy, b.iy), ox: m(a.ox, b.ox), oy: m(a.oy, b.oy) };
  const smooth = t < 0.5 ? a.smooth : b.smooth;
  if (smooth !== undefined) out.smooth = smooth;
  if (a.id !== undefined) out.id = a.id;
  return out;
}

export function mixPath(a: PathData, b: PathData, t: number): PathData {
  if (!samePathShape(a, b)) return t < 0.5 ? a : b;
  return a.map((sp, i) => ({ closed: sp.closed, pts: sp.pts.map((p, k) => mixAnchor(p, b[i].pts[k], t)) }));
}

/** Where each sample of `a` is in `b`: by id when both carry the same ids, otherwise by place. */
function pairing(a: Samples, b: Samples): number[] {
  const n = a.pts.length / 3, by = Array.from({ length: n }, (_, i) => i);
  if (!a.ids || !b.ids || a.ids.length !== n || b.ids.length !== n) return by;
  const at = new Map(b.ids.map((id, i) => [id, i] as const));
  const out = a.ids.map((id) => at.get(id) ?? -1);
  return out.every((j) => j >= 0) && new Set(out).size === n ? out : by;
}

export function mixSamples(a: Samples, b: Samples, t: number): Samples {
  if (a.pts.length !== b.pts.length) return t < 0.5 ? a : b;
  const to = pairing(a, b), pts = new Array<number>(a.pts.length);
  for (let i = 0; i < to.length; i++) for (let c = 0; c < 3; c++) pts[i * 3 + c] = a.pts[i * 3 + c] + (b.pts[to[i] * 3 + c] - a.pts[i * 3 + c]) * t;
  return a.ids ? { pts, ids: a.ids } : { pts };
}

const mixGeom = (a: Geom, b: Geom, t: number): Geom =>
  isPathData(a) && isPathData(b) ? mixPath(a, b, t) : !isPathData(a) && !isPathData(b) ? mixSamples(a, b, t) : t < 0.5 ? a : b;

/** `g` moved on by `passes` times the way from `a` to `b`: where an additive loop has brought every point. */
function movedOn(g: Geom, a: Geom, b: Geom, passes: number): Geom {
  if (!sameShape(a, b) || !sameShape(g, a)) return g;
  const A = pointList(a), B = pointList(b), G = pointList(g), to = isPathData(a) || isPathData(b) ? null : pairing(a, b);
  let i = 0;
  // a stroke's pressure repeats: only its places move on
  return withPointValues(g, () => { const p = i++; return G[p].map((v, c) => (to && c === 2 ? v : v + passes * (B[to ? to[p] : p][c] - A[p][c]))); });
}

/** The points of a path or stroke at drawing frame `frame` (its own when it has no keys, or `frame` is below 0). */
export function geomAt(n: KeyedNode, frame: number): Geom {
  const keys = keysOf(n);
  if (!keys.length || frame < 0) return geomOf(n);
  const ks = keys.length > 1 ? sortedKeys(n) : keys;
  const at = loopAt(ks, frame);
  if (at) { const g = geomAt(n, at.frame); return at.passes ? movedOn(g, geomAt(n, at.start), geomAt(n, at.end), at.passes) : g; }
  if (frame <= ks[0].frame) return ks[0].d;
  const last = ks[ks.length - 1];
  if (frame >= last.frame) return last.d;
  let k = 0;
  while (k < ks.length - 2 && ks[k + 1].frame <= frame) k++;
  const a = ks[k], b = ks[k + 1];
  if (!sameShape(a.d, b.d)) return a.d;
  const t = ease(a.ease, (frame - a.frame) / Math.max(1, b.frame - a.frame));
  return t <= 0 ? a.d : mixGeom(a.d, b.d, t);
}

/** The width profile at drawing frame `frame`, or undefined when no key carries one (the node's own stands). */
export function profileAt(n: KeyedNode, frame: number): WidthPoint[] | null | undefined {
  const keys = keysOf(n);
  if (!keys.some((k) => k.w !== undefined) || frame < 0) return undefined;
  const ks = sortedKeys(n), own = profileOf(n), w = (k: PointKey): WidthPoint[] | null => (k.w === undefined ? own : k.w);
  const at = loopAt(ks, frame);
  if (at) return profileAt(n, at.frame);
  if (frame <= ks[0].frame) return w(ks[0]);
  const last = ks[ks.length - 1];
  if (frame >= last.frame) return w(last);
  let k = 0;
  while (k < ks.length - 2 && ks[k + 1].frame <= frame) k++;
  const a = ks[k], b = ks[k + 1];
  const t = ease(a.ease, (frame - a.frame) / Math.max(1, b.frame - a.frame));
  return t <= 0 ? w(a) : mixProfile(w(a), w(b), t);
}

export function keyAt(n: VNode, frame: number): PointKey | null {
  return keysOf(n).find((k) => k.frame === frame) ?? null;
}

/** The node with these keys, its own points equal to the first key's, so anything reading `d` sees where it starts. */
function settle<N extends KeyedNode>(n: N, keys: PointKey[]): N {
  const { [POINT_KEYS]: _k, ...rest } = n.ext ?? {};
  if (!keys.length) return { ...n, ext: Object.keys(rest).length ? rest : undefined };
  const ks = keys.slice().sort((a, b) => a.frame - b.frame);
  const out = withGeom({ ...n, ext: { ...rest, [POINT_KEYS]: ks } }, ks[0].d);
  return ks[0].w === undefined ? out : withProfile(out, ks[0].w);
}

/** A key at `frame`. `w` keys the width profile too; the other keys then carry the profile they show, so they hold it. */
export function setKey<N extends KeyedNode>(n: N, frame: number, d: Geom, kind?: PathEase, w?: WidthPoint[] | null): N {
  const f = Math.max(0, Math.round(frame));
  const old = keyAt(n, f);
  const e = kind ?? old?.ease, prof = w !== undefined ? w : old?.w;
  const key: PointKey = { frame: f, d, ...(e && e !== 'linear' ? { ease: e } : {}), ...(prof !== undefined ? { w: prof } : {}), ...(old?.loop ? { loop: old.loop } : {}) };
  const own = profileOf(n);
  const rest = keysOf(n).filter((k) => k.frame !== f).map((k) => (w !== undefined && k.w === undefined ? { ...k, w: own } : k));
  return settle(n, [...rest, key]);
}

/** The key at `frame` taken out; with one key left the node stops being animated and keeps that key's points. */
export function removeKey<N extends KeyedNode>(n: N, frame: number): N {
  const all = keysOf(n), left = all.filter((k) => k.frame !== frame);
  if (left.length === all.length) return n;
  if (left.length <= 1) { const s = settle(n, []); return left[0] ? withGeom(s, left[0].d) : s; }
  return settle(n, left);
}

export function moveKey<N extends KeyedNode>(n: N, from: number, to: number): N {
  const k = keyAt(n, from), t = Math.max(0, Math.round(to));
  if (!k || t === from || keyAt(n, t)) return n;
  return settle(n, [...keysOf(n).filter((x) => x.frame !== from), { ...k, frame: t }]);
}

/** Keys moved at once; null when two would meet or one lands on a key left in place. */
export function remapKeys<N extends KeyedNode>(n: N, map: ReadonlyMap<number, number>): N | null {
  const out = keysOf(n).map((k) => (map.has(k.frame) ? { ...k, frame: Math.max(0, Math.round(map.get(k.frame) as number)) } : k));
  if (new Set(out.map((k) => k.frame)).size !== out.length) return null;
  return settle(n, out);
}

/** Every key at the frame `f` gives for it, its loop with it; of two that meet the later one stays. */
export function stretchKeys<N extends KeyedNode>(n: N, f: (frame: number) => number): N {
  const out = new Map<number, PointKey>();
  for (const k of sortedKeys(n)) out.set(f(k.frame), { ...k, frame: f(k.frame), ...(k.loop ? { loop: mappedLoop(k, f) } : {}) });
  return settle(n, [...out.values()]);
}

export function setKeyEase<N extends KeyedNode>(n: N, frame: number, kind: PathEase): N {
  if (!keyAt(n, frame)) return n;
  return settle(n, keysOf(n).map((k) => {
    if (k.frame !== frame) return k;
    const { ease: _e, ...rest } = k;
    return kind === 'linear' ? rest : { ...rest, ease: kind };
  }));
}

/** The key at `frame` with a loop, or without one. */
export function setKeyLoop<N extends KeyedNode>(n: N, frame: number, loop: KeyLoop | null): N {
  if (!keyAt(n, frame)) return n;
  return settle(n, keysOf(n).map((k) => { if (k.frame !== frame) return k; const { loop: _l, ...rest } = k; return loop ? { ...rest, loop } : rest; }));
}

/**
 * A path or stroke edited at drawing frame `frame` to have points `d`. An animated node gets a key there. A node not
 * yet animated gets its first two keys (its points at frame 0 and the new ones at `frame`) when `animate` is on and
 * the frame is past the drawing's first; otherwise its own points change. An edit that changes the shape (points or
 * samples added or taken out) drops the keys, as the points no longer pair up. `w`, when given, is the first stroke's
 * new width profile (the Width tool), keyed with the points in the same way.
 */
export function writePoints<N extends KeyedNode>(n: N, d: Geom, frame: number, animate: boolean, before: Geom = geomAt(n, frame), w?: WidthPoint[] | null): N {
  const keyed = keysOf(n).length > 0;
  const plain = (m: N): N => (w === undefined ? m : withProfile(m, w));
  if (!sameShape(d, before)) return plain(withGeom(keyed ? settle(n, []) : n, d));
  if (keyed && frame >= 0) return setKey(n, frame, d, undefined, w);
  if (animate && frame > 0) {
    // a stroke's first key takes the ids its samples were given for this edit, so both keys pair up by id
    const own = geomOf(n);
    const first = !isPathData(own) && !own.ids && !isPathData(d) && d.ids && d.pts.length === own.pts.length ? { ...own, ids: d.ids } : own;
    const wk = (x: WidthPoint[] | null): { w?: WidthPoint[] | null } => (w === undefined ? {} : { w: x });
    return settle({ ...n }, [{ frame: 0, d: first, ...wk(profileOf(n)) }, { frame, d, ...wk(w ?? null) }]);
  }
  return plain(withGeom(n, d));
}

/** The node with exactly these keys (none: not animated), its own points the first key's. */
export const withKeys = <N extends KeyedNode>(n: N, keys: PointKey[]): N => settle(n, keys);

/** The ids of the points in order: a path's anchors, a stroke's samples (undefined where a point has none). */
export const pointIdsOf = (g: Geom): Array<string | undefined> => (isPathData(g) ? g.flatMap((sp) => sp.pts.map((p) => p.id)) : g.ids ?? []);

/** Each point's numbers by id: an anchor's x, y and both handles, a sample's x, y and pressure. `ids`, in order, name
 *  the points of a key written without ids. */
export function pointValues(g: Geom, ids?: ReadonlyArray<string | undefined>): Map<string, number[]> {
  const out = new Map<string, number[]>();
  if (isPathData(g)) {
    let i = 0;
    for (const sp of g) for (const p of sp.pts) { const id = p.id ?? ids?.[i]; if (id) out.set(id, [p.x, p.y, p.ix, p.iy, p.ox, p.oy]); i++; }
    return out;
  }
  for (let i = 0; i < g.pts.length / 3; i++) { const id = g.ids?.[i] ?? ids?.[i]; if (id) out.set(id, [g.pts[i * 3], g.pts[i * 3 + 1], g.pts[i * 3 + 2]]); }
  return out;
}

/** Each point's numbers in order (as `pointValues` gives them). */
export function pointList(g: Geom): number[][] {
  if (isPathData(g)) return g.flatMap((sp) => sp.pts.map((p) => [p.x, p.y, p.ix, p.iy, p.ox, p.oy]));
  return Array.from({ length: g.pts.length / 3 }, (_, i) => [g.pts[i * 3], g.pts[i * 3 + 1], g.pts[i * 3 + 2]]);
}

/** `g` with the numbers of each point `get` gives (asked by id, in order); a point it has none for keeps its own. */
export function withPointValues(g: Geom, get: (id: string | undefined) => number[] | null): Geom {
  if (isPathData(g)) {
    return g.map((sp) => ({ ...sp, pts: sp.pts.map((p) => { const v = get(p.id); return v && v.length === 6 ? { ...p, x: v[0], y: v[1], ix: v[2], iy: v[3], ox: v[4], oy: v[5] } : p; }) }));
  }
  const pts = g.pts.slice();
  for (let i = 0; i < pts.length / 3; i++) { const v = get(g.ids?.[i]); if (v && v.length === 3) { pts[i * 3] = v[0]; pts[i * 3 + 1] = v[1]; pts[i * 3 + 2] = v[2]; } }
  return g.ids ? { pts, ids: g.ids } : { pts };
}

/** Every key frame of every path and stroke of a drawing, in order, once each. */
export function keyFrames(nodes: VNode[]): number[] {
  const s = new Set<number>();
  for (const n of nodes) for (const k of keysOf(n)) s.add(k.frame);
  return [...s].sort((a, b) => a - b);
}

const posed = new WeakMap<LayerNode[], { frame: number; out: LayerNode[] }>();

/** The layers with every animated path and stroke posed at drawing frame `frame`; untouched nodes keep their identity. */
export function poseLayers(layers: LayerNode[], frame: number): LayerNode[] {
  const hit = posed.get(layers);
  if (hit && hit.frame === frame) return hit.out;
  const walk = (list: VNode[]): VNode[] => {
    let changed = false;
    const next = list.map((n) => {
      let m: VNode = n;
      if (isAnimated(n)) {
        const g = geomAt(n, frame), w = profileAt(n, frame);
        if (!isOwnGeom(n, g)) m = withGeom(n, g);
        if (w !== undefined && !sameProfile(w, profileOf(m))) m = withProfile(m, w);
      }
      else if ('children' in n && Array.isArray(n.children)) { const kids = walk(n.children as VNode[]); if (kids !== n.children) m = { ...n, children: kids } as VNode; }
      if (m !== n) changed = true;
      return m;
    });
    return changed ? next : list;
  };
  const out = walk(layers) as LayerNode[];
  posed.set(layers, { frame, out });
  return out;
}
