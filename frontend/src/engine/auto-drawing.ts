// Auto Drawing: a new empty drawing made by drawing where the Playhead stands, in a Vector block's held drawing, or
// before or after the block (it grows to the Playhead). The choice is kept between sessions. The movie side is pure.
import type { VNode } from '@formai/vector/engine/types';
import { blockLocal } from './formvector-adapter';
import { updateAny, withinOwner } from './group-inner-ops';
import { end } from './model';
import { trimContent } from './ops';
import { isFrozen, isRetimed } from './retime';
import { heldBack, pathTo } from './split-around';
import { findContent } from './transform';
import type { Content, Movie } from './types';
import { drawingItems, emptyDrawing, insertDrawing, isBlankDrawing, vecIndexAt, vecStarts, withDoc, type VecDrawing, type VectorDoc } from './vector-doc';
import { isAnimated, keysOf, remapKeys } from './vector-keys';

/** 'empty': only where no drawing shows; 'held': also in the middle of a held drawing. */
export type AutoDrawing = 'off' | 'empty' | 'held';

export const AUTO_DRAWINGS: ReadonlyArray<AutoDrawing> = ['off', 'empty', 'held'];
const KEY = 'formmorpheus.auto-drawing';

let mode: AutoDrawing | null = null;
const watchers = new Set<(m: AutoDrawing) => void>();

export function autoDrawingMode(): AutoDrawing {
  if (mode) return mode;
  let kept: string | null = null;
  try { kept = localStorage.getItem(KEY); } catch { /* storage blocked: the first value */ }
  mode = AUTO_DRAWINGS.find((m) => m === kept) ?? 'held';
  return mode;
}

export function setAutoDrawingMode(m: AutoDrawing): void {
  if (m === autoDrawingMode()) return;
  mode = m;
  try { localStorage.setItem(KEY, m); } catch { /* storage blocked: the choice lasts this session */ }
  for (const fn of watchers) fn(m);
}

/** Runs `fn` whenever the choice changes; the answer stops it. */
export function onAutoDrawing(fn: (m: AutoDrawing) => void): () => void {
  watchers.add(fn);
  return () => { watchers.delete(fn); };
}

/**
 * What drawing at movie frame `frame` does to block `contentId`: the movie with the new empty drawing there, 'none' when
 * the drawing that shows is drawn into, or 'blocked' when there is nothing to draw into and none can be added.
 */
export function planAutoDrawing(movie: Movie, contentId: string, frame: number, how: AutoDrawing): Movie | 'none' | 'blocked' {
  const c = findContent(movie, contentId);
  if (c?.kind !== 'vector' || !c.vec?.frames.length || heldBack(movie, contentId)) return 'blocked';
  const groups = pathTo(movie.tracks, contentId).slice(0, -1).map((p) => p.c);
  if (!groups.every((g) => { const f = blockLocal(movie, g.id, frame); return f >= 0 && f < g.duration; })) return 'blocked';
  const local = blockLocal(movie, contentId, frame), inside = local >= 0 && local < c.duration;
  if (how === 'off' || (how === 'empty' && inside)) return inside ? 'none' : 'blocked';
  if (isRetimed(c) || isFrozen(c)) return 'blocked';
  if (inside && drawnInto(c, c.vec, local)) return 'none';
  // in a retimed or looping group the frame must be the first one that plays this frame of the block
  const before = blockLocal(movie, contentId, frame - 1), turned = groups.some((g) => isRetimed(g) || isFrozen(g));
  if (turned ? before >= local : before === local) return inside && !turned ? 'none' : 'blocked';
  if (inside) return addInside(movie, c, local);
  return local < 0 ? addBefore(movie, c, -local) : addAfter(movie, c, local);
}

/** The movie with the new empty drawing at `frame`, or null when nothing has to be added or nothing can be. */
export function autoDrawing(movie: Movie, contentId: string, frame: number, how: AutoDrawing): Movie | null {
  const plan = planAutoDrawing(movie, contentId, frame, how);
  return typeof plan === 'string' ? null : plan;
}

/** Whether the drawing at block frame `local` is drawn into as it is: it starts here, it is empty, or its points move
 *  (cut short it would lose its motion; it is not a frozen one). */
