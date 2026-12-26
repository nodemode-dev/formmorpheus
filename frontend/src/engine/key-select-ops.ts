// Edits of several picked keys at once (the frame grid's key channels): move them together in time, ease them, take
// them out. A key is named by its block, its lane and its frame in the block. Pure; no DOM.
import type { Content, Ease, Key, KeyKind, KeyLane, Movie } from './types';
import { cameraBlock, editCamera } from './camera';
import { bakeLoops, clearLoops, loopOf, setLoop, type KeyLoop, type LoopRef } from './key-loops';
import { deleteKey, moveKey, setEase } from './key-ops';
import { laneFrames } from './keys';
import { updateAny } from './group-inner-ops';
import { lockedAt, updateFree } from './lock-ops';
import { localFrame } from './span';
import { findContent } from './transform';

/** A picked key: the whole key of its lane at that frame, or, with `channel`, that one channel's key alone. */
export interface KeyRef { id: string; kind: KeyKind; frame: number; channel?: string }

/** Whether two picks name the same lane's key at the same frame, whichever of its channels they mean. */
const sameSpot = (a: KeyRef, b: KeyRef): boolean => a.frame === b.frame && a.kind === b.kind && a.id === b.id;

export const sameKey = (a: KeyRef, b: KeyRef): boolean => sameSpot(a, b) && a.channel === b.channel;

/** Whether a pick holds this key: itself, or the whole key it is one channel of. */
export const holdsKey = (refs: readonly KeyRef[], r: KeyRef): boolean => refs.some((k) => sameSpot(k, r) && (k.channel === undefined || k.channel === r.channel));

/** The picks with nothing named twice: one channel's key goes when the whole key is picked too. */
export function tidyRefs(refs: readonly KeyRef[]): KeyRef[] {
  const whole = new Set<string>(), seen = new Set<string>();
  for (const r of refs) if (r.channel === undefined) whole.add(`${r.id}|${r.kind}|${r.frame}`);
  return refs.filter((r) => {
    const spot = `${r.id}|${r.kind}|${r.frame}`;
    if (r.channel !== undefined && whole.has(spot)) return false;
    const own = `${spot}|${r.channel ?? ''}`;
    if (seen.has(own)) return false;
    seen.add(own);
    return true;
  });
}

/** The picks without `r`. One channel's key taken out of a whole key leaves the other channels' keys picked; a whole key goes with its channels. */
export function withoutKey(movie: Movie, refs: readonly KeyRef[], r: KeyRef): KeyRef[] {
  if (r.channel === undefined) return refs.filter((k) => !sameSpot(k, r));
  return refs.flatMap((k) => {
    if (sameKey(k, r)) return [];
    if (!sameSpot(k, r) || k.channel !== undefined) return [k];
    const lane = findContent(movie, k.id)?.keys.find((l) => l.kind === k.kind);
    return Object.keys(lane?.channels ?? {}).filter((ch) => ch !== r.channel && lane?.channels[ch].some((q) => q.frame === k.frame)).map((channel) => ({ ...k, channel }));
  });
}

/** The channels of a lane a pick means. */
const channelsOf = (lane: KeyLane, r: KeyRef): string[] => (r.channel === undefined ? Object.keys(lane.channels) : [r.channel]);

export const byBlock = (refs: readonly KeyRef[]): Map<string, KeyRef[]> => {
  const out = new Map<string, KeyRef[]>();
  for (const r of refs) out.set(r.id, [...(out.get(r.id) ?? []), r]);
  return out;
};

/** The picked keys that are still there, after an Undo or an edit made elsewhere; the same list when all are. */
export function liveKeys(movie: Movie, refs: KeyRef[]): KeyRef[] {
  const live = refs.filter((r) => { const lane = findContent(movie, r.id)?.keys.find((l) => l.kind === r.kind); return !!lane && laneFrames(lane, r.channel).includes(r.frame); });
  return live.length === refs.length ? refs : live;
}

