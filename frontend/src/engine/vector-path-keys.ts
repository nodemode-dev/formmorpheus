// Point animation of editable paths. A path may carry keys: whole sets of its points at frames counted from the start
// of its drawing, each with the easing to the next key. Between keys every point and handle moves from one key to
// the next; before the first key and after the last the path holds. Every key has as many points as the path.
import type { PathEase, PathKey, VecAnchor, VecPath } from './vector-types';

/** The keys in frame order. */
export function sortedKeys(p: VecPath): PathKey[] {
  return (p.keys ?? []).slice().sort((a, b) => a.frame - b.frame);
}

function ease(kind: PathEase | undefined, t: number): number {
  if (kind === 'hold') return 0;
  if (kind === 'smooth') return t * t * (3 - 2 * t);
  return t;
}

function mix(a: VecAnchor, b: VecAnchor, t: number): VecAnchor {
  const m = (x: number, y: number): number => x + (y - x) * t;
  const out: VecAnchor = { x: m(a.x, b.x), y: m(a.y, b.y), ix: m(a.ix, b.ix), iy: m(a.iy, b.iy), ox: m(a.ox, b.ox), oy: m(a.oy, b.oy) };
  const smooth = t < 0.5 ? a.smooth : b.smooth;
  if (smooth !== undefined) out.smooth = smooth;
  return out;
}

/** The points of a path at drawing frame `frame` (its own points when it has no keys, or `frame` is below 0). */
export function pathAt(p: VecPath, frame: number): VecAnchor[] {
  const keys = p.keys;
  if (!keys?.length || frame < 0) return p.pts;
  const ks = keys.length > 1 ? sortedKeys(p) : keys;
  if (frame <= ks[0].frame) return ks[0].pts;
  const last = ks[ks.length - 1];
  if (frame >= last.frame) return last.pts;
  let k = 0;
  while (k < ks.length - 2 && ks[k + 1].frame <= frame) k++;
  const a = ks[k], b = ks[k + 1];
  if (a.pts.length !== b.pts.length) return a.pts;
  const t = ease(a.ease, (frame - a.frame) / Math.max(1, b.frame - a.frame));
  if (t <= 0) return a.pts;
  return a.pts.map((pt, i) => mix(pt, b.pts[i], t));
}

/** The key at `frame`, if there is one. */
export function keyAt(p: VecPath, frame: number): PathKey | null {
  return p.keys?.find((k) => k.frame === frame) ?? null;
}

/** The path with its own points kept equal to its first key, so anything that reads `pts` sees where it starts. */
function settle(p: VecPath, keys: PathKey[]): VecPath {
  const { keys: _k, ...rest } = p;
  if (!keys.length) return rest;
  const ks = keys.slice().sort((a, b) => a.frame - b.frame);
  return { ...rest, pts: ks[0].pts, keys: ks };
}

/** A key of `pts` at `frame`: a new key, or the one there replaced (its easing kept). */
export function setKey(p: VecPath, frame: number, pts: VecAnchor[], kind?: PathEase): VecPath {
  const f = Math.max(0, Math.round(frame));
  const old = keyAt(p, f);
  const key: PathKey = { frame: f, pts };
  const e = kind ?? old?.ease;
  if (e && e !== 'linear') key.ease = e;
  return settle(p, [...(p.keys ?? []).filter((k) => k.frame !== f), key]);
}

/** The key at `frame` taken out; with one key left, the path stops being animated and keeps that key's points. */
export function removeKey(p: VecPath, frame: number): VecPath {
  const left = (p.keys ?? []).filter((k) => k.frame !== frame);
  if (left.length === (p.keys ?? []).length) return p;
  if (left.length <= 1) { const { keys: _k, ...rest } = p; return { ...rest, pts: left[0]?.pts ?? p.pts }; }
  return settle(p, left);
}

/** The key at `from` moved to `to`; a key already at `to` stops the move. */
export function moveKey(p: VecPath, from: number, to: number): VecPath {
  const k = keyAt(p, from);
  const t = Math.max(0, Math.round(to));
  if (!k || t === from || keyAt(p, t)) return p;
  return settle(p, [...(p.keys ?? []).filter((x) => x.frame !== from), { ...k, frame: t }]);
}

/** Keys moved at once, `map` from each key's frame to its new one; null when two would meet or one lands on a key left in place. */
export function remapKeys(p: VecPath, map: ReadonlyMap<number, number>): VecPath | null {
  const keys = p.keys ?? [];
  const out = keys.map((k) => (map.has(k.frame) ? { ...k, frame: Math.max(0, Math.round(map.get(k.frame) as number)) } : k));
  if (new Set(out.map((k) => k.frame)).size !== out.length) return null;
  return settle(p, out);
}

/** The easing from the key at `frame` to the next one. */
export function setKeyEase(p: VecPath, frame: number, kind: PathEase): VecPath {
  if (!keyAt(p, frame)) return p;
  return settle(p, (p.keys ?? []).map((k) => {
    if (k.frame !== frame) return k;
    const { ease: _e, ...rest } = k;
    return kind === 'linear' ? rest : { ...rest, ease: kind };
  }));
}

/**
 * New points for a path edited at drawing frame `frame`. An animated path gets a key there. A path that is not yet
 * animated gets its first two keys (its points at frame 0 and the new ones at `frame`) when `animate` is on and the
 * Playhead is past the drawing's first frame; otherwise its own points change. An edit that changes the number of
 * points is made to every key when it is given as a function of the points; given as a finished list, the keys go.
 */
export function writePoints(p: VecPath, next: VecAnchor[] | ((now: VecAnchor[]) => VecAnchor[]), frame: number, animate: boolean): VecPath {
  const now = pathAt(p, frame);
  const pts = typeof next === 'function' ? next(now) : next;
  const keyed = !!p.keys?.length;
  if (pts.length !== now.length) {
    if (!keyed) return { ...p, pts };
    if (typeof next !== 'function') { const { keys: _k, ...rest } = p; return { ...rest, pts }; }
    return settle(p, (p.keys ?? []).map((k) => ({ ...k, pts: k.frame === frame ? pts : next(k.pts) })));
  }
  if (keyed && frame >= 0) return setKey(p, frame, pts);
  if (animate && frame > 0) return settle(p, [{ frame: 0, pts: p.pts }, { frame, pts }]);
  return { ...p, pts };
}

/** Every key frame of every path in a drawing, in order, once each. */
export function keyFrames(paths: VecPath[]): number[] {
  const s = new Set<number>();
  for (const p of paths) for (const k of p.keys ?? []) s.add(k.frame);
  return [...s].sort((a, b) => a - b);
}
