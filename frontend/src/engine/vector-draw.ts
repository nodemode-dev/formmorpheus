// Draws one drawing of a Vector block: fills, then strokes, each a filled path in movie pixels. Paths are made once
// per stroke or fill object (the model is immutable, so a changed item is a new object and gets a new path).
import type { VecFill, VecFrame, VecStroke } from './vector-types';
import { strokeD } from './vector';
import { drawPaths } from './vector-paths';
import { pathAt } from './vector-path-keys';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const paths = new WeakMap<VecStroke | VecFill, Path2D>();

export function pathOf(item: VecStroke | VecFill): Path2D {
  let p = paths.get(item);
  if (!p) {
    p = new Path2D('d' in item ? item.d : strokeD(item));
    paths.set(item, p);
  }
  return p;
}

/** `tint`, when given, paints every item in that colour (onion skins); `frame` is the frame of the drawing, for animated paths. */
export function drawVectorFrame(ctx: Ctx, f: VecFrame, tint?: string, frame?: number): void {
  const base = ctx.globalAlpha;
  for (const x of f.fills) {
    ctx.globalAlpha = base * (x.alpha ?? 1);
    ctx.fillStyle = tint ?? x.color;
    ctx.fill(pathOf(x), x.rule ?? 'evenodd');
  }
  ctx.globalAlpha = base;
  if (f.paths?.length) drawPaths(ctx, f.paths, tint, frame === undefined ? undefined : (p) => pathAt(p, frame));
  for (const s of f.strokes) {
    if (s.guide) continue;
    ctx.globalAlpha = base * (s.alpha ?? 1);
    ctx.fillStyle = tint ?? s.color;
    ctx.fill(pathOf(s), 'nonzero');
  }
  ctx.globalAlpha = base;
}
