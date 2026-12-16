// Whether a Vector block paints a point of its picture space: its fills, brush strokes and paths tested against the
// same Path2D objects the renderer fills (engine/vector-draw.ts, engine/vector-paths.ts), on one small reused context.
// The Stage picks a Vector drawing only where it draws, so what lies in the empty parts of its box stays reachable.
import type { Content } from '../engine/types';
import { pathOf } from '../engine/vector-draw';
import { pathCache } from '../engine/vector-paths';
import { pathAt } from '../engine/vector-path-keys';
import { vectorFrameAt } from '../engine/vector-bounds';
import { hasObjLayers, objOf, objState } from '../engine/vector-objects';

let probe: OffscreenCanvasRenderingContext2D | null = null;

function ctx(): OffscreenCanvasRenderingContext2D | null {
  if (probe) return probe;
  if (typeof OffscreenCanvas === 'undefined') return null;
  probe = new OffscreenCanvas(1, 1).getContext('2d');
  return probe;
}

/** The point and eight around it at distance `slop`, so a thin line can be hit near it. */
function around(x: number, y: number, slop: number): Array<[number, number]> {
  if (slop <= 0) return [[x, y]];
  const d = slop * Math.SQRT1_2;
  return [[x, y], [x + slop, y], [x - slop, y], [x, y + slop], [x, y - slop], [x + d, y + d], [x - d, y + d], [x + d, y - d], [x - d, y - d]];
}

/**
 * Whether the Vector block `c` paints the point (x, y) of its picture space (movie pixels from the movie's top-left) at its
 * own local frame `local`, within `slop` movie pixels. Content of another kind, or no 2D context: true (its box decides).
 */
export function vectorPaints(c: Content, local: number, x: number, y: number, slop: number): boolean {
  const at = vectorFrameAt(c, local);
  if (!at) return c.kind !== 'vector';
  const g = ctx();
  if (!g) return true;
  const pts = around(x, y, slop);
  const hit = (p: Path2D, rule: CanvasFillRule): boolean => pts.some(([u, v]) => g.isPointInPath(p, u, v, rule));
  const f = at.frame, doc = c.vec;
  const shown = (x: { obj?: string }): boolean => !doc || !hasObjLayers(doc) || !objState(doc, objOf(doc, x)).hidden;
  for (const fill of f.fills) if (shown(fill) && hit(pathOf(fill), fill.rule ?? 'evenodd')) return true;
  for (const s of f.strokes) if (!s.guide && shown(s) && hit(pathOf(s), 'nonzero')) return true;
  for (const p of f.paths ?? []) {
    if (!shown(p)) continue;
    const anchors = p.keys?.length ? pathAt(p, at.t) : p.pts;
    if (anchors.length < 2) continue;
    const path = pathCache(p, anchors);
    if (p.closed && p.fill && hit(path, 'nonzero')) return true;
    if (p.stroke) {
      g.lineWidth = (p.width ?? 4) * (p.closed && p.align && p.align !== 'center' ? 2 : 1) + slop * 2;
      g.lineCap = p.cap ?? 'round';
      g.lineJoin = p.join ?? 'round';
      if (g.isPointInStroke(path, x, y)) return true;
    }
  }
  return false;
}
