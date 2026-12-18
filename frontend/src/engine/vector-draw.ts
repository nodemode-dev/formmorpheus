// Draws one drawing of a Vector block: fills, then strokes, each a filled path in movie pixels. Paths are made once
// per stroke or fill object (the model is immutable, so a changed item is a new object and gets a new path).
import type { VecFill, VecFrame, VecStroke, VectorDoc } from './vector-types';
import { strokeRings } from './vector-brush';
import { drawPaths } from './vector-paths';
import { pathAt } from './vector-path-keys';
import { hasObjLayers, paintTree, type PaintNode } from './vector-objects';
import { styleMap, type Pal } from './vector-palette';
import { drawStyledStroke, fillArea, fillBox, linked } from './vector-style-draw';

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

/**
 * `tint`, when given, paints every item in that colour (onion skins); `frame` is the frame of the drawing, for animated
 * paths; `doc`, the block's drawings, brings its object layers: hidden ones left out, clipping ones masked. `pal` is
 * the palette as it is at this frame (keyed colors applied, engine/vector-palette.ts paletteAt); absent: the doc's own.
 */
export function drawVectorFrame(ctx: Ctx, f: VecFrame, tint?: string, frame?: number, doc?: VectorDoc, pal?: Pal): void {
  const p = pal ?? styleMap(doc);
  if (doc && hasObjLayers(doc)) { paintNodes(ctx, paintTree(doc, f), tint, frame, p); return; }
  drawItems(ctx, f, tint, frame, p);
}

interface Surface { canvas: OffscreenCanvas | HTMLCanvasElement; ctx: Ctx }

function surfaceFor(ctx: Ctx): Surface {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  const canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const s = canvas.getContext('2d') as Ctx;
  s.setTransform(ctx.getTransform());
  return { canvas, ctx: s };
}

function blit(ctx: Ctx, from: Surface): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(from.canvas, 0, 0);
  ctx.restore();
}

function paintNode(ctx: Ctx, n: PaintNode, tint?: string, frame?: number, pal?: Pal): void {
  if (n.frame) drawItems(ctx, n.frame, tint, frame, pal);
  else paintNodes(ctx, n.children, tint, frame, pal);
}

/** Siblings bottom first; a clipping one shows only where the nearest one below without clip draws. */
function paintNodes(ctx: Ctx, nodes: PaintNode[], tint?: string, frame?: number, pal?: Pal): void {
  let base: Surface | null = null;
  for (let k = 0; k < nodes.length; k++) {
    const n = nodes[k];
    if (!n.clip || !base) {
      if (nodes[k + 1]?.clip) {
        base = surfaceFor(ctx);
        paintNode(base.ctx, n, tint, frame, pal);
        blit(ctx, base);
      } else {
        paintNode(ctx, n, tint, frame, pal);
        base = null;
      }
      continue;
    }
    const s = surfaceFor(ctx);
    paintNode(s.ctx, n, tint, frame, pal);
    s.ctx.save();
    s.ctx.setTransform(1, 0, 0, 1, 0, 0);
    s.ctx.globalAlpha = 1;
    s.ctx.globalCompositeOperation = 'destination-in';
    s.ctx.drawImage(base.canvas, 0, 0);
    s.ctx.restore();
    blit(ctx, s);
  }
}

function drawItems(ctx: Ctx, f: VecFrame, tint?: string, frame?: number, pal?: Pal): void {
  const base = ctx.globalAlpha;
  for (const x of f.fills) {
    const s = linked(pal, x.style);
    if (s === 'none') continue;
    ctx.globalAlpha = base * (x.alpha ?? 1) * (s?.alpha ?? 1);
    fillArea(ctx, pathOf(x), x.rule ?? 'evenodd', s, x.color, () => fillBox(x), tint);
  }
  ctx.globalAlpha = base;
  if (f.paths?.length) drawPaths(ctx, f.paths, tint, frame === undefined ? undefined : (p) => pathAt(p, frame), pal);
  for (const st of f.strokes) {
    if (st.guide) continue;
    const s = linked(pal, st.style);
    if (s === 'none') continue;
    ctx.globalAlpha = base * (st.alpha ?? 1) * (s?.alpha ?? 1);
    drawStyledStroke(ctx, st, s, () => pathOf(st), tint);
  }
  ctx.globalAlpha = base;
}
