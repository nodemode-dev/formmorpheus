// Keys copied from one or more blocks at any depth, and the blocks they go to when they are pasted: one block's keys
// go on the picked block, several blocks' keys go back to their own blocks or to the parts of a picked group that have
// their names. Pure, no DOM.
import { findDeep, movieStart } from './character-ops';
import { findGroup, updateAny } from './group-inner-ops';
import type { KeyClip } from './key-ops';
import { byBlock, keyZero, liveKeys, type KeyRef } from './key-select-ops';
import { copyRefs, pasteClips, refKey } from './key-sel-ops';
import { trackById } from './layer-ops';
import { lockedAt } from './lock-ops';
import { end } from './model';
import { allContents, findContent } from './transform';
import type { Content, Movie, Track } from './types';

/** The block some keys were copied from: its track, and the groups around it from the outermost in, itself last. */
export interface KeyHome { id: string; track: string; path: Array<{ id: string; name: string }> }

/** The copied keys of one block; `at` is the movie frame of the first of them. */
export interface KeyPart { home: KeyHome; at: number; count: number; clips: KeyClip[] }

export function homeOf(m: Movie, id: string): KeyHome | null {
  const f = findDeep(m, id);
  return f && { id, track: f.track.id, path: [...f.groups, f.content].map((c) => ({ id: c.id, name: c.name })) };
}

/** The keys of every block among `refs`, block by block as they are stacked. */
export function copyKeyParts(m: Movie, refs: readonly KeyRef[]): KeyPart[] {
  const all = byBlock(liveKeys(m, [...refs])), out: KeyPart[] = [];
  for (const { c } of allContents(m)) {
    const have = all.get(c.id), home = have ? homeOf(m, c.id) : null;
    if (have && home) out.push({ home, at: keyZero(m, c) + Math.min(...have.map((r) => r.frame)), count: new Set(have.map(refKey)).size, clips: copyRefs(c, have) });
  }
  return out;
}

/** The block found by going down from `tracks` through the names in turn, one not in `used` before one that is. */
function named(tracks: Track[], names: readonly string[], used: ReadonlySet<string>): Content | null {
  const hits: Content[] = [];
  const walk = (list: Track[], at: number): void => {
    for (const t of list) for (const c of t.content) {
      if (c.name !== names[at]) continue;
      if (at === names.length - 1) hits.push(c); else if (c.kind === 'group') walk(c.tracks, at + 1);
    }
  };
  walk(tracks, 0);
  return hits.find((c) => !used.has(c.id)) ?? hits[0] ?? null;
}

/** Any block of that name inside `tracks`, at any depth. */
function anywhere(tracks: Track[], name: string, used: ReadonlySet<string>): Content | null {
  for (const t of tracks) for (const c of t.content) {
    if (c.name === name && !used.has(c.id)) return c;
    const hit = c.kind === 'group' ? anywhere(c.tracks, name, used) : null;
    if (hit) return hit;
  }
  return null;
}

/** A copied block itself; when it is gone (or another movie is open), what is on its track now, else the block of its name and place. */
const own = (m: Movie, h: KeyHome, used: ReadonlySet<string>): string | null =>
  (findContent(m, h.id) ?? trackById(m, h.track)?.content[0] ?? named(m.tracks, h.path.map((p) => p.name), used))?.id ?? null;

/** How many groups, from the outermost in, all of `homes` sit in or are. */
function shared(homes: readonly KeyHome[]): number {
  const first = homes[0].path;
  let n = 0;
  while (n < first.length && homes.every((h) => h.path[n]?.id === first[n].id)) n++;
  return n;
}

/**
 * The block each copied block's keys are meant for, by the copied block's id, with the blocks `to` picked now: the
 * picked one for the keys of one block; for several, as many picked blocks in their order, or the parts of a picked
 * group that have the same names and places. In every other case each block's keys go back to that block.
 */
export function aimKeys(m: Movie, homes: readonly KeyHome[], to: readonly string[]): Map<string, string | null> {
  const out = new Map<string, string | null>(), used = new Set<string>();
  const set = (h: KeyHome, id: string | null): void => { out.set(h.id, id); if (id) used.add(id); };
  if (homes.length === 1 && to.length) { set(homes[0], to[0]); return out; }
  const from = new Set(homes.flatMap((h) => h.path.map((p) => p.id)));
  if (homes.length && !to.some((id) => from.has(id))) {
    if (to.length === homes.length) {
      const order = allContents(m).map((x) => x.c.id).filter((id) => to.includes(id));
      homes.forEach((h, i) => set(h, order[i] ?? null));
      return out;
    }
    const g = to.length === 1 ? findGroup(m.tracks, to[0]) : null;
    if (g) {
      const lead = shared(homes);
      for (const h of homes) {
        const names = h.path.slice(lead).map((p) => p.name);
        set(h, names.length ? (named(g.tracks, names, used) ?? anywhere(g.tracks, names[names.length - 1], used))?.id ?? null : g.id);
      }
      if (used.size) return out;
    }
  }
  for (const h of homes) set(h, own(m, h, used));
  return out;
}

/** Where a key at movie frame `frame` lands: on block `id`, or on the one of its track that plays there. Null when none does or its track is locked. */
export function landKey(m: Movie, id: string, frame: number): { id: string; at: number } | null {
  const f = findDeep(m, id);
  if (!f) return null;
  const local = frame - (movieStart(f) - f.content.start);
  const c = [f.content, ...f.track.content].find((x) => local >= x.start && local < end(x));
  return c && !lockedAt(m, c.id) ? { id: c.id, at: local - c.start } : null;
}

/** Copied keys put on a block, the first of them at its frame `at`, and the keys as they are there now. */
export function pasteKeyPart(m: Movie, part: KeyPart, id: string, at: number): { movie: Movie; refs: KeyRef[] } {
  const movie = updateAny(m, id, (c) => pasteClips(c, part.clips, at)), now = findContent(movie, id);
  const refs = part.clips.flatMap((clip): KeyRef[] => {
    const lane = now?.keys.find((l) => l.kind === clip.kind);
    return [...new Set(Object.values(clip.channels).flatMap((list) => list.map((k) => k.frame)))].flatMap((f): KeyRef[] => {
      const frame = at + f, whole = { id, kind: clip.kind, frame };
      const own = Object.keys(clip.channels).filter((ch) => clip.channels[ch].some((k) => k.frame === f));
      // where the key there has channels that were not pasted, the pick is the pasted ones alone
      const more = !!lane && Object.keys(lane.channels).some((ch) => !own.includes(ch) && lane.channels[ch].some((k) => k.frame === frame));
      return more ? own.map((channel) => ({ ...whole, channel })) : [whole];
    });
  });
  return { movie, refs };
}
