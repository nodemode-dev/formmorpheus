// Where content plays in movie time, at any depth of groups: the frames it can be seen at, the frame inside its own
// time for a movie frame, and the block of a layer that a pick of that layer means. Pure, no DOM.
import { ownerGroup } from './group-inner-ops';
import { trackById } from './layer-ops';
import { end } from './model';
import { findContent } from './transform';
import type { Content, Movie, Track } from './types';

/** Movie frames from `from` up to (not including) `to`. */
export interface Span { from: number; to: number }

/** The groups around `id`, outermost first (none for a top-level block). */
function groupsAround(tracks: Track[], id: string): Content[] {
  const out: Content[] = [];
  for (let g = ownerGroup(tracks, id); g; g = ownerGroup(tracks, g.id)) out.unshift(g);
  return out;
}

/** The frame of `id`'s own tracks (the frame its `start` is counted in) that movie frame `frame` plays. */
export function localFrame(m: Movie, id: string, frame: number): number {
  let f = frame;
  for (const g of groupsAround(m.tracks, id)) f = f - g.start + g.offset;
  return f;
}

/** The movie frames at which `id` can be seen: its own frames, cut to the window of each group around it. */
export function spanOf(m: Movie, id: string): Span | null {
  const c = findContent(m, id);
  if (!c) return null;
  let from = c.start, to = end(c);
  const gs = groupsAround(m.tracks, id);
  for (let i = gs.length - 1; i >= 0; i--) {
    const g = gs[i];
    from = Math.max(from, g.offset);
    to = Math.min(to, g.offset + g.duration);
    from = from - g.offset + g.start;
    to = to - g.offset + g.start;
  }
  return to > from ? { from, to } : null;
}

/** The block of layer `trackId` a pick of the layer means: the one at movie frame `frame`, else the nearest one. */
export function blockOfLayer(m: Movie, trackId: string, frame: number): Content | null {
  const tr = trackById(m, trackId);
  if (!tr || !tr.content.length) return null;
  let best: Content | null = null, gap = Infinity;
  for (const c of tr.content) {
    const s = spanOf(m, c.id);
    if (!s) continue;
    const d = frame < s.from ? s.from - frame : frame >= s.to ? frame - s.to + 1 : 0;
    if (d < gap) { gap = d; best = c; }
    if (d === 0) break;
  }
  return best;
}

/** The frame a pick of `span` moves the Playhead to: none when it stays (`outside`: the Playhead is already in it). */
export function followFrame(span: Span, frame: number, rule: 'outside' | 'middle' | 'off'): number | null {
  if (rule === 'off') return null;
  const mid = Math.floor((span.from + span.to - 1) / 2);
  if (rule === 'middle') return mid === frame ? null : mid;
  return frame >= span.from && frame < span.to ? null : mid;
}
