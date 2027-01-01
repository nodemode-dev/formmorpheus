// The box a new Warp or Distort lane bends: what the content draws over its whole length, in its own picture space,
// kept on the lane (options bx, by, bw, bh) when the lane is made. A lane without one (an older movie's) still covers
// the whole rectangle (warp-draw.ts contentRect), so older movies draw as they did. Pure, no DOM: the ink of painted
// pictures comes from the caller.
import type { Content, KeyLane, Movie, Track } from './types';
import { animate } from './keys';
import { end } from './model';
import { srcFrame } from './retime';
import { stageBox } from './shape-ops';
import { memberMatrix } from './transform';
import { drawnInk, type InkOf, type R4 } from './ink';
import { boxOptions, contentRect, laneBox, unwarped, type Rect } from './warp-draw';
import { findDeep } from './character-ops';
import { updateAny } from './group-inner-ops';
import { updateFree } from './lock-ops';

const PAD = 2;
const MAX_SAMPLES = 480;
const MAX_DEPTH = 8;

function grow(a: R4 | null, b: R4 | null): R4 | null {
  if (!b) return a;
  return a ? [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])] : [b[0], b[1], b[2], b[3]];
}

/** A picture not decoded yet counts as its whole canvas, so the box never cuts into it. */
const orWhole = (ink: InkOf): InkOf => (id) => { const f = ink(id); return f === undefined ? [0, 0, 1, 1] : f; };

function leaf(m: Movie, c: Content, local: number, ink: InkOf, depth: number): R4 | null {
  const sb = stageBox(c, local + c.start, m);
  if (sb) { const x = m.width / 2 + sb.cx, y = m.height / 2 + sb.cy; return [x - sb.w / 2, y - sb.h / 2, x + sb.w / 2, y + sb.h / 2]; }
  switch (c.kind) {
    case 'image': case 'video': case 'text': {
      const r = contentRect(c, m);
      return [r.x, r.y, r.x + r.w, r.y + r.h];
    }
    case 'drawing': case 'vector': case 'flipbook': return drawnInk(m, c, local, ink) ?? null;
    case 'group': return depth < MAX_DEPTH ? members(m, c.tracks, srcFrame(c, local), ink, depth + 1) : null;
    default: return null;
  }
}

/** A group's members at its own frame `f`, each carried into the group's picture space by its own move and scale. */
function members(m: Movie, tracks: Track[], f: number, ink: InkOf, depth: number): R4 | null {
  let out: R4 | null = null;
  for (const t of tracks) {
    if (t.hidden) continue;
    const x = t.content.find((q) => f >= q.start && f < end(q));
    if (!x || x.hidden || x.kind === 'audio' || x.kind === 'adjust') continue;
    const b = leaf(m, x, f - x.start, ink, depth);
    if (!b) continue;
    const s = memberMatrix(m, x, f, animate(x, f - x.start));
    for (const [u, v] of [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]]) {
      const px = s[0] * u + s[2] * v + s[4], py = s[1] * u + s[3] * v + s[5];
      out = grow(out, [px, py, px, py]);
    }
  }
  return out;
}

/**
 * The box a Warp or Distort made now on `c` covers: the union of what it draws on every frame of the block (a
 * frame-by-frame drawing that changes size keeps one box, so a keyed bend does not jump from frame to frame),
 * whole pixels with 2 px to spare, inside the content's rectangle. Null for a picture, a video and text (their
 * rectangle already is their box), and for a block that draws nothing yet.
 */
