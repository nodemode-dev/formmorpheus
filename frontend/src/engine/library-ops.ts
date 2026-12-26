// The Library's saved items (Movie.library): actions, a block's keys to put on any block again, and drawings, a copy
// of a Vector drawing, Drawing or Flipbook block with all its drawings to place again. Pure; no DOM.
import type { Content, KeyKind, KeyLane, LibItem, Movie } from './types';
import { findContent } from './transform';
import { ACTION_MAX_FRAMES } from './types';
import { cloneContent, OpError, placeContent, updateContent } from './ops';
import { locate, uid } from './model';
import { pasteKeys, shifted } from './key-ops';
import { animate, laneFrames } from './keys';
import { freshIds } from './vector-doc';
import { placeRipple } from './frame-ops';

export const DRAWING_KINDS = new Set(['vector', 'drawing', 'flipbook']);

function withLibrary(movie: Movie, library: LibItem[]): Movie {
  const { library: _old, ...rest } = movie;
  return library.length ? { ...rest, library } : rest;
}

function top(movie: Movie, id: string): Content {
  const c = locate(movie, id)?.content ?? findContent(movie, id);
  if (!c) throw new OpError('That content no longer exists.');
  return c;
}

/**
 * The block's keys as a new action (Time Remap stays with its block); its first key becomes the action's frame 0.
 * With `only`, just those keys (each a lane and a frame of the block), so a few picked properties make the action.
 */
export function saveAction(movie: Movie, id: string, name: string, only?: { kind: KeyKind; frame: number; channel?: string }[]): { movie: Movie; item: LibItem } {
  const c = top(movie, id);
  const keep = (kind: KeyKind, ch: string, frame: number): boolean => !only || only.some((o) => o.kind === kind && o.frame === frame && (o.channel === undefined || o.channel === ch));
  const lanes = c.keys
    .filter((l) => l.kind !== 'time')
    .map((l) => {
      if (!only) return l;
      const channels: KeyLane['channels'] = {};
      for (const ch in l.channels) channels[ch] = l.channels[ch].filter((k) => keep(l.kind, ch, k.frame));
      return { ...l, channels };
    })
    .filter((l) => laneFrames(l).length);
  if (!lanes.length) throw new OpError('This block has no keys to save as an action. Insert a keyframe first.');
  const frames = lanes.flatMap((l) => laneFrames(l));
  const first = Math.min(...frames), last = Math.max(...frames);
  const moved: KeyLane[] = lanes.map((l) => {
    const channels: KeyLane['channels'] = {};
    for (const ch in l.channels) channels[ch] = l.channels[ch].map((k) => shifted(k, -first));
    return { ...JSON.parse(JSON.stringify(l)) as KeyLane, channels: JSON.parse(JSON.stringify(channels)) as KeyLane['channels'], expanded: false };
  });
  const item: LibItem = { id: uid('lib'), kind: 'action', name: name.trim().slice(0, 80) || c.name, length: Math.max(1, Math.min(ACTION_MAX_FRAMES, last - first)), lanes: moved };
  return { movie: withLibrary(movie, [...(movie.library ?? []), item]), item };
}

/** A copy of a drawing block (its drawings, canvas and look; not its keys or place in time). */
export function saveDrawing(movie: Movie, id: string, name: string): { movie: Movie; item: LibItem } {
  const c = top(movie, id);
  if (!DRAWING_KINDS.has(c.kind)) throw new OpError('Only a Vector drawing, a Drawing or a Flipbook can be saved as a drawing.');
  const copy = { ...cloneContent(c, 0), keys: [] as KeyLane[] };
  delete copy.parent;
  delete copy.parentBone;
  delete copy.transition;
  const item: LibItem = { id: uid('lib'), kind: 'drawing', name: name.trim().slice(0, 80) || c.name, content: copy };
  return { movie: withLibrary(movie, [...(movie.library ?? []), item]), item };
}