/** The ease of a key: the one its first channel holds at that frame (a key's channels share it unless set apart), or that of one `channel`. */
export function keyEase(c: Content, kind: KeyKind, frame: number, channel?: string): Ease | null {
  const lane = c.keys.find((l) => l.kind === kind);
  if (!lane) return null;
  for (const ch in lane.channels) {
    if (channel !== undefined && ch !== channel) continue; const k = lane.channels[ch].find((q) => q.frame === frame); if (k) return k.ease; }
  return null;
}

/**
 * The picked keys moved `delta` frames, each in its own block. Null when any would leave its block or land on a key
 * of its lane that is not picked (a key never replaces another), so a drag stops there instead of losing a key.
 */
export function moveKeysBy(movie: Movie, refs: KeyRef[], delta: number): { movie: Movie; refs: KeyRef[] } | null {
  if (!delta || !refs.length) return { movie, refs };
  for (const [id, list] of byBlock(refs)) {
    const c = findContent(movie, id);
    if (!c || lockedAt(movie, id)) return null;
    for (const r of list) {
      const to = r.frame + delta;
      if (to < 0 || to >= c.duration) return null;
      const lane = c.keys.find((l) => l.kind === r.kind);
      if (!lane) return null;
      if (laneFrames(lane, r.channel).includes(to) && channelsOf(lane, r).some((ch) => lane.channels[ch]?.some((k) => k.frame === to) && !holdsKey(list, { ...r, frame: to, channel: ch }))) return null;
    }
  }
  let out = movie;
  for (const [id, list] of byBlock(refs)) {
    // moved from the far end first, so a picked key never lands on another picked key that has not moved yet
    const order = [...list].sort((a, b) => (delta > 0 ? b.frame - a.frame : a.frame - b.frame));
    out = updateAny(out, id, (c) => order.reduce((cc, r) => moveKey(cc, r.kind, r.frame, r.frame + delta, r.channel), c));
  }
  return { movie: out, refs: refs.map((r) => ({ ...r, frame: r.frame + delta })) };
}

/** The movie frame that frame 0 of `c`'s own time plays at, through the groups around it. */
export function keyZero(movie: Movie, c: Content): number { return c.start - localFrame(movie, c.id, 0); }

/** The first and last movie frames among the picked keys, or null when none is found. */
export function keyBounds(movie: Movie, refs: KeyRef[]): { lo: number; hi: number } | null {
  let lo = Infinity, hi = -Infinity;
  for (const r of refs) {
    const c = findContent(movie, r.id);
    if (!c) continue;
    const at = keyZero(movie, c) + r.frame;
    lo = Math.min(lo, at); hi = Math.max(hi, at);
  }
  return lo <= hi ? { lo, hi } : null;
}

/**
 * The picked keys spread or squeezed in time about movie frame `anchor`: each lands on the whole frame nearest
 * anchor + (its frame - anchor) x `ratio`, keeping its values, ease and handles. Null when two picked keys of one lane
 * would meet, a key would leave its block or land on a key that is not picked, so a drag stops just before.
 */
