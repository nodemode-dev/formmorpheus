// The movie cut at one block, for an editor that draws that block itself: what stacks under it, and what stacks over
// it, at every depth of groups around it. Layers of the other side are hidden, not removed, so parents, groups and the
// camera still find them. Pure; one pair is kept for each movie object, so the caches keyed on a movie stay valid.
import type { Content, Movie, Track } from './types';

const masks = (t: Track): boolean => t.content.length > 0 && t.content.every((c) => c.mask !== 'none');
const adjusts = (t: Track): boolean => t.content.length > 0 && t.content.every((c) => c.kind === 'adjust');
const holds = (t: Track, id: string): boolean => t.content.some((c) => c.id === id || (c.kind === 'group' && c.tracks.some((x) => holds(x, id))));
const hide = (t: Track): Track => (t.hidden ? t : { ...t, hidden: true });

function cut(tracks: Track[], id: string, over: boolean): Track[] {
  const at = tracks.findIndex((t) => holds(t, id));
  if (at < 0) return tracks;
  // the masks right above cut the block, or are cut to it: without it under them they would show whole
  let own = at;
  while (own > 0 && masks(tracks[own - 1])) own--;
  return tracks.map((t, i) => {
    if (i === at) {
      const direct = t.content.some((c) => c.id === id);
      if (direct) return over ? hide(t) : t;
      return { ...t, content: t.content.map((c): Content => (c.kind === 'group' && c.tracks.some((x) => holds(x, id)) ? { ...c, tracks: cut(c.tracks, id, over) } : c)) };
    }
    // an adjustment above filters what lies under it: it stays with the lower part
    const above = i < at && !adjusts(t);
    if (over) return above && i < own ? t : hide(t);
    return above ? hide(t) : t;
  });
}

let memo: { movie: Movie; id: string; under: Movie; over: Movie | null } | null = null;

const shows = (tracks: Track[]): boolean => tracks.some((t) => !t.hidden && t.content.some((c) => !c.hidden && (c.kind !== 'group' || shows(c.tracks))));

/** The movie under block `id`, and the movie over it (null when nothing is). */
export function splitAround(movie: Movie, id: string): { under: Movie; over: Movie | null } {
  if (memo && memo.movie === movie && memo.id === id) return memo;
  const over = cut(movie.tracks, id, true);
  memo = { movie, id, under: { ...movie, tracks: cut(movie.tracks, id, false) }, over: shows(over) ? { ...movie, tracks: over } : null };
  return memo;
}

/** The layers and blocks around block `id`, outermost first, its own included. */
export function pathTo(tracks: Track[], id: string): { track: Track; c: Content }[] {
  for (const t of tracks) for (const c of t.content) {
    if (c.id === id) return [{ track: t, c }];
    if (c.kind !== 'group') continue;
    const deeper = pathTo(c.tracks, id);
    if (deeper.length) return [{ track: t, c }, ...deeper];
  }
  return [];
}

/** What keeps block `id` from being edited where it is: a layer around it, or the block, that is hidden or locked. */
export function heldBack(movie: Movie, id: string): { why: 'hidden' | 'locked'; name: string; track: string | null; block: string | null } | null {
  const path = pathTo(movie.tracks, id);
  for (const { track, c } of path) {
    if (track.hidden) return { why: 'hidden', name: track.name, track: track.id, block: null };
    if (c.hidden) return { why: 'hidden', name: c.name, track: null, block: c.id };
  }
  for (const { track } of path) if (track.locked) return { why: 'locked', name: track.name, track: track.id, block: null };
  return null;
}
