// Layers as the Layers panel sees them: a movie's tracks and, inside each group or character block on a track, that
// group's own tracks, as one tree. Edits here find a track at any depth. Pure, no DOM.
import { OpError, cloneContent } from './ops';
import { content as makeContent, track as makeTrack } from './model';
import { placeRipple } from './frame-ops';
import { dropLibItem } from './library-ops';
import { findContent } from './transform';
import { placeSymbol } from './symbols';
import type { Content, Highlight, Movie, Track } from './types';

export type LayerColor = Exclude<Highlight, 'none'>;

/** What a layer holds, for its glyph in the Layers panel. */
export type LayerKind = 'empty' | 'vector' | 'fbf' | 'flipbook' | 'drawing' | 'image' | 'video' | 'sound' | 'text' | 'shape' | 'group' | 'character' | 'symbol' | 'mixed';

/** A layer of the tree: its track, the group block it sits in (null at the top) and how deep it is. */
export interface LayerNode { track: Track; group: Content | null; depth: number; base: number }

/** The kind of one block; `fbf` is a Vector drawing of several drawings. */
export const kindOf = (c: Content): LayerKind => {
  switch (c.kind) {
    case 'vector': return (c.vec?.frames.length ?? 0) > 1 ? 'fbf' : 'vector';
    case 'flipbook': return 'flipbook';
    case 'drawing': return 'drawing';
    case 'image': return 'image';
    case 'video': return 'video';
    case 'audio': return 'sound';
    case 'text': return 'text';
    case 'shape': case 'solid': case 'adjust': return 'shape';
    case 'group': return c.character ? 'character' : c.symbol ? 'symbol' : 'group';
  }
  return 'mixed';
};

/** One kind for the whole layer: the kind its blocks share, else mixed. A layer of several drawings in a row reads as frame by frame. */
export function layerKind(t: Track): LayerKind {
  if (!t.content.length) return 'empty';
  const kinds = new Set(t.content.map(kindOf));
  if (kinds.size === 1) {
    const k = [...kinds][0];
    return k === 'vector' && t.content.length > 1 ? 'fbf' : k;
  }
  if ([...kinds].every((k) => k === 'vector' || k === 'fbf' || k === 'flipbook')) return 'fbf';
  return 'mixed';
}

/** The groups on a track that open into their own layers. */
export function groupsOn(t: Track): Content[] {
  return t.content.filter((c) => c.kind === 'group' && c.tracks.length > 0).sort((a, b) => a.start - b.start);
}

/** The tree, top to bottom: each layer, then under an opened group its own layers. */
export function layerTree(m: Movie, isOpen: (groupId: string) => boolean): LayerNode[] {
  const out: LayerNode[] = [];
  const walk = (tracks: Track[], group: Content | null, depth: number, base: number): void => {
    for (const track of tracks) {
      out.push({ track, group, depth, base });
      if (out.length > 4000) return;
      for (const g of groupsOn(track)) if (isOpen(g.id)) walk(g.tracks, g, depth + 1, base + g.start);
    }
  };
  walk(m.tracks, null, 0, 0);
  return out;
}

/** The track list that holds track `id` (the movie's, or a group's), with the group. */
export function listOf(tracks: Track[], id: string, group: Content | null = null): { list: Track[]; group: Content | null } | null {
  if (tracks.some((t) => t.id === id)) return { list: tracks, group };
  for (const t of tracks) for (const c of t.content) if (c.kind === 'group') { const r = listOf(c.tracks, id, c); if (r) return r; }
  return null;
}

/** The track `id` at any depth. */
export function trackById(m: Movie, id: string): Track | null {
  return listOf(m.tracks, id)?.list.find((t) => t.id === id) ?? null;
}