export function stretchKeys(movie: Movie, refs: KeyRef[], anchor: number, ratio: number): { movie: Movie; refs: KeyRef[] } | null {
  if (!refs.length || !(ratio > 0) || !Number.isFinite(ratio)) return null;
  // per block and lane, the new frame of each picked key of each of its channels
  const moved = new Map<string, Map<KeyKind, Map<string, Map<number, number>>>>();
  const landing = (z: number, frame: number): number => Math.round(anchor + (z + frame - anchor) * ratio) - z;
  for (const [id, list] of byBlock(refs)) {
    const c = findContent(movie, id);
    if (!c || lockedAt(movie, id)) return null;
    const z = keyZero(movie, c);
    const lanes = new Map<KeyKind, Map<string, Map<number, number>>>();
    for (const r of list) {
      const to = landing(z, r.frame);
      if (to < 0 || to >= c.duration) return null;
      const lane = c.keys.find((l) => l.kind === r.kind);
      if (!lane) return null;
      const by = lanes.get(r.kind) ?? new Map<string, Map<number, number>>();
      for (const ch of channelsOf(lane, r)) by.set(ch, (by.get(ch) ?? new Map<number, number>()).set(r.frame, to));
      lanes.set(r.kind, by);
    }
    for (const [kind, by] of lanes) {
      const lane = c.keys.find((l) => l.kind === kind) as KeyLane;
      for (const [ch, m] of by) {
        const targets = new Set(m.values());
        if (targets.size !== m.size) return null;
        if (lane.channels[ch]?.some((k) => !m.has(k.frame) && targets.has(k.frame))) return null;
      }
    }
    moved.set(id, lanes);
  }
  let out = movie;
  for (const [id, lanes] of moved) {
    out = updateAny(out, id, (c) => ({
      ...c,
      keys: c.keys.map((lane) => {
        const by = lanes.get(lane.kind);
        if (!by) return lane;
        const channels: Record<string, Key[]> = {};
        for (const ch in lane.channels) {
          const m = by.get(ch);
          channels[ch] = m ? lane.channels[ch].map((k) => (m.has(k.frame) ? { ...k, frame: m.get(k.frame) as number } : k)).sort((a, b) => a.frame - b.frame) : lane.channels[ch];
        }
        return { ...lane, channels };
      }),
    }));
  }
  const at = (r: KeyRef): number => {
    const c = findContent(movie, r.id);
    return c ? landing(keyZero(movie, c), r.frame) : r.frame;
  };
  return { movie: out, refs: refs.map((r) => ({ ...r, frame: at(r) })) };
}

export function easeKeys(movie: Movie, refs: KeyRef[], ease: Ease): Movie {
  let out = movie;
  for (const [id, list] of byBlock(refs)) out = updateFree(out, id, (c) => list.reduce((cc, r) => setEase(cc, r.kind, r.frame, ease, r.channel), c));
  return out;
}

/** An edit of the block a key is in, or of the camera's stand-in for one (its lane has no block). */
const editKeyed = (movie: Movie, r: LoopRef, fn: (c: Content) => Content): Movie => (r.kind === 'camera' ? editCamera(movie, fn) : updateAny(movie, r.id, fn));

/** The block a key is in; the camera's lane stands in one as long as the movie. */
export const keyedBlock = (movie: Movie, r: LoopRef): Content | null => (r.kind === 'camera' ? cameraBlock(movie) : findContent(movie, r.id));

/** A loop on each target key; where the loop names no start, a target's own `back` is it. */
export function loopKeys(movie: Movie, targets: ReadonlyArray<LoopRef & { back?: number }>, loop: KeyLoop): Movie {
  return targets.reduce((m, r) => editKeyed(m, r, (c) => setLoop(c, r.kind, r.frame, loop.back === undefined && loop.from === undefined && r.back !== undefined ? { ...loop, back: r.back } : loop, r.channel)), movie);
}

/** The loop of each target key taken off, or all of its lane's where the key itself has none. */
export function unloopKeys(movie: Movie, targets: readonly LoopRef[]): Movie {
  return targets.reduce((m, r) => editKeyed(m, r, (c) => (loopOf(c, r.kind, r.frame, r.channel) ? setLoop(c, r.kind, r.frame, null, r.channel) : clearLoops(c, r.kind))), movie);
}

/** The loops of the targets' lanes written out as keys to the end of the block. */
export function writeLoops(movie: Movie, targets: readonly LoopRef[]): Movie {
  return targets.reduce((m, r) => editKeyed(m, r, (c) => bakeLoops(c, c.duration, r.kind)), movie);
}

export function deleteKeys(movie: Movie, refs: KeyRef[]): Movie {
  let out = movie;
  for (const [id, list] of byBlock(refs)) out = updateFree(out, id, (c) => list.reduce((cc, r) => deleteKey(cc, r.kind, r.frame, r.channel), c));
  return out;
}
