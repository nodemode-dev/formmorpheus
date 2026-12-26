// The weights of a bone over what it moves, in color: blue where it moves nothing through green to red where it moves
// all. Every drawing, layer or shape is colored as a small picture at rest, which is laid through its mesh as its own
// picture is, so the colors keep to its outline at any pose and what lies on top covers what lies below.
import { skinQuads, weightAt, type Skin } from '../engine/bones';
import type { Cover } from '../engine/bone-ground';
import { drawTriangles } from '../engine/warp-draw';
import type { Shown } from './bones-bind';

type Ctx = CanvasRenderingContext2D;

/** How strongly the colors cover the picture. */
const STRENGTH = 0.8;
const STEPS = 256;

export const heat = (w: number): string => `hsl(${Math.round(240 * (1 - Math.min(1, Math.max(0, w))))} 85% 50%)`;

/** The colors as bytes, red, green and blue to a step. */
const HEAT = ((): Uint8Array => {
  const out = new Uint8Array(STEPS * 3);
  for (let i = 0; i < STEPS; i++) {
    const h = 4 * (1 - i / (STEPS - 1)), c = 0.85, x = c * (1 - Math.abs((h % 2) - 1)), m = 0.5 - c / 2, [r, g, b] = h < 1 ? [c, x, 0] : h < 2 ? [x, c, 0] : h < 3 ? [0, c, x] : [0, x, c];
    out[i * 3] = Math.round((r + m) * 255); out[i * 3 + 1] = Math.round((g + m) * 255); out[i * 3 + 2] = Math.round((b + m) * 255);
  }
  return out;
})();

/** Longest side of a colored picture. */
const LONG = 512;
interface Painted { bone: number; sole: number; cover: string; cv: OffscreenCanvas; k: number }
const kept = new WeakMap<Skin, Painted>();

/** What a skin covers at rest in the colors of a bone's weights; clear where the picture has nothing drawn. */
function picture(skin: Skin, bone: number, sole: number, cover: Cover | null): Painted {
  const have = kept.get(skin), id = cover?.key ?? '';
  if (have && have.bone === bone && have.sole === sole && have.cover === id) return have;
  const { cols, rows } = skin, end = skin.rx.length - 1, x0 = skin.rx[0], y0 = skin.ry[0], w = Math.max(1e-6, skin.rx[end] - x0), h = Math.max(1e-6, skin.ry[end] - y0);
  // as fine as the ink is known, or else a few pixels to a cell
  const k = Math.min(LONG / Math.max(w, h), cover ? cover.mask.w / cover.box.w : (6 * cols) / w), pw = Math.max(1, Math.ceil(w * k)), ph = Math.max(1, Math.ceil(h * k));
  const of = Float32Array.from({ length: skin.rx.length }, (_, v) => (sole >= 0 ? +(sole === bone) : weightAt(skin, bone, v))), img = new ImageData(pw, ph), px = img.data;
  // a cell of the ink counts as full when anything is in it: its neighbours tell a soft edge from a hard one
  const soft = (a: number, b: number): number => {
    const { w: mw, h: mh, on } = (cover as Cover).mask;
    if (a < 0 || b < 0 || a >= mw || b >= mh || !on[b * mw + a]) return 0;
    let n = 0;
    for (let q = Math.max(0, b - 1); q <= Math.min(mh - 1, b + 1); q++) for (let r = Math.max(0, a - 1); r <= Math.min(mw - 1, a + 1); r++) n += on[q * mw + r];
    return Math.min(255, Math.round(n * 38));
  };
  for (let y = 0; y < ph; y++) {
    const v0 = Math.min(rows - 1e-6, ((y + 0.5) / (h * k)) * rows), j = Math.floor(v0), v = v0 - j;
    for (let x = 0; x < pw; x++) {
      const p = (y * pw + x) * 4, full = cover ? soft(Math.floor(((x0 + (x + 0.5) / k - cover.box.x) * cover.mask.w) / cover.box.w), Math.floor(((y0 + (y + 0.5) / k - cover.box.y) * cover.mask.h) / cover.box.h)) : 255;
      if (!full) continue;
      const u0 = Math.min(cols - 1e-6, ((x + 0.5) / (w * k)) * cols), i = Math.floor(u0), u = u0 - i, a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
      // the two triangles of a cell, as the picture itself is laid through them
      const t = u + v <= 1 ? of[a] + u * (of[b] - of[a]) + v * (of[c] - of[a]) : of[d] + (1 - u) * (of[c] - of[d]) + (1 - v) * (of[b] - of[d]);
      const s = Math.min(STEPS - 1, Math.max(0, Math.round(t * (STEPS - 1)))) * 3;
      px[p] = HEAT[s]; px[p + 1] = HEAT[s + 1]; px[p + 2] = HEAT[s + 2]; px[p + 3] = full;
    }
  }
  const cv = new OffscreenCanvas(pw, ph);
  (cv.getContext('2d') as OffscreenCanvasRenderingContext2D).putImageData(img, 0, 0);
  const out: Painted = { bone, sole, cover: id, cv, k };
  kept.set(skin, out);
  return out;
}

