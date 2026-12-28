// The Layer FX cards' pictures: the Movie FX cards' little scene, as a layer with room round it, run through each
// effect's own CPU pass at its default values (a few neutral ones get a showing value), and bent on a canvas for Warp,
// Distort and Bones. Drawn once per card, a few per frame while the tab is first shown, so the tab never stalls.
import { applyFxCpu, effectOf, type FxCtx, type FxOpts, type FxParams } from '../engine/fx/registry';
import { backdrop } from './scene-fx-preview';
import { isDeform } from './layer-fx-groups';

export const THUMB_W = 224, THUMB_H = 126;
/** The thumbnail stands for a movie this many times its size, so px values (blur, shadow distance) read as they would. */
const SCALE = 0.35;
const BUDGET_MS = 8;

/** Values that show an effect whose defaults change nothing, or that the CPU pass draws only with motion. */
const SHOW: Record<string, { as?: string; p?: FxParams }> = {
  colorcorrect: { p: { exposure: 0.2, temp: 0.45, vibrance: 0.8 } },
  motionblur: { as: 'dirblur', p: { distance: 60 } },
};

type C2 = CanvasRenderingContext2D;

let layerPx: Uint8ClampedArray | null = null;
let layerCanvas: HTMLCanvasElement | null = null;

const inset = (w: number, h: number): { x: number; y: number; w: number; h: number } => ({ x: Math.round(w * 0.17), y: Math.round(h * 0.15), w: Math.round(w * 0.66), h: Math.round(h * 0.7) });

/** The layer: the little scene in a rounded box with transparent room round it, made once. */
function layer(): { canvas: HTMLCanvasElement; px: Uint8ClampedArray } {
  if (layerCanvas && layerPx) return { canvas: layerCanvas, px: layerPx };
  const c = document.createElement('canvas');
  c.width = THUMB_W;
  c.height = THUMB_H;
  const g = c.getContext('2d', { willReadFrequently: true }) as C2;
  const r = inset(THUMB_W, THUMB_H);
  g.save();
  g.beginPath();
  g.roundRect(r.x, r.y, r.w, r.h, 6);
  g.clip();
  g.drawImage(backdrop(r.w, r.h), r.x, r.y);
  g.restore();
  layerCanvas = c;
  layerPx = g.getImageData(0, 0, THUMB_W, THUMB_H).data;
  return { canvas: c, px: layerPx };
}

/** A quiet checkerboard under the layer, so what an effect makes clear or spreads past the picture shows. */
function ground(g: C2, w: number, h: number): void {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'copy';
  g.fillStyle = '#dcdde2';
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#c9cbd2';
  const s = 9;
  for (let y = 0; y < h; y += s) for (let x = (y / s) % 2 ? s : 0; x < w; x += s * 2) g.fillRect(x, y, s, s);
}

let scratch: HTMLCanvasElement | null = null;

function registryFx(g: C2, id: string): void {
  const show = SHOW[id];
  const e = effectOf(show?.as ?? id);
  const src = layer();
  if (!e) { g.drawImage(src.canvas, 0, 0); return; }
  const p: FxParams = {};
  for (const q of e.params) p[q.id] = q.def;
  Object.assign(p, show?.p);
  const o: FxOpts = {};
  for (const q of e.options ?? []) o[q.id] = q.def;
  const ctx: FxCtx = { scale: SCALE, ox: 0, oy: 0, mw: THUMB_W / SCALE, mh: THUMB_H / SCALE };
  const data = new Uint8ClampedArray(src.px);
  const out = applyFxCpu([{ e, inst: { id: e.id, p, o } }], data, THUMB_W, THUMB_H, ctx);
  if (!scratch) { scratch = document.createElement('canvas'); scratch.width = THUMB_W; scratch.height = THUMB_H; }
  const sg = scratch.getContext('2d') as C2;
  const img = sg.createImageData(THUMB_W, THUMB_H);
  img.data.set(out);
  sg.putImageData(img, 0, 0);
  g.drawImage(scratch, 0, 0);
}

/** Warp: the picture bent along a wave, column by column. */
function warp(g: C2, src: HTMLCanvasElement, w: number, h: number): void {
  for (let x = 0; x < w; x += 2) {
    const dy = Math.sin((x / w) * Math.PI * 2) * h * 0.07;
    g.drawImage(src, x, 0, 2, h, x, dy, 2, h);
  }
}