/** A copy of any block as a clip: its span, drawings and keys, to drop on a layer again as one piece. */
export function saveClip(movie: Movie, id: string, name: string): { movie: Movie; item: LibItem } {
  const c = top(movie, id);
  const copy = cloneContent(c, 0);
  delete copy.parent;
  delete copy.parentBone;
  delete copy.transition;
  const item: LibItem = { id: uid('lib'), kind: 'clip', name: name.trim().slice(0, 80) || c.name, content: copy };
  return { movie: withLibrary(movie, [...(movie.library ?? []), item]), item };
}

/**
 * A saved clip or drawing dropped on layer `trackId` at movie frame `frame`: it goes in there (or right after the
 * block under that frame) and the blocks after it on the layer move later to make room.
 */
export function dropLibItem(movie: Movie, itemId: string, trackId: string, frame: number): { movie: Movie; id: string } {
  const item = (movie.library ?? []).find((x) => x.id === itemId);
  if (!item || item.kind === 'action') throw new OpError('That clip is no longer in the Library.');
  const copy = cloneContent(item.content, Math.max(0, frame));
  if (copy.vec) copy.vec = freshIds(copy.vec);
  copy.name = item.name;
  return { movie: placeRipple(movie, trackId, copy, Math.max(0, frame)), id: copy.id };
}

/**
 * Puts a saved action on block `id` from its own frame `at`: its keys are pasted there, the block grows when the
 * action runs past its end, and a Move starts from where the block is at that frame (the path keeps its shape).
 */
export function applyLibAction(movie: Movie, itemId: string, id: string, at: number): Movie {
  const item = (movie.library ?? []).find((x) => x.id === itemId);
  if (!item || item.kind !== 'action') throw new OpError('That action is no longer in the Library.');
  return updateContent(movie, id, (c) => {
    let out: Content = c.kind === 'video' || c.kind === 'audio' ? c : { ...c, duration: Math.max(c.duration, at + item.length + 1) };
    const here = animate(c, Math.max(0, Math.min(c.duration - 1, at)));
    for (const lane of item.lanes) {
      const channels: KeyLane['channels'] = {};
      for (const ch in lane.channels) {
        const keys = lane.channels[ch];
        // the Move's place is relative: its first key lands where the block is now
        const shift = lane.kind === 'move' && (ch === 'x' || ch === 'y') && keys.length ? (ch === 'x' ? here.x : here.y) - keys[0].value : 0;
        channels[ch] = keys.map((k) => ({ ...k, value: k.value + shift }));
      }
      out = pasteKeys(out, { kind: lane.kind, span: item.length, channels }, at);
    }
    return out;
  });
}

/** A new block from a saved drawing at movie frame `frame` on track `trackId` (a new track when it does not fit there). */
export function placeDrawing(movie: Movie, itemId: string, trackId: string | null, frame: number, trackIndex = 0): { movie: Movie; id: string } {
  const item = (movie.library ?? []).find((x) => x.id === itemId);
  if (!item || item.kind !== 'drawing') throw new OpError('That drawing is no longer in the Library.');
  const copy = cloneContent(item.content, frame);
  if (copy.vec) copy.vec = freshIds(copy.vec);
  copy.name = item.name;
  const placed = placeContent(movie, trackId, copy, trackIndex);
  const last = copy.start + copy.duration;
  return { movie: last > placed.movie.duration ? { ...placed.movie, duration: last } : placed.movie, id: copy.id };
}

export function renameLibItem(movie: Movie, itemId: string, name: string): Movie {
  const clean = name.trim().slice(0, 80);
  if (!clean) throw new OpError('A Library item needs a name.');
  return withLibrary(movie, (movie.library ?? []).map((x) => (x.id === itemId ? { ...x, name: clean } : x)));
}

export function deleteLibItem(movie: Movie, itemId: string): Movie {
  return withLibrary(movie, (movie.library ?? []).filter((x) => x.id !== itemId));
}
