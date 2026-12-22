// Rasterize: a Vector drawing, text, shape, solid, picture or group becomes pixels to paint on. A still becomes a
// Drawing and anything that changes over its length a Flipbook, one frame for each picture that differs. With Preserve
// Layer FX the effects stay live on the block, with their keys; without it they are drawn into the pixels. Place, size,
// turn and opacity stay on the block with their keys either way, so its motion goes on.
import type { Engine } from '../engine/engine';
import { clampCanvas } from '../engine/canvas';
import { updateAny } from '../engine/group-inner-ops';
import { isBoilLane } from '../engine/keys';
import { drawingLayer, flipFrame, flipTrack, track, uid } from '../engine/model';
import type { Renderer } from '../engine/render';
import { findContent } from '../engine/transform';
import type { Asset, CanvasRect, Content, KeyLane, Movie } from '../engine/types';
import { vectorHooks } from '../engine/vector-hooks';
import { Dialog } from './dialogs';
import { el, q, setText } from './dom';
import { t } from './i18n';
import { tf } from './i18n-fill';
import { ProgressChip } from './paint-progress';

const KINDS = new Set(['vector', 'text', 'shape', 'solid', 'image', 'group']);
/** Lanes that are the picture itself, so they always go into the pixels. */
const inPicture = (l: KeyLane): boolean => isBoilLane(l.kind) || l.kind === 'textanim' || l.kind === 'shape' || l.kind === 'time';
/** Lanes that place the block, so they never do. */
const onBlock = (l: KeyLane): boolean => l.kind === 'move' || l.kind === 'opacity';
/** Width of the small pictures that find where the block changes. */
const PROBE = 960;
const STILL = { x: 0, y: 0, scale: 1, rotation: 0, flipH: false, flipV: false };

export const canRasterize = (c: Content | null | undefined): boolean => !!c && KINDS.has(c.kind);
/** Whether the block has effects to keep or to draw in. */
export const hasLayerFx = (c: Content): boolean => c.keys.some((l) => !inPicture(l) && !onBlock(l));

class Ask extends Dialog {
  private readonly note = el<HTMLElement>('<p class="cv-note"></p>');
  private readonly keep = el<HTMLElement>('<label class="cv-field cv-check fm-raster-keep"><span></span><input type="checkbox" checked></label>');
  private resolve: ((v: { fx: boolean } | null) => void) | null = null;
  private readonly ok: HTMLButtonElement;
  constructor() {
    super('Rasterize', 440);
    this.body.append(this.note, this.keep);
    this.button('Cancel', 'ghost', () => this.finish(false));
    this.ok = this.button('Rasterize', 'primary', () => this.finish(true));
    this.onClose = () => this.finish(false);
  }
  ask(c: Content): Promise<{ fx: boolean } | null> {
    setText(this.note, tf('{name} becomes pixels to paint on. Its shapes or text can be edited again only with Undo.', { name: c.name }));
    setText(q(this.keep, 'span'), t('Preserve Layer FX: its effects stay live, with their keys'));
    q<HTMLInputElement>(this.keep, 'input').checked = true;
    this.keep.hidden = !hasLayerFx(c);
    this.open(this.ok);
    return new Promise((r) => { this.resolve = r; });
  }
  private finish(yes: boolean): void {
    const r = this.resolve;
    this.resolve = null;
    if (this.isOpen) this.close();
    r?.(yes ? { fx: q<HTMLInputElement>(this.keep, 'input').checked } : null);
  }
}
let asked: Ask | null = null;

/** Asks, then rasterizes; true when the block is pixels now. */
export async function rasterizeAsk(engine: Engine, renderer: Renderer, id: string): Promise<boolean> {
  const c = engine.movie ? findContent(engine.movie, id) : null;
  if (!c || !canRasterize(c)) return false;
  const how = await (asked ??= new Ask()).ask(c);
  return how ? rasterize(engine, renderer, id, how.fx) : false;
}

