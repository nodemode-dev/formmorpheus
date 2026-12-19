// Point animation of a drawing's paths (Animate Points). A path node may carry keys in ext['formmorpheus.keys']:
// whole sets of its points at frames counted from the start of its drawing, each with the easing to the next key.
// Between keys every point and handle moves from one key to the next; before the first key and after the last the
// path holds. Every key has the path's shape (as many sub-paths and points). Pure; no DOM.
import type { Anchor, LayerNode, PathData, PathNode, VNode } from '@formai/vector/engine/types';
import { POINT_KEYS } from './vector-doc';

export type PathEase = 'linear' | 'smooth' | 'hold';

/** The points of a path at one frame of its drawing. */
export interface PointKey { frame: number; d: PathData; ease?: PathEase }

export function keysOf(n: VNode | null | undefined): PointKey[] {
  const raw = n?.ext?.[POINT_KEYS];
  return Array.isArray(raw) ? (raw as PointKey[]) : [];
}

export const isAnimated = (n: VNode | null | undefined): n is PathNode => !!n && n.kind === 'path' && keysOf(n).length > 0;

export function sortedKeys(n: VNode): PointKey[] {
  return keysOf(n).slice().sort((a, b) => a.frame - b.frame);
}

const ease = (kind: PathEase | undefined, t: number): number => (kind === 'hold' ? 0 : kind === 'smooth' ? t * t * (3 - 2 * t) : t);

const sameShape = (a: PathData, b: PathData): boolean => a.length === b.length && a.every((sp, i) => sp.pts.length === b[i].pts.length);

function mixAnchor(a: Anchor, b: Anchor, t: number): Anchor {
  const m = (x: number, y: number): number => x + (y - x) * t;
  const out: Anchor = { x: m(a.x, b.x), y: m(a.y, b.y), ix: m(a.ix, b.ix), iy: m(a.iy, b.iy), ox: m(a.ox, b.ox), oy: m(a.oy, b.oy) };
  const smooth = t < 0.5 ? a.smooth : b.smooth;
  if (smooth !== undefined) out.smooth = smooth;
  return out;
}

export function mixPath(a: PathData, b: PathData, t: number): PathData {
  if (!sameShape(a, b)) return t < 0.5 ? a : b;
  return a.map((sp, i) => ({ closed: sp.closed, pts: sp.pts.map((p, k) => mixAnchor(p, b[i].pts[k], t)) }));
}

/** The points of a path at drawing frame `frame` (its own when it has no keys, or `frame` is below 0). */
export function pathAt(n: PathNode, frame: number): PathData {
  const keys = keysOf(n);
  if (!keys.length || frame < 0) return n.d;
  const ks = keys.length > 1 ? sortedKeys(n) : keys;
  if (frame <= ks[0].frame) return ks[0].d;
  const last = ks[ks.length - 1];
  if (frame >= last.frame) return last.d;
  let k = 0;
  while (k < ks.length - 2 && ks[k + 1].frame <= frame) k++;
  const a = ks[k], b = ks[k + 1];
  if (!sameShape(a.d, b.d)) return a.d;
  const t = ease(a.ease, (frame - a.frame) / Math.max(1, b.frame - a.frame));
  return t <= 0 ? a.d : mixPath(a.d, b.d, t);
}

export function keyAt(n: VNode, frame: number): PointKey | null {
  return keysOf(n).find((k) => k.frame === frame) ?? null;
}

/** The node with these keys, its own points equal to the first key's, so anything reading `d` sees where it starts. */
function settle(n: PathNode, keys: PointKey[]): PathNode {
  const { [POINT_KEYS]: _k, ...rest } = n.ext ?? {};
  if (!keys.length) return { ...n, ext: Object.keys(rest).length ? rest : undefined };
  const ks = keys.slice().sort((a, b) => a.frame - b.frame);
  return { ...n, d: ks[0].d, ext: { ...rest, [POINT_KEYS]: ks } };
}

export function setKey(n: PathNode, frame: number, d: PathData, kind?: PathEase): PathNode {
  const f = Math.max(0, Math.round(frame));
  const old = keyAt(n, f);
  const e = kind ?? old?.ease;
  const key: PointKey = { frame: f, d, ...(e && e !== 'linear' ? { ease: e } : {}) };
  return settle(n, [...keysOf(n).filter((k) => k.frame !== f), key]);
}

/** The key at `frame` taken out; with one key left the path stops being animated and keeps that key's points. */
export function removeKey(n: PathNode, frame: number): PathNode {
  const all = keysOf(n), left = all.filter((k) => k.frame !== frame);
  if (left.length === all.length) return n;
  if (left.length <= 1) { const s = settle(n, []); return { ...s, d: left[0]?.d ?? n.d }; }
  return settle(n, left);
}

export function moveKey(n: PathNode, from: number, to: number): PathNode {
  const k = keyAt(n, from), t = Math.max(0, Math.round(to));
  if (!k || t === from || keyAt(n, t)) return n;
  return settle(n, [...keysOf(n).filter((x) => x.frame !== from), { ...k, frame: t }]);
}

/** Keys moved at once; null when two would meet or one lands on a key left in place. */
export function remapKeys(n: PathNode, map: ReadonlyMap<number, number>): PathNode | null {
  const out = keysOf(n).map((k) => (map.has(k.frame) ? { ...k, frame: Math.max(0, Math.round(map.get(k.frame) as number)) } : k));
  if (new Set(out.map((k) => k.frame)).size !== out.length) return null;
  return settle(n, out);
}

export function setKeyEase(n: PathNode, frame: number, kind: PathEase): PathNode {
  if (!keyAt(n, frame)) return n;
  return settle(n, keysOf(n).map((k) => {
    if (k.frame !== frame) return k;
    const { ease: _e, ...rest } = k;
    return kind === 'linear' ? rest : { ...rest, ease: kind };
  }));
}

/**
 * A path node edited at drawing frame `frame` to have points `d`. An animated path gets a key there. A path not yet
 * animated gets its first two keys (its points at frame 0 and the new ones at `frame`) when `animate` is on and the
 * frame is past the drawing's first; otherwise its own points change. An edit that changes the shape (points added
 * or taken out) drops the keys, as the points no longer pair up.
 */
export function writePoints(n: PathNode, d: PathData, frame: number, animate: boolean, before: PathData = pathAt(n, frame)): PathNode {
  const keyed = keysOf(n).length > 0;
  if (!sameShape(d, before)) return keyed ? { ...settle(n, []), d } : { ...n, d };
  if (keyed && frame >= 0) return setKey(n, frame, d);
  if (animate && frame > 0) return settle({ ...n }, [{ frame: 0, d: n.d }, { frame, d }]);
  return { ...n, d };
}

/** Every key frame of every path of a drawing, in order, once each. */
export function keyFrames(nodes: VNode[]): number[] {
  const s = new Set<number>();
  for (const n of nodes) for (const k of keysOf(n)) s.add(k.frame);
  return [...s].sort((a, b) => a - b);
}

const posed = new WeakMap<LayerNode[], { frame: number; out: LayerNode[] }>();

/** The layers with every animated path posed at drawing frame `frame`; untouched nodes keep their identity. */
export function poseLayers(layers: LayerNode[], frame: number): LayerNode[] {
  const hit = posed.get(layers);
  if (hit && hit.frame === frame) return hit.out;
  const walk = (list: VNode[]): VNode[] => {
    let changed = false;
    const next = list.map((n) => {
      let m: VNode = n;
      if (n.kind === 'path' && keysOf(n).length) { const d = pathAt(n, frame); if (d !== n.d) m = { ...n, d }; }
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