/** Runs `fn` on the track list that holds track `id` as if it were the movie's, and writes it back. */
export function withListOf(movie: Movie, id: string, fn: (m: Movie) => Movie): Movie {
  if (movie.tracks.some((t) => t.id === id)) return fn(movie);
  const swap = (tracks: Track[]): { tracks: Track[]; hit: boolean } => {
    let hit = false;
    const next = tracks.map((t) => {
      if (hit) return t;
      let changed = false;
      const content = t.content.map((c) => {
        if (hit || c.kind !== 'group') return c;
        if (c.tracks.some((x) => x.id === id)) { hit = true; changed = true; return { ...c, tracks: fn({ ...movie, tracks: c.tracks }).tracks }; }
        const deeper = swap(c.tracks);
        if (!deeper.hit) return c;
        hit = true; changed = true;
        return { ...c, tracks: deeper.tracks };
      });
      return changed ? { ...t, content } : t;
    });
    return { tracks: next, hit };
  };
  const r = swap(movie.tracks);
  if (!r.hit) throw new OpError('That layer no longer exists.');
  return { ...movie, tracks: r.tracks };
}

/** Edits one track wherever it sits. */
export function updateTrack(movie: Movie, id: string, fn: (t: Track) => Track): Movie {
  return withListOf(movie, id, (m) => ({ ...m, tracks: m.tracks.map((t) => (t.id === id ? fn(t) : t)) }));
}

export function setLayerColor(movie: Movie, id: string, color: LayerColor | null): Movie {
  return updateTrack(movie, id, (t) => {
    const { color: _c, ...rest } = t;
    return color ? { ...rest, color } : rest;
  });
}

/** Pinned: the layer's channels show in the Timeline whichever layer is active. */
export function setLayerPinned(movie: Movie, id: string, on: boolean): Movie {
  return updateTrack(movie, id, (t) => {
    const { pinned: _p, ...rest } = t;
    return on ? { ...rest, pinned: true } : rest;
  });
}

export function setLayerHidden(movie: Movie, id: string, hidden: boolean): Movie {
  return updateTrack(movie, id, (t) => ({ ...t, hidden }));
}

export function setLayerLocked(movie: Movie, id: string, on: boolean): Movie {
  return updateTrack(movie, id, (t) => {
    const { locked: _l, ...rest } = t;
    return on ? { ...rest, locked: true } : rest;
  });
}

export function renameLayer(movie: Movie, id: string, name: string): Movie {
  const clean = name.trim().slice(0, 80);
  if (!clean) throw new OpError('A layer needs a name.');
  return updateTrack(movie, id, (t) => ({ ...t, name: clean }));
}

/** The movie frame where layer `id`'s own frame 0 is: the starts of the groups around it added up (0 at the top). */
export function layerBase(m: Movie, id: string): number {
  let base = 0;
  let g = listOf(m.tracks, id)?.group ?? null;
  while (g) {
    base += g.start;
    const gid = g.id;
    const holder = m.tracks.find((t) => t.content.some((c) => c.id === gid)) ? null : findOwner(m.tracks, gid);
    g = holder;
  }
  return base;
}

/** The group whose tracks hold block `id`. */
function findOwner(tracks: Track[], id: string): Content | null {
  for (const t of tracks) for (const c of t.content) {
    if (c.kind !== 'group') continue;
    if (c.tracks.some((x) => x.content.some((y) => y.id === id))) return c;
    const d = findOwner(c.tracks, id);
    if (d) return d;
  }
  return null;
}

/** A new empty layer at place `at` among the movie's layers (`parent` null) or a group's own. */
export function addLayerAt(movie: Movie, parent: string | null, at: number, name: string): { movie: Movie; id: string } {
  const t = makeTrack(name);
  const put = (tracks: Track[]): Track[] => { const out = [...tracks]; out.splice(Math.max(0, Math.min(at, out.length)), 0, t); return out; };
  if (!parent) return { movie: { ...movie, tracks: put(movie.tracks) }, id: t.id };
  let hit = false;
  const walk = (tracks: Track[]): Track[] => tracks.map((tr) => {
    let changed = false;
    const content = tr.content.map((c) => {
      if (c.kind !== 'group') return c;
      if (c.id === parent) { hit = true; changed = true; return { ...c, tracks: put(c.tracks) }; }
      const inner = walk(c.tracks);
      if (inner === c.tracks) return c;
      changed = true;
      return { ...c, tracks: inner };
    });
    return changed ? { ...tr, content } : tr;
  });
  const tracks = walk(movie.tracks);
  if (!hit) throw new OpError('That group no longer exists.');
  return { movie: { ...movie, tracks }, id: t.id };
}