function drawnInto(c: Content, vec: VectorDoc, local: number): boolean {
  const src = local + c.offset, i = vecIndexAt(vec, src), f = vec.frames[i];
  return local === 0 || (i > 0 && src === vecStarts(vec)[i]) || isBlankDrawing(f) || moves(f);
}

const anyNode = (list: readonly VNode[], fn: (n: VNode) => boolean): boolean =>
  list.some((n) => fn(n) || ('children' in n && Array.isArray(n.children) && anyNode(n.children as VNode[], fn)));
const moves = (f: VecDrawing): boolean => anyNode(drawingItems(f), isAnimated);

/** Block `c`'s drawings counted from an offset of 0 or more: frames gained before the first drawing become its own. */
function squared(c: Content): { vec: VectorDoc; offset: number } {
  const vec = c.vec as VectorDoc;
  if (c.offset >= 0) return { vec, offset: c.offset };
  const by = -c.offset, first = vec.frames[0];
  return { vec: { ...vec, frames: [{ ...later(first, by), hold: Math.max(1, first.hold) + by }, ...vec.frames.slice(1)] }, offset: 0 };
}

/** Drawing `f` with its point keys `by` frames later. */
function later(f: VecDrawing, by: number): VecDrawing {
  if (!moves(f)) return f;
  const walk = (list: VNode[]): VNode[] => list.map((n) => {
    const kids = 'children' in n && Array.isArray(n.children) ? ({ ...n, children: walk(n.children as VNode[]) } as VNode) : n;
    return isAnimated(kids) ? remapKeys(kids, new Map(keysOf(kids).map((k) => [k.frame, k.frame + by]))) ?? kids : kids;
  });
  return { ...f, layers: walk(f.layers) as VecDrawing['layers'] };
}

const withVec = (movie: Movie, id: string, vec: VectorDoc, offset: number): Movie => updateAny(movie, id, (c) => ({ ...c, vec, offset }));

function addInside(movie: Movie, c: Content, local: number): Movie | 'blocked' {
  const { vec, offset } = squared(c), res = insertDrawing(vec, local + offset, false);
  if (!res) return 'blocked';
  return offset === c.offset ? withDoc(movie, c.id, () => res.doc) : withVec(movie, c.id, res.doc, offset);
}

/** The block begins `by` frames earlier, with a new drawing up to the one it began with; its keys stay on their movie frames. */
function addBefore(movie: Movie, c: Content, by: number): Movie | 'blocked' {
  const { vec, offset } = squared(c), i = vecIndexAt(vec, offset), at = vecStarts(vec)[i], cut = offset - at;
  const first = vec.frames[i];
  // a drawing whose own start is trimmed off loses that part, which its point keys are counted from
  if (cut > 0 && moves(first)) return 'blocked';
  const grown = withinOwner(movie, c.id, (m) => trimContent(m, c.id, 'start', -by));
  if (findContent(grown, c.id)?.start !== c.start - by) return 'blocked';
  const frames = [...vec.frames.slice(0, i), emptyDrawing(by, first.layers), { ...first, hold: Math.max(1, first.hold - cut) }, ...vec.frames.slice(i + 1)];
  return withVec(grown, c.id, { ...vec, frames }, at);
}

/** The block runs on to its own frame `local`: the last drawing ends where it ended, then nothing, then the new one. */
function addAfter(movie: Movie, c: Content, local: number): Movie | 'blocked' {
  const { vec, offset } = squared(c), stop = c.duration + offset, i = vecIndexAt(vec, stop - 1), last = vec.frames[i];
  const grown = withinOwner(movie, c.id, (m) => trimContent(m, c.id, 'end', local + 1 - c.duration));
  if (end(findContent(grown, c.id) ?? c) !== c.start + local + 1) return 'blocked';
  const gap = local - c.duration, hold = stop - vecStarts(vec)[i], blank = isBlankDrawing(last);
  const fresh = [...(gap > 0 && !blank ? [emptyDrawing(gap, last.layers)] : []), emptyDrawing(1, last.layers)];
  const frames = [...vec.frames.slice(0, i), { ...last, hold: hold + (blank ? gap : 0) }, ...fresh, ...vec.frames.slice(i + 1)];
  return withVec(grown, c.id, { ...vec, frames }, offset);
}
