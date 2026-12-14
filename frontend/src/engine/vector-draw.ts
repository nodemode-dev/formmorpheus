// Draws one drawing of a Vector block: fills, then strokes, each a filled path in movie pixels. Paths are made once
// per stroke or fill object (the model is immutable, so a changed item is a new object and gets a new path).
import type { VecFill, VecFrame, VecStroke } from './vector-types';
import { strokeRings } from './vector-brush';
import { drawPaths } from './vector-paths';
import { pathAt } from './vector-path-keys';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const paths = new WeakMap<VecStroke | VecFill, Path2D>();

export function pathOf(item: VecStroke | VecFill): Path2D {
  let p = paths.get(item);
  if (!p) {
    p = 'd' in item ? new Path2D(item.d) : ringsPath(strokeRings(item));
    paths.set(item, p);
  }
  return p;
}

/** A stroke's outline rings straight into a path, without writing and parsing an SVG path string. */
function ringsPath(rings: Array<Array<[number, number]>>): Path2D {
  const p = new Path2D();
  for (const r of rings) {
    if (r.length < 2) continue;
    p.moveTo(r[0][0], r[0][1]);
    for (let k = 1; k < r.length; k++) p.lineTo(r[k][0], r[k][1]);
    p.closePath();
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