/** Takes a layer out with everything on it, wherever it sits. */
export function deleteLayer(movie: Movie, id: string): Movie {
  return withListOf(movie, id, (m) => ({ ...m, tracks: m.tracks.filter((t) => t.id !== id) }));
}

/** Moves a layer to place `to` among the layers it sits with (top level, or inside its own group). */
export function moveLayer(movie: Movie, id: string, to: number): Movie {
  return withListOf(movie, id, (m) => {
    const from = m.tracks.findIndex((t) => t.id === id);
    if (from < 0) throw new OpError('That layer no longer exists.');
    const tracks = [...m.tracks];
    const [t] = tracks.splice(from, 1);
    tracks.splice(Math.max(0, Math.min(to, tracks.length)), 0, t);
    return { ...m, tracks };
  });
}

/** Whether group `gid` sits on layer `t` or inside one of its groups (a layer can not go into itself). */
function holdsGroup(t: Track, gid: string): boolean {
  return t.content.some((c) => c.kind === 'group' && (c.id === gid || c.tracks.some((x) => holdsGroup(x, gid))));
}

/** Where group `gid` starts in movie frames: its own start plus the starts of the groups it sits in. */
function groupBase(m: Movie, gid: string): number {
  const holder = (tracks: Track[]): Track | null => {
    for (const t of tracks) {
      if (t.content.some((c) => c.id === gid)) return t;
      for (const c of t.content) if (c.kind === 'group') { const h = holder(c.tracks); if (h) return h; }
    }
    return null;
  };
  const h = holder(m.tracks);
  const g = h?.content.find((c) => c.id === gid);
  if (!h || !g) throw new OpError('That group no longer exists.');
  return layerBase(m, h.id) + g.start;
}

/**
 * Moves a layer into another list: the movie's own layers (`parent` null) or group `parent`'s, at place `at`. Its
 * blocks keep the frames they play at, so their starts shift by the difference between the two groups' starts.
 */
export function moveLayerTo(movie: Movie, id: string, parent: string | null, at: number): Movie {
  const t = trackById(movie, id);
  if (!t) throw new OpError('That layer no longer exists.');
  if (parent && holdsGroup(t, parent)) throw new OpError('A layer can not go inside a group of its own.');
  const own = listOf(movie.tracks, id)?.group?.id ?? null;
  if (own === parent) return moveLayer(movie, id, at);
  const from = layerBase(movie, id);
  const without = deleteLayer(movie, id);
  const to = parent ? groupBase(without, parent) : 0;
  const shift = from - to;
  if (t.content.some((c) => c.start + shift < 0)) throw new OpError('A block on that layer would start before the group does.');
  const moved: Track = shift ? { ...t, content: t.content.map((c) => ({ ...c, start: c.start + shift })) } : t;
  const put = (tracks: Track[]): Track[] => { const out = [...tracks]; out.splice(Math.max(0, Math.min(at, out.length)), 0, moved); return out; };
  if (!parent) return { ...without, tracks: put(without.tracks) };
  let hit = false;
  const walk = (tracks: Track[]): Track[] => tracks.map((tr) => {
    let changed = false;
    const content = tr.content.map((c) => {
      if (c.kind !== 'group') return c;
      if (c.id === parent) {
        if (moved.content.some((x) => x.start + x.duration > c.duration)) throw new OpError('A block on that layer would run past the end of the group.');
        hit = true; changed = true;
        return { ...c, tracks: put(c.tracks) };
      }
      const inner = walk(c.tracks);
      if (inner === c.tracks) return c;
      changed = true;
      return { ...c, tracks: inner };
    });
    return changed ? { ...tr, content } : tr;
  });
  const tracks = walk(without.tracks);
  if (!hit) throw new OpError('That group no longer exists.');
  return { ...without, tracks };
}