/** The way from the block's own space to the canvas, in its pixels. */
export type Place = (x: number, y: number) => [number, number];

function drawMesh(ctx: Ctx, { skin, pts, sole, cover, edge, lines }: NonNullable<Shown['mesh']>, bone: number, place: Place, dot: number): void {
  const { cv, k } = picture(skin, bone, sole, cover), n = skin.rx.length, at = new Float32Array(n * 2), x0 = skin.rx[0], y0 = skin.ry[0];
  for (let v = 0; v < n; v++) { const [x, y] = place(pts[v * 2], pts[v * 2 + 1]); at[v * 2] = x; at[v * 2 + 1] = y; }
  ctx.save();
  if (edge) {
    // a shape has an outline of its own
    ctx.beginPath();
    for (const e of edge) { for (let i = 0; i < e.length; i += 2) { const [x, y] = place(e[i], e[i + 1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.closePath(); }
    ctx.clip();
  }
  const quads = skinQuads(skin, at);
  for (let i = 0; i < quads.length; i += 12) for (let c = 0; c < 6; c += 2) { quads[i + c] -= x0; quads[i + c + 1] -= y0; }
  drawTriangles(ctx, cv, quads, { scale: 1, ox: 0, oy: 0, srcScale: k }, skin.sheets ?? null);
  ctx.restore();
  if (!lines) return;
  // the polygons themselves, where the binding is about them, unless they are too small to see
  const { cols, rows } = skin, mid = skin.order?.[skin.order.length >> 1] ?? 0, m = mid + Math.floor(mid / cols), side = (a: number, b: number): number => Math.hypot(at[b * 2] - at[a * 2], at[b * 2 + 1] - at[a * 2 + 1]);
  const cell = Math.min(side(m, m + 1), side(m, m + cols + 1));
  if (cell < lines * dot) return;
  ctx.beginPath();
  const go = (a: number, b: number): void => { ctx.moveTo(at[a * 2], at[a * 2 + 1]); ctx.lineTo(at[b * 2], at[b * 2 + 1]); };
  for (let c = 0; c < cols * rows; c++) {
    if (skin.on && !skin.on[c]) continue;
    const o = c + Math.floor(c / cols), r = o + 1, d = o + cols + 1, e = d + 1;
    go(o, r); go(o, d); go(r, d); go(r, e); go(d, e);
  }
  // lines close together are drawn lighter, so that the colors still show
  ctx.strokeStyle = `rgb(0 0 0 / ${Math.round(75 * Math.min(1, Math.max(0.25, cell / (12 * dot))))}%)`;
  ctx.lineWidth = 0.75 * dot;
  ctx.stroke();
}

function drawLine(ctx: Ctx, { q, ends, width }: NonNullable<Shown['line']>, at: [number, number][], scale: number, dot: number): void {
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(5 * dot, width * scale);
  let from = 0;
  for (const e of ends) {
    const to = Math.abs(e), last = e < 0 ? to : to - 1;
    for (let i = from; i < last; i++) {
      const j = i + 1 < to ? i + 1 : from, a = at[i], b = at[j];
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-3) continue;
      const paint = ctx.createLinearGradient(a[0], a[1], b[0], b[1]);
      for (const s of [0, 0.25, 0.5, 0.75, 1]) paint.addColorStop(s, heat(q[i * 5 + 4] + s * (q[j * 5 + 4] - q[i * 5 + 4])));
      ctx.strokeStyle = paint;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
    from = to;
  }
}

/** Draws the maps, given the top one first. `scale`: how large a pixel of the block is on the canvas; `dot`: canvas pixels to a pixel of the screen. */
export function drawMaps(ctx: Ctx, maps: Shown[], bone: number, place: Place, scale: number, dot: number): void {
  const dots: { q: Float32Array; at: [number, number][] }[] = [];
  for (const m of [...maps].reverse()) {
    if (m.line) {
      const { q } = m.line, at = Array.from({ length: q.length / 5 }, (_, i) => place(q[i * 5], q[i * 5 + 1]));
      if (!m.mesh || !m.mesh.edge?.length) drawLine(ctx, m.line, at, scale, dot);
      if (m.line.dots) dots.push({ q, at });
    }
    if (m.mesh) drawMesh(ctx, m.mesh, bone, place, dot);
  }
  // the whole at once, so that nothing below shines through what lies on it
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  ctx.globalAlpha = STRENGTH;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
  ctx.lineWidth = dot;
  ctx.strokeStyle = 'rgb(0 0 0 / 45%)';
  for (const { q, at } of dots) at.forEach(([x, y], i) => {
    ctx.beginPath();
    ctx.arc(x, y, 3 * dot, 0, Math.PI * 2);
    ctx.fillStyle = heat(q[i * 5 + 4]);
    ctx.fill();
    ctx.stroke();
  });
}
