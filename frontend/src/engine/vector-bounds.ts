// What a Vector block draws at a frame, as a box in its picture space (movie pixels from the movie's top-left, before
// the block's own move, scale and turn): the union of its fills, brush strokes and paths, lines included. The Stage's
// box, its hit tests and a group's hugged box all read it, so a small drawing is not a frame-sized target.
import type { Content } from './types';
import type { VecFrame, VecPath } from './vector-types';
import { fillBounds, strokeBounds, vecIndexAt, vecStarts } from './vector';
import { pathBox } from './vector-paths';
import { pathAt } from './vector-path-keys';
import { srcFrame } from './retime';

/** x0, y0, x1, y1 in movie pixels. */
export type Box4 = [number, number, number, number];

/** How far a path's line reaches past its centre line: half its width (all of it outside the edge), more for square ends and mitred corners. */
function linePad(p: VecPath): number {
  if (!p.stroke) return 0;
  const w = p.width ?? 4;
  const side = p.closed && p.align && p.align !== 'center' ? p.align : 'center';
  if (side === 'inside') return 0;
  const reach = side === 'outside' ? w : w / 2;
  // a square end reaches out by half the width along the line; a mitred corner up to the miter limit (10) on sharp turns, held to 2 here
  return reach * ((p.cap === 'square' || p.join === 'miter') ? 2 : 1);
}

const kept = new WeakMap<VecFrame, Map<number, Box4 | null>>();

/** The box of one drawing of a Vector block at time `t` (the time its animated paths are posed at); null when it draws nothing. */
export function vecFrameBox(f: VecFrame, t: number): Box4 | null {
  // only animated paths change with time, so a drawing without them is worked out once
  const timed = !!f.paths?.some((p) => p.keys?.length);
  const at = timed ? t : 0;
  let byT = kept.get(f);
  if (!byT) { byT = new Map(); kept.set(f, byT); }
  const have = byT.get(at);
  if (have !== undefined) return have;
  let out: Box4 | null = null;
  const add = (x0: number, y0: number, x1: number, y1: number): void => {
    if (!Number.isFinite(x0) || !Number.isFinite(y0) || !Number.isFinite(x1) || !Number.isFinite(y1)) return;
    out = out ? [Math.min(out[0], x0), Math.min(out[1], y0), Math.max(out[2], x1), Math.max(out[3], y1)] : [x0, y0, x1, y1];
  };
  for (const x of f.fills) { const b = fillBounds(x); if (b) add(b.x, b.y, b.x + b.w, b.y + b.h); }
  for (const s of f.strokes) {
    if (s.guide) continue;
    const b = strokeBounds(s);
    if (b) add(b.x, b.y, b.x + b.w, b.y + b.h);
  }
  for (const p of f.paths ?? []) {
    const pts = p.keys?.length ? pathAt(p, at) : p.pts;
    if (pts.length < 2 || (!p.stroke && !(p.closed && p.fill))) continue;
    const b = pathBox(pts, p.closed);
    if (!b) continue;
    const pad = linePad(p);
    add(b.x - pad, b.y - pad, b.x + b.w + pad, b.y + b.h + pad);
  }
  if (byT.size > 64) byT.clear();
  byT.set(at, out);
  return out;
}

/** The drawing a Vector block shows at its own local frame `local`, with the time its paths are posed at, as the renderer picks them. */
export function vectorFrameAt(c: Content, local: number): { frame: VecFrame; t: number } | null {
  if (c.kind !== 'vector' || !c.vec) return null;
  const src = srcFrame(c, local), i = vecIndexAt(c.vec, src);
  if (i < 0) return null;
  return { frame: c.vec.frames[i], t: src - vecStarts(c.vec)[i] };
}

/** What a Vector block draws at its own local frame `local`; null for other content and for a blank drawing. */
export function vectorBox(c: Content, local: number): Box4 | null {
  const at = vectorFrameAt(c, local);
  return at ? vecFrameBox(at.frame, at.t) : null;
}
