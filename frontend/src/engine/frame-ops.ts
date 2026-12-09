// Frame editing at the Playhead (the Frames interface's Insert Frame and Remove Frame): time is added or taken out of a
// layer at one frame, so a block's keys and drawings after that frame and the blocks after it on the layer move with
// it. Pure; no DOM.
import type { Content, Movie, Track } from './types';
import { end, flipIndexAt, flipLength, flipStartOf, sortContent } from './model';
import { deleteKey, mapFrames } from './key-ops';
import { laneFrames } from './keys';
import { OpError, trimContent } from './ops';
import { isRetimed, srcFrame } from './retime';
import { vecIndexAt, vecStarts } from './vector';

function trackOf(movie: Movie, trackId: string): Track {
  const t = movie.tracks.find((x) => x.id === trackId);
  if (!t) throw new OpError('That track no longer exists.');
  if (t.locked) throw new OpError('Track is locked');
  return t;
}

function withTrack(movie: Movie, t: Track, content: Content[]): Movie {
  const tracks = movie.tracks.map((x) => (x.id === t.id ? { ...x, content: sortContent(content) } : x));
  let last = movie.duration;
  for (const c of content) last = Math.max(last, end(c));
  return { ...movie, tracks, duration: last };
}

/** The drawings of a block made `by` frames longer (or shorter) at content-local frame `local`: the one showing there holds longer. */
function stretchDrawings(c: Content, local: number, by: number): Content {
  if (isRetimed(c)) return c;
  const at = Math.floor(srcFrame(c, local));
  if (c.kind === 'vector' && c.vec) {
    const i = vecIndexAt(c.vec, at);
    // the last drawing holds to the block's end, so the block's own length is its hold
    if (i < 0 || i === c.vec.frames.length - 1) return c;
    const f = c.vec.frames[i];
    const frames = c.vec.frames.slice();
    if (f.hold + by >= 1) frames[i] = { ...f, hold: f.hold + by };
    else frames.splice(i, 1);
    return { ...c, vec: { ...c.vec, frames } };
  }
  if (c.kind === 'flipbook') {
    const flip = c.flip.map((row) => {
      if (at < 0 || at >= flipLength(row)) return row;
      const i = flipIndexAt(row, at);
      if (i < 0) return row;
      const f = row.frames[i];
      const frames = row.frames.slice();
      if (Math.max(1, f.hold) + by >= 1) frames[i] = { ...f, hold: Math.max(1, f.hold) + by };
      else if (frames.length > 1) frames.splice(i, 1);
      else return row;
      return { ...row, frames };
    });
    return { ...c, flip };
  }
  return c;
}

/**
 * Inserts `n` frames at movie frame `frame` in the block `id` that covers it: the block grows, its keys and drawings
 * after that frame move later, and so does everything after it on its layer. The movie grows when the layer passes its end.
 * Video and sound play their own frames, so they grow at their end instead.
 */
export function insertFrames(movie: Movie, id: string, frame: number, n = 1): Movie {
  const t = movie.tracks.find((x) => x.content.some((c) => c.id === id));
  if (!t) throw new OpError('That content no longer exists.');
  trackOf(movie, t.id);
  const c = t.content.find((x) => x.id === id) as Content;
  if (c.kind === 'video' || c.kind === 'audio') {
    const grown = trimContent(movie, id, 'end', n, true);
    const tr = grown.tracks.find((x) => x.id === t.id) as Track;
    return withTrack(grown, tr, tr.content);
  }
  const local = frame - c.start;
  if (local < 0 || local >= c.duration) throw new OpError('Put the Playhead over the block.');
  const grown = stretchDrawings(mapFrames({ ...c, duration: c.duration + n }, (f) => (f > local ? f + n : f)), local, n);
  return withTrack(movie, t, t.content.map((x) => (x.id === id ? grown : x.start > c.start ? { ...x, start: x.start + n } : x)));
}

