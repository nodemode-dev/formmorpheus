// Canvas painting of a shape. The CPU raster is the one drawer: the GPU compositor takes its picture (render.ts needsCpu),
// so both paths and every export show the same pixels. No DOM.
import { bounds, outline, paintStops, rgbOf, trimmed, trimOutline, type ShapeVals, type Sub } from './shape';
import type { ShapeDef } from './shape-types';
import { rimPath, type Carry } from './mesh-draw';
import { cutsOf } from './bend-paths';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const css = (r: number, g: number, b: number, a: number): string => `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${Math.min(1, Math.max(0, a)).toFixed(4)})`;

function pathOf(subs: Sub[]): Path2D {
  const p = new Path2D();
  for (const s of subs) {
    const n = s.p.length / 2;
    if (n < 2) continue;
    p.moveTo(s.p[0], s.p[1]);
    for (let i = 1; i < n; i++) p.lineTo(s.p[i * 2], s.p[i * 2 + 1]);
    if (s.closed) p.closePath();
  }
  return p;
}

function fillStyle(ctx: Ctx, d: ShapeDef, v: ShapeVals, box: [number, number, number, number]): string | CanvasGradient | null {
  const f = d.fill;
  if (!f || v.fillA <= 0) return null;
  if (f.kind === 'solid') return css(v.fillR, v.fillG, v.fillB, v.fillA);
  const stops = paintStops(f);
  const w = Math.max(1, box[2] - box[0]), h = Math.max(1, box[3] - box[1]);
  const cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2;
  let g: CanvasGradient;
  if (f.kind === 'linear') {
    const a = (v.ga * Math.PI) / 180, dx = Math.cos(a), dy = Math.sin(a);
    const L = (Math.abs(dx) * w + Math.abs(dy) * h) / 2;
    g = ctx.createLinearGradient(cx - dx * L, cy - dy * L, cx + dx * L, cy + dy * L);
  } else {
    const gx = cx + v.gcx * (w / 2), gy = cy + v.gcy * (h / 2);
    g = ctx.createRadialGradient(gx, gy, 0, gx, gy, Math.max(w, h) / 2);
  }
  // stop positions are keyable; they stay in order so a crossing pair cannot throw
  let last = 0;
  stops.forEach((s, i) => {
    const o = Math.min(1, Math.max(last, v[`o${i}`] ?? s.o));
    last = o;
    // the stop's color may be keyed (channels g<i>R, G, B); resolved values always carry it
    const sc = rgbOf(s.color);
    const r = v[`g${i}R`] ?? sc[0], gg = v[`g${i}G`] ?? sc[1], b = v[`g${i}B`] ?? sc[2];
    g.addColorStop(o, css(r, gg, b, (s.alpha ?? 1) * v.fillA));
  });
  return g;
}

/** A fill that covers fully: a solid or gradient whose every color is opaque. */
function opaqueFill(d: ShapeDef, v: ShapeVals): boolean {
  const f = d.fill;
  if (!f || v.fillA < 1) return false;
  return f.kind === 'solid' || paintStops(f).every((s) => (s.alpha ?? 1) >= 1);
}

/**
 * An inside or outside stroke drawn in a layer the size of what it covers on screen, then copied onto `ctx`. The layer
 * gets `ctx`'s transform and stroke settings; `line` is stroked at the width already set (twice the stroke), `shape`
 * is the closed outline. With an opaque `fill`, the fill is painted in the same layer: inside, the stroke goes over the
 * fill only where the fill is (source-atop), so its outer edge takes the fill's smooth edge; outside, the fill goes
 * over the stroke, so its edge blends into the stroke and not into what is behind.
 */
function edgeStroke(ctx: Ctx, align: 'inside' | 'outside', shape: Path2D, line: Path2D, box: [number, number, number, number], w: number, fill: string | CanvasGradient | null): void {
  const m = ctx.getTransform();
  const pad = (align === 'outside' ? w * 2 : 0) + 4;
  const xs: number[] = [], ys: number[] = [];
  for (const [x, y] of [[box[0] - pad, box[1] - pad], [box[2] + pad, box[1] - pad], [box[0] - pad, box[3] + pad], [box[2] + pad, box[3] + pad]]) {
    xs.push(m.a * x + m.c * y + m.e);
    ys.push(m.b * x + m.d * y + m.f);
  }
  const cw = ctx.canvas.width, ch = ctx.canvas.height;
  const x0 = Math.max(0, Math.floor(Math.min(...xs))), y0 = Math.max(0, Math.floor(Math.min(...ys)));
  const x1 = Math.min(cw, Math.ceil(Math.max(...xs))), y1 = Math.min(ch, Math.ceil(Math.max(...ys)));
  if (x1 <= x0 || y1 <= y0) return;
  const layer: OffscreenCanvas | HTMLCanvasElement = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(x1 - x0, y1 - y0) : Object.assign(document.createElement('canvas'), { width: x1 - x0, height: y1 - y0 });
  const g = layer.getContext('2d') as Ctx | null;
  if (!g) return;
  g.setTransform(m.a, m.b, m.c, m.d, m.e - x0, m.f - y0);
  g.strokeStyle = ctx.strokeStyle;
  g.lineWidth = ctx.lineWidth;
  g.lineCap = ctx.lineCap;
  g.lineJoin = ctx.lineJoin;
  g.miterLimit = ctx.miterLimit;
  g.setLineDash(ctx.getLineDash());
  g.lineDashOffset = ctx.lineDashOffset;
  if (align === 'inside') {
    if (fill) {
      g.fillStyle = fill;
      g.fill(shape);
      g.globalCompositeOperation = 'source-atop';
      g.stroke(line);
    } else {
      g.stroke(line);
      g.globalCompositeOperation = 'destination-in';
      g.fillStyle = '#000';
      g.fill(shape);
    }
  } else if (fill) {
    g.stroke(line);
    g.fillStyle = ctx.strokeStyle;
    g.fill(shape);
    g.fillStyle = fill;
    g.fill(shape);
  } else {
    g.stroke(line);
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = '#000';
    g.fill(shape);
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(layer, x0, y0);
  ctx.restore();
}

/** The longest piece of an outline that goes as a straight line where it is bent. */
const STEP = 6;

/** Outlines bent by a Mesh, a Warp or a Distort, whose places count from the corner of the movie and not from its centre (cx, cy). */
const bentBy = (subs: Sub[], by: Carry, cx: number, cy: number): Sub[] => subs.map(({ p, closed }) => {
  const n = p.length / 2, out: number[] = [], q = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    const a = i * 2, b = ((i + 1) % n) * 2, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], cuts = i === n - 1 && !closed ? 1 : Math.max(1, Math.ceil(Math.hypot(dx, dy) / STEP));
    for (let k = 0; k < cuts; k++) { by.to(p[a] + (dx * k) / cuts + cx, p[a + 1] + (dy * k) / cuts + cy, q); out.push(q[0] - cx, q[1] - cy); }
  }
  return { p: out, closed };
});

