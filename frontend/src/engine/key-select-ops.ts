// Edits of several picked keys at once (the frame grid's key channels): move them together in time, ease them, take
// them out. A key is named by its block, its lane and its frame in the block. Pure; no DOM.
import type { Content, Ease, Key, KeyKind, Movie } from './types';
import { deleteKey, moveKey, setEase } from './key-ops';
import { laneFrames } from './keys';
import { updateAny } from './group-inner-ops';
import { localFrame } from './span';
import { findContent } from './transform';

export interface KeyRef { id: string; kind: KeyKind; frame: number }

const byBlock = (refs: KeyRef[]): Map<string, KeyRef[]> => {
  const out = new Map<string, KeyRef[]>();
  for (const r of refs) out.set(r.id, [...(out.get(r.id) ?? []), r]);
  return out;
};

/** The ease of a key: the one its first channel holds at that frame (a key's channels share it unless set apart). */
export function keyEase(c: Content, kind: KeyKind, frame: number): Ease | null {
  const lane = c.keys.find((l) => l.kind === kind);
  if (!lane) return null;
  for (const ch in lane.channels) { const k = lane.channels[ch].find((q) => q.frame === frame); if (k) return k.ease; }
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
    if (!c) return null;
    for (const r of list) {
      const to = r.frame + delta;
      if (to < 0 || to >= c.duration) return null;
      const lane = c.keys.find((l) => l.kind === r.kind);
      if (!lane) return null;
      const mine = new Set(list.filter((x) => x.kind === r.kind).map((x) => x.frame));
      if (laneFrames(lane).includes(to) && !mine.has(to)) return null;
    }
  }
  let out = movie;
  for (const [id, list] of byBlock(refs)) {
    // moved from the far end first, so a picked key never lands on another picked key that has not moved yet
    const order = [...list].sort((a, b) => (delta > 0 ? b.frame - a.frame : a.frame - b.frame));
    out = updateAny(out, id, (c) => order.reduce((cc, r) => moveKey(cc, r.kind, r.frame, r.frame + delta), c));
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
  const moved = new Map<string, Map<KeyKind, Map<number, number>>>();
  for (const [id, list] of byBlock(refs)) {
    const c = findContent(movie, id);
    if (!c) return null;
    const z = keyZero(movie, c);
    const lanes = new Map<KeyKind, Map<number, number>>();
    for (const r of list) {
      const to = Math.round(anchor + (z + r.frame - anchor) * ratio) - z;
      if (to < 0 || to >= c.duration) return null;
      const m = lanes.get(r.kind) ?? new Map<number, number>();
      m.set(r.frame, to);
      lanes.set(r.kind, m);
    }
    for (const [kind, m] of lanes) {
      const lane = c.keys.find((l) => l.kind === kind);
      if (!lane) return null;
      const targets = [...m.values()];
      if (new Set(targets).size !== targets.length) return null;
      if (laneFrames(lane).some((f) => !m.has(f) && targets.includes(f))) return null;
    }
    moved.set(id, lanes);
  }
  let out = movie;
  for (const [id, lanes] of moved) {
    out = updateAny(out, id, (c) => ({
      ...c,
      keys: c.keys.map((lane) => {
        const m = lanes.get(lane.kind);
        if (!m) return lane;
        const channels: Record<string, Key[]> = {};
        for (const ch in lane.channels) channels[ch] = lane.channels[ch].map((k) => (m.has(k.frame) ? { ...k, frame: m.get(k.frame) as number } : k)).sort((a, b) => a.frame - b.frame);
        return { ...lane, channels };
      }),
    }));
  }
  return { movie: out, refs: refs.map((r) => ({ ...r, frame: moved.get(r.id)?.get(r.kind)?.get(r.frame) ?? r.frame })) };
}

export function easeKeys(movie: Movie, refs: KeyRef[], ease: Ease): Movie {
  let out = movie;
  for (const [id, list] of byBlock(refs)) out = updateAny(out, id, (c) => list.reduce((cc, r) => setEase(cc, r.kind, r.frame, ease), c));
  return out;
}

export function deleteKeys(movie: Movie, refs: KeyRef[]): Movie {
  let out = movie;
  for (const [id, list] of byBlock(refs)) out = updateAny(out, id, (c) => list.reduce((cc, r) => deleteKey(cc, r.kind, r.frame), c));
  return out;
}