/** Distort: the box pinned to a trapezoid, row by row (the far edge narrower). */
function distort(g: C2, src: HTMLCanvasElement, w: number, h: number): void {
  const r = inset(w, h);
  for (let y = r.y; y < r.y + r.h; y++) {
    const t = (y - r.y) / r.h;
    const nw = r.w * (0.72 + 0.34 * t);
    const x = r.x + (r.w - nw) / 2 + (1 - t) * r.w * 0.08;
    g.drawImage(src, r.x, y, r.w, 1, x, y, nw, 1);
  }
}

/** Bones: the lower part swung from a joint, with the bones drawn over it. */
function bones(g: C2, src: HTMLCanvasElement, w: number, h: number): void {
  const r = inset(w, h);
  const joint = r.y + r.h * 0.45;
  const lean = 0.42;
  for (let y = 0; y < h; y++) {
    const dx = y > joint ? (y - joint) * lean : 0;
    g.drawImage(src, 0, y, w, 1, dx, y, w, 1);
  }
  const cx = r.x + r.w * 0.5;
  const top = r.y + 8, end = r.y + r.h - 8;
  const pts: Array<[number, number]> = [[cx, top], [cx, joint], [cx + (end - joint) * lean, end]];
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const [width, color] of [[5, 'rgba(20,22,30,.55)'], [2.5, '#ffffff']] as const) {
    g.lineWidth = width;
    g.strokeStyle = color;
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (const [x, y] of pts.slice(1)) g.lineTo(x, y);
    g.stroke();
  }
  for (const [x, y] of pts) {
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(x, y, 4, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 1.5;
    g.strokeStyle = 'rgba(20,22,30,.7)';
    g.stroke();
  }
}

/** Mesh: the picture pulled over to one side, row by row, with the net that does it over it. */
function mesh(g: C2, src: HTMLCanvasElement, w: number, h: number): void {
  const r = inset(w, h), lean = (y: number): number => Math.sin(Math.max(0, 1 - (y - r.y) / r.h) * 1.5) * r.w * 0.16;
  for (let y = 0; y < h; y++) g.drawImage(src, 0, y, w, 1, y < r.y ? lean(r.y) : lean(y), y, w, 1);
  const at = ([u, v]: readonly [number, number]): [number, number] => { const y = r.y + r.h * v; return [r.x + r.w * u + lean(y), y]; };
  const pts = ([[0, 0], [0.55, 0], [1, 0], [1, 0.55], [1, 1], [0.45, 1], [0, 1], [0, 0.45], [0.5, 0.5]] as const).map(at);
  g.lineJoin = 'round';
  for (const [width, color] of [[4, 'rgba(20,22,30,.5)'], [1.75, '#ffffff']] as const) {
    g.lineWidth = width;
    g.strokeStyle = color;
    g.beginPath();
    pts.slice(0, 8).forEach((p, i) => { g.moveTo(p[0], p[1]); g.lineTo(...pts[(i + 1) % 8]); g.moveTo(p[0], p[1]); g.lineTo(...pts[8]); });
    g.stroke();
  }
  for (const [x, y] of pts) { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill(); g.lineWidth = 1.25; g.strokeStyle = 'rgba(20,22,30,.7)'; g.stroke(); }
}

/** Paints one card's picture for a registry effect id or a deform kind. */
export function paintLayerFx(canvas: HTMLCanvasElement, id: string): void {
  const g = canvas.getContext('2d') as C2 | null;
  if (!g) return;
  const w = canvas.width, h = canvas.height;
  ground(g, w, h);
  if (!isDeform(id)) { registryFx(g, id); return; }
  const src = layer().canvas;
  if (id === 'warp') warp(g, src, w, h);
  else if (id === 'distort') distort(g, src, w, h);
  else if (id === 'mesh') mesh(g, src, w, h);
  else bones(g, src, w, h);
}

/** Cards waiting for their picture, painted in order a few per frame once the tab first shows. */
export class LayerFxThumbs {
  private readonly queue: Array<{ canvas: HTMLCanvasElement; id: string }> = [];
  private raf = 0;
  private started = false;

  add(canvas: HTMLCanvasElement, id: string): void {
    this.queue.push({ canvas, id });
    if (this.started) this.kick();
  }

  /** Starts painting (the first time the tab shows); later calls do nothing. */
  start(): void {
    if (this.started) return;
    this.started = true;
    this.kick();
  }

  private kick(): void {
    if (!this.raf && this.queue.length) this.raf = requestAnimationFrame(() => this.step());
  }

  private step(): void {
    this.raf = 0;
    const t0 = performance.now();
    while (this.queue.length && performance.now() - t0 < BUDGET_MS) {
      const it = this.queue.shift()!;
      paintLayerFx(it.canvas, it.id);
    }
    this.kick();
  }
}
