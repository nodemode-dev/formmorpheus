// What a Drawing, Flipbook or Vector block actually draws: its ink, as a box in movie pixels. The Stage's hugged box
// (ui/stage-world.ts) and the bones skin (bones.ts) read it. Pictures are read once per asset at a reduced size.
// No DOM: an OffscreenCanvas only.
import type { Content, Movie } from './types';
import { canvasOf } from './canvas';
import { flipIndexAt } from './model';
import { srcFrame } from './retime';
import { vectorHooks } from './vector-hooks';

/** Where a picture has ink, read at a reduced size: 1 where anything is drawn, row by row. */
export interface InkMask { w: number; h: number; on: Uint8Array }

/** Ink bounds of a pixels asset as shares of its size [x0, y0, x1, y1]; null: no ink; undefined: not decoded yet. `mask`: the ink itself. */
export type InkOf = ((asset: string) => [number, number, number, number] | null | undefined) & { mask?: (asset: string) => InkMask | null | undefined };

/** x0, y0, x1, y1 in movie pixels. */
export type R4 = [number, number, number, number];

/** Longest side a picture is read at to find its ink (a 4K layer is read at 512, so one cell is under 8 movie pixels). */
const INK_SIDE = 512;
/** How many pictures' ink is kept whole (a few hundred kilobytes each). */
const MASKS_KEPT = 48;

/**
 * Ink bounds of decoded pictures, read once per asset at a reduced size on one reused surface and kept by asset id
 * (a painted layer gets a new asset on every change). `bitmap` gives the decoded picture, or null while it decodes.
 */
export function inkIndex(bitmap: (id: string) => ImageBitmap | null): InkOf {
  const kept = new Map<string, { bmp: ImageBitmap; out: [number, number, number, number] | null }>(), masks = new Map<string, { bmp: ImageBitmap; out: InkMask | null }>();
  let surface: OffscreenCanvas | null = null;
  const mask = (id: string): InkMask | null | undefined => {
    const bmp = bitmap(id);
    if (!bmp || bmp.width < 1 || bmp.height < 1) return undefined;
    const have = masks.get(id);
    if (have && have.bmp === bmp) return have.out;
    const k = Math.min(1, INK_SIDE / Math.max(bmp.width, bmp.height)), w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
    const g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D;
    // a thin line has to survive being drawn this small
    g.imageSmoothingQuality = 'high';
    g.drawImage(bmp, 0, 0, w, h);
    const px = g.getImageData(0, 0, w, h).data, on = new Uint8Array(w * h);
    let any = false;
    for (let i = 0; i < on.length; i++) if (px[i * 4 + 3] > 0) { on[i] = 1; any = true; }
    const out = any ? { w, h, on } : null;
    if (masks.size >= MASKS_KEPT) masks.delete(masks.keys().next().value as string);
    masks.set(id, { bmp, out });
    return out;
  };
  const bounds = (id: string): [number, number, number, number] | null | undefined => {
    const bmp = bitmap(id);
    if (!bmp || bmp.width < 1 || bmp.height < 1) return undefined;
    // kept while the renderer holds the same decoded picture for the id
    const have = kept.get(id);
    if (have && have.bmp === bmp) return have.out;
    const k = Math.min(1, INK_SIDE / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
    const cv = surface ?? (surface = new OffscreenCanvas(w, h));
    if (cv.width < w || cv.height < h) { cv.width = Math.max(cv.width, w); cv.height = Math.max(cv.height, h); }
    const g = cv.getContext('2d', { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'copy';
    g.drawImage(bmp, 0, 0, w, h);
    const px = g.getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) {
      const o = y * w * 4;
      for (let x = 0; x < w; x++) {
        if (px[o + x * 4 + 3] === 0) continue;
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; y1 = y;
      }
    }
    // one cell of slack each side: a faint line read small can round away
    const out: [number, number, number, number] | null = x1 < 0 ? null : [Math.max(0, x0 - 1) / w, Math.max(0, y0 - 1) / h, Math.min(w, x1 + 2) / w, Math.min(h, y1 + 2) / h];
    if (kept.size > 400) kept.clear();
    kept.set(id, { bmp, out });
    return out;
  };
  return Object.assign(bounds, { mask });
}

/** Union of the visible layers' ink, in movie pixels of the canvas `k`; null: no ink; undefined: a layer is not decoded. */
export function layersInk(layers: Content['layers'], k: { x: number; y: number; w: number; h: number }, ink: InkOf): R4 | null | undefined {
  let out: R4 | null = null;
  for (const l of layers) {
    if (l.group || !l.visible || l.opacity <= 0 || !l.pixels) continue;
    const f = ink(l.pixels);
    if (f === undefined) return undefined;
    if (!f) continue;
    const r: R4 = [k.x + f[0] * k.w, k.y + f[1] * k.h, k.x + f[2] * k.w, k.y + f[3] * k.h];
    out = out ? [Math.min(out[0], r[0]), Math.min(out[1], r[1]), Math.max(out[2], r[2]), Math.max(out[3], r[3])] : r;
  }
  return out;
}

/** The ink of a Flipbook's rows at its own local frame `local`; null: nothing drawn; undefined: a picture is not decoded. */
export function flipInk(m: Movie, c: Content, local: number, ink: InkOf): R4 | null | undefined {
  const k = canvasOf(c, m), f = srcFrame(c, local);
  let out: R4 | null = null;
  for (const t of c.flip) {
    if (t.hidden || t.opacity <= 0) continue;
    const i = flipIndexAt(t, f);
    if (i < 0) continue;
    const r = layersInk(t.frames[i].layers, k, ink);
    if (r === undefined) return undefined;
    if (r) out = out ? [Math.min(out[0], r[0]), Math.min(out[1], r[1]), Math.max(out[2], r[2]), Math.max(out[3], r[3])] : r;
  }
  return out;
}

/** What a Drawing, Flipbook or Vector block draws at its own local frame `local`; null: nothing; undefined: unknown yet or another kind. */
export function drawnInk(m: Movie, c: Content, local: number, ink: InkOf): R4 | null | undefined {
  if (c.kind === 'drawing') return layersInk(c.layers, canvasOf(c, m), ink);
  if (c.kind === 'flipbook') return flipInk(m, c, local, ink);
  if (c.kind === 'vector') return vectorHooks.box ? vectorHooks.box(c, local) : undefined;
  return undefined;
}