export function warpBoxOf(m: Movie, c: Content, ink: InkOf): Rect | null {
  if (!draws(c)) return null;
  // a Warp and a Distort take the drawing as it was before either of them
  c = unwarped(c);
  const n = c.kind === 'drawing' ? 1 : Math.max(1, c.duration);
  const step = Math.max(1, Math.ceil(n / MAX_SAMPLES)), whole = orWhole(ink);
  let r: R4 | null = null;
  for (let f = 0; f < n; f += step) r = grow(r, leaf(m, c, f, whole, 0));
  if (n > 1 && (n - 1) % step) r = grow(r, leaf(m, c, n - 1, whole, 0));
  if (!r) return null;
  const o = contentRect(c, m);
  const x0 = Math.max(o.x, Math.floor(r[0]) - PAD), y0 = Math.max(o.y, Math.floor(r[1]) - PAD);
  const x1 = Math.min(o.x + o.w, Math.ceil(r[2]) + PAD), y1 = Math.min(o.y + o.h, Math.ceil(r[3]) + PAD);
  return x1 - x0 >= 1 && y1 - y0 >= 1 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

/** A block whose picture is what it draws, and not a rectangle of its own. */
const draws = (c: Content): boolean => c.kind === 'drawing' || c.kind === 'flipbook' || c.kind === 'vector' || c.kind === 'group' || c.kind === 'shape';
const bends = (l: KeyLane): boolean => l.kind === 'warp' || l.kind === 'distort';

/** What Warp or Distort already bends on another level of `id`: the groups around it, and what lies inside it. They go on a group or on what it holds, not on both. */
export function bentNear(m: Movie, id: string): Content[] {
  const f = findDeep(m, id), bent = (c: Content): boolean => !!c.keys?.some(bends);
  if (!f) return [];
  const inside = (tracks: Track[]): Content[] => tracks.flatMap((t) => t.content.flatMap((c) => [...(bent(c) ? [c] : []), ...(c.kind === 'group' ? inside(c.tracks) : [])]));
  return [...f.groups.filter(bent), ...(f.content.kind === 'group' ? inside(f.content.tracks) : [])];
}

/** Takes Warp and Distort off these blocks. */
export function unbend(m: Movie, ids: string[]): Movie {
  return ids.reduce((mv, id) => updateFree(mv, id, (c) => ({ ...c, keys: c.keys.filter((l) => !bends(l)) })), m);
}

function findIn(tracks: Track[], id: string): Content | null {
  for (const t of tracks) for (const c of t.content) {
    if (c.id === id) return c;
    if (c.kind === 'group') { const f = findIn(c.tracks, id); if (f) return f; }
  }
  return null;
}

/** Tracks already looked through: an edit makes new track objects along its path, so only those are walked again. */
const seen = new WeakSet<Track>();

/**
 * A commit hook: every Warp or Distort lane this commit added to a block that was already there gets its box. A lane
 * that was there before (an older movie's) is left on the whole rectangle; so is a pasted block's, which keeps its own.
 */
export function stampWarpBoxes(before: Movie, next: Movie, ink: InkOf): Movie {
  const want: Content[] = [];
  const walk = (tracks: Track[]): void => {
    for (const t of tracks) {
      if (seen.has(t)) continue;
      seen.add(t);
      for (const c of t.content) {
        if (c.kind === 'group') walk(c.tracks);
        if (c.keys?.some((l) => bends(l) && !laneBox(l))) want.push(c);
      }
    }
  };
  walk(next.tracks);
  let out = next;
  for (const c of want) {
    const was = findIn(before.tracks, c.id);
    if (!was) continue;
    const fresh = c.keys.filter((l) => bends(l) && !laneBox(l) && !was.keys?.some((q) => q.kind === l.kind));
    if (!fresh.length) continue;
    // nothing drawn yet: the whole rectangle, so that what is drawn later bends by its paths as well (a lane without a box bends a picture)
    const box = warpBoxOf(out, c, ink) ?? (draws(c) ? contentRect(c, out) : null);
    if (!box) continue;
    const kinds = new Set(fresh.map((l) => l.kind));
    try {
      out = updateAny(out, c.id, (x) => ({ ...x, keys: x.keys.map((l) => (kinds.has(l.kind) ? { ...l, options: { ...l.options, ...boxOptions(box) } } : l)) }));
    } catch { /* a locked track: the commit itself could not have touched it */ }
  }
  return out;
}
