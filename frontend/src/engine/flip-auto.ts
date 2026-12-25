// Auto Drawing in a Flipbook: a stroke in the middle of a held frame, or after the last frame, goes onto a new empty
// frame at the Playhead. The choice (off, empty, held) is the Vector drawings' own (auto-drawing.ts). Pure.
import type { AutoDrawing } from './auto-drawing';
import { blockLocal } from './formvector-adapter';
import { updateAny, withinOwner } from './group-inner-ops';
import { end, flipFrame, flipIndexAt, flipLength, flipStartOf } from './model';
import { OpError, trimContent } from './ops';
import { isFrozen, isRetimed } from './retime';
import { heldBack, pathTo } from './split-around';
import { findContent } from './transform';
import type { Content, FlipbookFrame, Movie } from './types';

const withFrames = (c: Content, row: number, frames: FlipbookFrame[]): Content =>
  ({ ...c, flip: c.flip.map((t, r) => (r === row ? { ...t, frames } : t)) });

/** The movie with the new empty frame and its place in the row, or null when the stroke goes into the open frame `index`.
 *  `blank` says that nothing is drawn on the open frame. */
export function planFlipDrawing(movie: Movie, id: string, row: number, index: number, frame: number, how: AutoDrawing, blank: boolean): { movie: Movie; index: number } | null {
  const c = findContent(movie, id), t = c?.kind === 'flipbook' ? c.flip[row] : undefined;
  if (!c || !t || how === 'off' || isRetimed(c) || isFrozen(c) || heldBack(movie, id)) return null;
  const groups = pathTo(movie.tracks, id).slice(0, -1).map((p) => p.c);
  if (!groups.every((g) => { const f = blockLocal(movie, g.id, frame); return f >= 0 && f < g.duration && !isRetimed(g) && !isFrozen(g); })) return null;
  const local = blockLocal(movie, id, frame), src = local + c.offset, total = flipLength(t);
  if (local < 0 || src < 0) return null;
  if (local >= c.duration) return c.flip.length === 1 && total === c.duration + c.offset ? addAfter(movie, c, local) : null;
  if (how !== 'held' || blank || flipIndexAt(t, src) !== index) return null;
  // a single frame that loops looks the same as one that is held to the block's end
  if (t.frames.length === 1 && total < c.duration + c.offset) {
    if (src === 0) return null;
    const frames = [{ ...t.frames[0], hold: src }, { ...flipFrame(), hold: c.duration + c.offset - src }];
    return { movie: updateAny(movie, id, (x) => withFrames(x, row, frames)), index: 1 };
  }
  const at = (src % total) - flipStartOf(t, index), held = t.frames[index];
  if (at <= 0) return null;
  const frames = [...t.frames.slice(0, index), { ...held, hold: at }, { ...flipFrame(), hold: held.hold - at }, ...t.frames.slice(index + 1)];
  return { movie: updateAny(movie, id, (x) => withFrames(x, row, frames)), index: index + 1 };
}

/** A block of one row runs on to its own frame `local`: empty frames up to it, then the new one. */
function addAfter(movie: Movie, c: Content, local: number): { movie: Movie; index: number } | null {
  let grown: Movie;
  try { grown = withinOwner(movie, c.id, (m) => trimContent(m, c.id, 'end', local + 1 - c.duration)); }
  catch (e) { if (e instanceof OpError) return null; throw e; }
  if (end(findContent(grown, c.id) ?? c) !== c.start + local + 1) return null;
  const frames = [...c.flip[0].frames, ...Array.from({ length: local + 1 - c.duration }, () => flipFrame())];
  return { movie: updateAny(grown, c.id, (x) => withFrames(x, 0, frames)), index: frames.length - 1 };
}