/** A copy of `c` dropped on layer `trackId` at its own frame `frame`; the blocks after it make room. */
export function dropCopy(movie: Movie, c: Content, trackId: string, frame: number): { movie: Movie; id: string } {
  const copy = cloneContent(c, Math.max(0, frame));
  delete copy.parent;
  delete copy.transition;
  return { movie: withListOf(movie, trackId, (m) => placeRipple(m, trackId, copy, Math.max(0, frame))), id: copy.id };
}

/** What a Library row carries when dragged: a saved item, a symbol, a block of the movie, or a picture, video or sound. */
export type LibDrop = { kind: 'saved'; id: string } | { kind: 'symbol'; id: string } | { kind: 'use'; id: string } | { kind: 'asset'; id: string };

export function parseLibDrop(raw: string): LibDrop | null {
  const i = raw.indexOf(':');
  if (i < 0) return { kind: 'saved', id: raw };
  const k = raw.slice(0, i), id = raw.slice(i + 1);
  if (!id) return null;
  if (k === 'sym') return { kind: 'symbol', id };
  if (k === 'use') return { kind: 'use', id };
  if (k === 'asset') return { kind: 'asset', id };
  if (k === 'lib') return { kind: 'saved', id };
  return null;
}

/** How long a dragged Library row would run once dropped (its block's span), for the outline the Timeline draws. */
export function dropLength(m: Movie, d: LibDrop): number | null {
  if (d.kind === 'saved') {
    const it = (m.library ?? []).find((x) => x.id === d.id);
    if (!it) return null;
    return it.kind === 'action' ? it.length + 1 : it.content.duration;
  }
  if (d.kind === 'symbol') return (m.symbols ?? []).find((s) => s.id === d.id)?.duration ?? null;
  if (d.kind === 'use') return findContent(m, d.id)?.duration ?? null;
  const a = m.assets[d.id];
  if (!a) return null;
  return a.kind === 'image' || a.kind === 'font' ? Math.min(m.duration, Math.round(m.fps * 2)) : Math.max(1, Math.round((a.seconds ?? 2) * m.fps));
}

/** A Library row that is not an action, dropped on layer `trackId` (any depth) at its own frame `frame`. */
export function dropOnLayer(movie: Movie, d: LibDrop, trackId: string, frame: number): { movie: Movie; id: string } {
  const t = trackById(movie, trackId);
  if (!t) throw new OpError('That layer no longer exists.');
  if (t.locked) throw new OpError('Track is locked');
  const at = Math.max(0, Math.round(frame));
  if (d.kind === 'saved') {
    let id = '';
    const out = withListOf(movie, trackId, (m) => { const r = dropLibItem(m, d.id, trackId, at); id = r.id; return r.movie; });
    return { movie: out, id };
  }
  if (d.kind === 'use') {
    const c = findContent(movie, d.id);
    if (!c) throw new OpError('That content no longer exists.');
    const r = dropCopy(movie, c, trackId, at);
    return r;
  }
  if (d.kind === 'symbol') {
    // the instance is made as Place Symbol makes it, then moved from the new layer it lands on to this one
    const placed = placeSymbol(movie, d.id, at, null);
    const inst = findContent(placed.movie, placed.id);
    if (!inst) throw new OpError('That symbol is no longer in this movie.');
    return { movie: dropCopyKeepId(movie, inst, trackId, at), id: inst.id };
  }
  const a = movie.assets[d.id];
  if (!a || (a.kind !== 'image' && a.kind !== 'video' && a.kind !== 'audio')) throw new OpError('That file can not be placed on a layer.');
  const len = dropLength(movie, d) ?? 1;
  const c = makeContent(a.kind, at, len, { name: a.name, asset: a.id });
  return { movie: withListOf(movie, trackId, (m) => placeRipple(m, trackId, c, at)), id: c.id };
}

function dropCopyKeepId(movie: Movie, c: Content, trackId: string, frame: number): Movie {
  return withListOf(movie, trackId, (m) => placeRipple(m, trackId, { ...c, start: frame }, frame));
}

/** The layer a new movie starts with, so there is always a layer to draw on and drop on. */
export function ensureLayer(movie: Movie, name: string): Movie {
  if (movie.tracks.length) return movie;
  return { ...movie, tracks: [makeTrack(name)] };
}
