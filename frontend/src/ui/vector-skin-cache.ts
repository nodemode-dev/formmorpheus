// Onion skins of the Vector editor drawn once into a canvas of their own and then copied, so the overlay redraw on
// each pointer move costs one copy per skin instead of every stroke of every skin. A skin is drawn again only when
// its drawing changes (a changed drawing is a new object), the tint, the view (pan, zoom, size) or the screen changes.
import { drawVectorFrame } from '../engine/vector-draw';
import type { VecFrame } from '../engine/vector-types';
import type { Pal } from '../engine/vector-palette';

type Surface = OffscreenCanvas | HTMLCanvasElement;

function surface(w: number, h: number): Surface {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export class SkinCache {
  private skins = new Map<VecFrame, { key: string; cv: Surface }>();
  private used = new Set<VecFrame>();
  private pool: Surface[] = [];

  /** Start of an overlay redraw. */
  begin(): void { this.used.clear(); }

  private pals = new WeakMap<object, number>();
  private palSeq = 0;

  /** Drawing `f` in `tint` at `alpha`, through the context's current transform; `pal` gives styled strokes their shapes. */
  draw(ctx: CanvasRenderingContext2D, f: VecFrame, tint: string | undefined, alpha: number, pal?: Pal): void {
    const m = ctx.getTransform();
    const w = ctx.canvas.width, h = ctx.canvas.height;
    let pid = pal ? this.pals.get(pal) : 0;
    if (pal && !pid) { pid = ++this.palSeq; this.pals.set(pal, pid); }
    const key = `${tint ?? ''}|${pid}|${m.a},${m.b},${m.c},${m.d},${m.e},${m.f}|${w}x${h}`;
    let e = this.skins.get(f);
    if (!e || e.key !== key) {
      let cv = e?.cv;
      if (!cv || cv.width !== w || cv.height !== h) {
        const k = this.pool.findIndex((p) => p.width === w && p.height === h);
        cv = k >= 0 ? this.pool.splice(k, 1)[0] : surface(w, h);
      }
      const g = cv.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
      if (!g) return;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, w, h);
      g.setTransform(m);
      drawVectorFrame(g, f, tint, undefined, undefined, pal);
      e = { key, cv };
      this.skins.set(f, e);
    }
    this.used.add(f);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = alpha;
    ctx.drawImage(e.cv, 0, 0);
    ctx.restore();
  }

  /** End of an overlay redraw: skins not drawn this time are let go, their canvases kept for reuse. */
  end(): void {
    for (const [f, e] of this.skins) {
      if (this.used.has(f)) continue;
      this.skins.delete(f);
      if (this.pool.length < 12) this.pool.push(e.cv);
    }
  }

  /** Everything let go (the editor closed). */
  clear(): void { this.skins.clear(); this.pool = []; this.used.clear(); }
}