/**
 * Draws the shape centred on the movie centre. `ctx` already carries the content's transform in movie pixels.
 * `maskOnly` paints the closed shape in opaque white (an Adjustment's mask) and nothing else. `by`: what bends its
 * outline, one after the other; the line is drawn along it afterwards, as wide as it is.
 */
export function paintShape(ctx: Ctx, d: ShapeDef, v: ShapeVals, movie: { width: number; height: number }, maskOnly = false, solid = false, by: Carry[] = []): void {
  // a Solid with no size of its own fills the movie
  if (solid && (v.w <= 0 || v.h <= 0)) v = { ...v, w: v.w > 0 ? v.w : movie.width, h: v.h > 0 ? v.h : movie.height };
  let subs = outline(d, v);
  for (const one of by) {
    const r = one.on && bounds(subs);
    if (r && !one.on?.({ x: r[0] + movie.width / 2, y: r[1] + movie.height / 2, w: r[2] - r[0], h: r[3] - r[1] })) { if (one.only) return; continue; }
    if (!one.still) subs = bentBy(subs, one, movie.width / 2, movie.height / 2);
  }
  if (!subs.length) return;
  const box = bounds(subs) ?? [-v.w / 2, -v.h / 2, v.w / 2, v.h / 2];
  ctx.save();
  for (const rim of cutsOf(by)) ctx.clip(rimPath(rim));
  ctx.translate(movie.width / 2, movie.height / 2);
  const closed = subs.filter((s) => s.closed);
  if (maskOnly) {
    if (closed.length) { ctx.fillStyle = '#ffffff'; ctx.fill(pathOf(closed)); }
    ctx.restore();
    return;
  }
  const fs = closed.length ? fillStyle(ctx, d, v, box) : null;
  const st = d.stroke;
  const stroking = !!st && v.strokeW > 0 && v.strokeA > 0;
  const cutAt = stroking && trimmed(v);
  const lines = stroking ? (cutAt ? trimOutline(subs, v) : subs) : [];
  const edge = st && lines.length && !cutAt && closed.length === subs.length ? st.align ?? 'center' : 'center';
  // an opaque fill under an inside or outside stroke is painted with the stroke, in one layer, so no seam shows between them
  const fillWithStroke = edge !== 'center' && !!fs && opaqueFill(d, v);
  if (fs && !fillWithStroke) { ctx.fillStyle = fs; ctx.fill(pathOf(closed)); }
  if (st && stroking) {
    const runs = lines;
    if (runs.length) {
      const align = edge;
      ctx.strokeStyle = css(v.strokeR, v.strokeG, v.strokeB, v.strokeA);
      ctx.lineCap = st.cap ?? 'butt';
      ctx.lineJoin = st.join ?? 'miter';
      ctx.miterLimit = st.miter ?? 4;
      if (v.dash > 0) { ctx.setLineDash([v.dash, Math.max(0, v.gap)]); ctx.lineDashOffset = v.dashOffset; }
      const p = pathOf(runs);
      if (align === 'center') {
        ctx.lineWidth = v.strokeW;
        ctx.stroke(p);
      } else {
        // inside / outside: stroke twice as wide and keep the half on the wanted side of the outline, by compositing
        // with the filled outline in a layer (smooth edges), not by clipping (a clip's edge is not always smoothed)
        ctx.lineWidth = v.strokeW * 2;
        edgeStroke(ctx, align, pathOf(subs), p, box, v.strokeW, fillWithStroke ? fs : null);
      }
      if (v.dash > 0) ctx.setLineDash([]);
    }
  }
  ctx.restore();
}

/** Diagonal half-light half-dark tile that stands for an Adjustment block in thumbnails. */
export function paintAdjustGlyph(ctx: Ctx, w: number, h: number): void {
  ctx.save();
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#26262c');
  g.addColorStop(0.5, '#8a8a96');
  g.addColorStop(1, '#ececf2');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}