/** The inverse of insertFrames: the frame at `frame` is taken out of the block and what follows moves one earlier. */
export function removeFrames(movie: Movie, id: string, frame: number, n = 1): Movie {
  const t = movie.tracks.find((x) => x.content.some((c) => c.id === id));
  if (!t) throw new OpError('That content no longer exists.');
  trackOf(movie, t.id);
  const c = t.content.find((x) => x.id === id) as Content;
  if (c.duration <= n) throw new OpError('A block keeps at least one frame. Delete it to take it out.');
  if (c.kind === 'video' || c.kind === 'audio') return trimContent(movie, id, 'end', -n, true);
  const local = frame - c.start;
  if (local < 0 || local >= c.duration) throw new OpError('Put the Playhead over the block.');
  // a key on the removed frame gives way to the one after it, which lands there
  const shrunk = stretchDrawings(mapFrames({ ...c, duration: c.duration - n }, (f) => (f > local ? Math.max(local, f - n) : f)), local, -n);
  return withTrack(movie, t, t.content.map((x) => (x.id === id ? shrunk : x.start > c.start ? { ...x, start: x.start - n } : x)));
}

/**
 * Remove Keyframe: the keys of block `id` at movie frame `frame` go, in every lane; in a Vector drawing or a Flipbook
 * the drawing that starts there goes too and the one before it holds over its frames. Throws when nothing starts there.
 */
export function removeKeyAt(movie: Movie, id: string, frame: number): Movie {
  const t = movie.tracks.find((x) => x.content.some((c) => c.id === id));
  if (!t) throw new OpError('That content no longer exists.');
  trackOf(movie, t.id);
  const c = t.content.find((x) => x.id === id) as Content;
  const local = frame - c.start;
  let next: Content = c;
  for (const lane of c.keys) if (laneFrames(lane).includes(local)) next = deleteKey(next, lane.kind, local);
  if (!isRetimed(c)) {
    const at = Math.floor(srcFrame(c, local));
    if (next.kind === 'vector' && next.vec) {
      const i = vecIndexAt(next.vec, at);
      const starts = vecStarts(next.vec);
      if (i > 0 && starts[i] === at) {
        const frames = next.vec.frames.slice();
        frames[i - 1] = { ...frames[i - 1], hold: frames[i - 1].hold + frames[i].hold };
        frames.splice(i, 1);
        next = { ...next, vec: { ...next.vec, frames } };
      }
    } else if (next.kind === 'flipbook') {
      next = {
        ...next,
        flip: next.flip.map((row) => {
          if (at <= 0 || at >= flipLength(row)) return row;
          const i = flipIndexAt(row, at);
          if (i <= 0 || flipStartOf(row, i) !== at) return row;
          const frames = row.frames.slice();
          frames[i - 1] = { ...frames[i - 1], hold: Math.max(1, frames[i - 1].hold) + Math.max(1, frames[i].hold) };
          frames.splice(i, 1);
          return { ...row, frames };
        }),
      };
    }
  }
  if (next === c) throw new OpError('No key or drawing starts at the Playhead on this block.');
  return { ...movie, tracks: movie.tracks.map((x) => (x.id === t.id ? { ...x, content: x.content.map((y) => (y.id === id ? next : y)) } : x)) };
}

/** Insert Frame on an empty cell: the block before it on the layer holds until that frame (as far as the next block allows). */
export function holdTo(movie: Movie, trackId: string, frame: number): Movie {
  const t = trackOf(movie, trackId);
  const items = sortContent(t.content);
  const before = items.filter((c) => end(c) <= frame);
  const prev = before[before.length - 1];
  if (!prev) throw new OpError('There is nothing before the Playhead on this layer to hold.');
  return trimContent(movie, prev.id, 'end', frame + 1 - end(prev), false);
}

/** Remove Frame on an empty cell: the blocks after it on the layer move one frame earlier. */
export function pullBack(movie: Movie, trackId: string, frame: number, n = 1): Movie {
  const t = trackOf(movie, trackId);
  const items = sortContent(t.content);
  const after = items.filter((c) => c.start > frame);
  if (!after.length) throw new OpError('There is nothing after the Playhead on this layer to pull back.');
  const gapStart = items.filter((c) => end(c) <= frame).reduce((m, c) => Math.max(m, end(c)), 0);
  const d = Math.min(n, after[0].start - gapStart);
  if (d <= 0) return movie;
  return { ...movie, tracks: movie.tracks.map((x) => (x.id === t.id ? { ...x, content: items.map((c) => (c.start > frame ? { ...c, start: c.start - d } : c)) } : x)) };
}
