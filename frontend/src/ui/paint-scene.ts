// The movie around the picture open in Draw & Paint: what stacks under it and what stacks over it, at the Playhead, laid
// where the Stage has them. The picture itself stays flat and upright, so with a block that is moved, turned or scaled it
// is the movie that turns round it. Drawn once for each movie, block and frame, then reused by every stroke.
import type { Engine } from '../engine/engine';
import { animate } from '../engine/keys';
import type { Renderer } from '../engine/render';
import { splitAround } from '../engine/split-around';
import { localFrame } from '../engine/span';
import { findContent, invert, topMatrix, worldMatrix, type Mat } from '../engine/transform';
import type { Movie } from '../engine/types';

/** The longest side the surroundings are drawn at: they are a guide under the brush, not the export. */
const LONG = 1920;

/** The block's own pixels to the movie's, as the Stage draws it at `frame`. */
function placed(m: Movie, id: string, frame: number): Mat | null {
  const c = findContent(m, id);
  if (!c) return null;
  const a = animate(c, Math.max(0, localFrame(m, id, frame) - c.start));
  const top = m.tracks.some((tr) => tr.content.some((x) => x.id === id));
  return top ? topMatrix(m, c, frame, a, { scale: 1, ox: 0, oy: 0 }) : worldMatrix(m, c, frame, a);
}

export class PaintScene {
  private of: { movie: Movie; id: string; frame: number } | null = null;
  private under: OffscreenCanvas | null = null;
  private over: OffscreenCanvas | null = null;
  private again = 0;
  /** Called when pictures that were still loading are there. */
  onReady: (() => void) | null = null;

  constructor(private readonly engine: Engine, private readonly renderer: Renderer) {}

  /** Draws one side of the movie on `ctx`, whose units are the open picture's own pixels, its canvas starting at `kv`. */
  draw(ctx: CanvasRenderingContext2D, side: 'under' | 'over', id: string, kv: { x: number; y: number }): void {
    const m = this.engine.movie;
    if (!m) return;
    this.build(m, id, this.engine.frame);
    const pic = side === 'under' ? this.under : this.over;
    const at = pic ? placed(m, id, this.engine.frame) : null;
    const back = at ? invert(at) : null;
    if (!pic || !back) return;
    ctx.save();
    ctx.translate(-kv.x, -kv.y);
    ctx.transform(back[0], back[1], back[2], back[3], back[4], back[5]);
    ctx.drawImage(pic, 0, 0, m.width, m.height);
    ctx.restore();
  }

  /** Lets the pictures go when Draw & Paint closes. */
  release(): void {
    window.clearTimeout(this.again);
    this.of = this.under = this.over = null;
  }

  private build(movie: Movie, id: string, frame: number): void {
    if (this.of && this.of.movie === movie && this.of.id === id && this.of.frame === frame) return;
    this.of = { movie, id, frame };
    const cut = splitAround(movie, id), k = Math.min(1, LONG / Math.max(movie.width, movie.height));
    const w = Math.max(1, Math.round(movie.width * k)), h = Math.max(1, Math.round(movie.height * k));
    let whole = true;
    const make = (mv: Movie): OffscreenCanvas => {
      const s = new OffscreenCanvas(w, h), was = this.renderer.skipContent;
      this.renderer.skipContent = id;
      try { this.renderer.composeLayer(s.getContext('2d') as OffscreenCanvasRenderingContext2D, mv, frame, { scale: k, ox: 0, oy: 0, width: w, height: h }); } finally { this.renderer.skipContent = was; }
      if (!this.renderer.takeComplete()) whole = false;
      return s;
    };
    this.under = make(cut.under);
    this.over = cut.over ? make(cut.over) : null;
    window.clearTimeout(this.again);
    if (!whole) this.again = window.setTimeout(() => { this.of = null; this.onReady?.(); }, 400);
  }
}