/** The rectangle the pictures cover: the movie's, grown to what a Vector drawing holds outside it. */
function reach(c: Content, m: Movie, at: number[]): CanvasRect {
  let x0 = 0, y0 = 0, x1 = m.width, y1 = m.height;
  if (c.kind === 'vector') for (const f of at) {
    const b = vectorHooks.box?.(c, f);
    if (b) { x0 = Math.min(x0, Math.floor(b[0])); y0 = Math.min(y0, Math.floor(b[1])); x1 = Math.max(x1, Math.ceil(b[2])); y1 = Math.max(y1, Math.ceil(b[3])); }
  }
  return clampCanvas({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
}

/** A short print of a picture's pixels, so frames that look the same are kept once. */
function printOf(g: OffscreenCanvasRenderingContext2D, w: number, h: number): string {
  const d = new Uint32Array(g.getImageData(0, 0, w, h).data.buffer);
  let a = 2166136261, b = 5381;
  for (let i = 0; i < d.length; i++) { a = Math.imul(a ^ d[i], 16777619); b = (Math.imul(b, 33) + d[i]) | 0; }
  return `${a}.${b}`;
}

export async function rasterize(engine: Engine, renderer: Renderer, id: string, keepFx: boolean): Promise<boolean> {
  const m = engine.movie, c = m ? findContent(m, id) : null;
  if (!m || !c || !canRasterize(c)) return false;
  engine.stop();
  const drawn = c.keys.filter((l) => inPicture(l) || (!keepFx && !onBlock(l)));
  const flat: Content = { ...c, start: 0, opacity: 1, blend: 'normal', mask: 'none', maskInvert: false, transform: { ...STILL }, keys: drawn, hidden: undefined, transition: undefined, parent: undefined, ...(keepFx ? { rig: undefined } : {}) };
  delete flat.pivot;
  const moves = c.kind === 'group' || c.kind === 'vector' || drawn.length > 0;
  // every frame of a short block, fewer of a long one: a flipbook past a few hundred drawings is no longer one to paint
  const step = !moves ? c.duration : c.duration <= 120 ? 1 : c.duration <= 480 ? 2 : Math.ceil(c.duration / 240);
  const at: number[] = [];
  for (let f = 0; f < c.duration; f += Math.max(1, step)) at.push(f);
  const rect = reach(flat, m, at), alone: Movie = { ...m, camera: undefined, duration: c.duration, folders: undefined, tracks: [{ ...track('Rasterize'), content: [flat] }] };
  const own = rect.x !== 0 || rect.y !== 0 || rect.w !== m.width || rect.h !== m.height;
  const surface = (w: number, h: number): OffscreenCanvasRenderingContext2D => new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D;
  const draw = async (g: OffscreenCanvasRenderingContext2D, f: number, k: number): Promise<void> => {
    const w = g.canvas.width, h = g.canvas.height;
    // pictures in a group may still be decoding: they are drawn once they are there
    for (let i = 0; i < 20; i++) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, w, h);
      renderer.composeLayer(g, alone, f, { scale: k, ox: -rect.x * k, oy: -rect.y * k, width: w, height: h });
      if (renderer.takeComplete()) return;
      await new Promise((r) => { setTimeout(r, 60); });
    }
  };
  // small pictures first, to find where it changes; only the frames that differ are drawn at full size
  const cuts: { at: number; hold: number }[] = [];
  const k = Math.min(1, PROBE / rect.w), probe = surface(Math.max(1, Math.round(rect.w * k)), Math.max(1, Math.round(rect.h * k)));
  let print = '';
  for (const f of at) {
    const hold = Math.min(Math.max(1, step), c.duration - f);
    if (at.length > 1) {
      await draw(probe, f, k);
      const now = printOf(probe, probe.canvas.width, probe.canvas.height), last = cuts[cuts.length - 1];
      if (last && now === print) { last.hold += hold; continue; }
      print = now;
    }
    cuts.push({ at: f, hold });
  }
  const chip = new ProgressChip();
  document.querySelector('.fm-main')?.appendChild(chip.root);
  const frames: { asset: Asset; blob: Blob; hold: number }[] = [];
  try {
    const g = surface(rect.w, rect.h);
    for (const [i, cut] of cuts.entries()) {
      if (cuts.length > 1) chip.show(tf('Rasterizing frame {done} of {total}', { done: String(i + 1), total: String(cuts.length) }), i / cuts.length);
      await draw(g, cut.at, 1);
      const blob = await (g.canvas as OffscreenCanvas).convertToBlob({ type: 'image/png' });
      frames.push({ asset: { id: uid('p'), kind: 'pixels', name: c.name, mime: 'image/png', width: rect.w, height: rect.h, frames: 1, size: blob.size }, blob, hold: cut.hold });
    }
  } finally { chip.root.remove(); }
  // the movie moved on while the pictures were drawn (another block deleted, an Undo): only a block still there changes
  if (!engine.movie || findContent(engine.movie, id) !== c) { engine.notice('The block changed while it was being rasterized. Try again.', 'error'); return false; }
  const blobs = new Map(frames.map((f) => [f.asset.id, f.blob]));
  for (const [k, b] of blobs) engine.assets.set(k, b);
  await renderer.preload(blobs);
  return engine.run('Rasterize', (mv) => {
    const assets = { ...mv.assets };
    for (const f of frames) assets[f.asset.id] = f.asset;
    const layers = (f: (typeof frames)[number]): Content['layers'] => [{ ...drawingLayer('Layer 1'), pixels: f.asset.id }];
    return updateAny({ ...mv, assets }, id, (x) => {
      const next: Content = { ...x, kind: frames.length > 1 ? 'flipbook' : 'drawing', asset: null, text: null, tracks: [], offset: 0, keys: x.keys.filter((l) => !drawn.includes(l)), layers: frames.length > 1 ? [] : layers(frames[0]), flip: [] };
      if (frames.length > 1) next.flip = [{ ...flipTrack('Track 1', 1), frames: frames.map((f) => ({ ...flipFrame(), hold: f.hold, layers: layers(f) })) }];
      if (own) next.canvas = rect; else delete next.canvas;
      delete next.shape; delete next.vec; delete next.character; delete next.symbol; delete next.speed; delete next.reverse;
      if (!keepFx) delete next.rig;
      return next;
    });
  });
}
