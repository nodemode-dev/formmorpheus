// Whether a picture is drawn on across the edge of the box that a Warp, a Distort or a Mesh bends. The box is the one round
// all there was when the effect was added: what is drawn beside it later stays as it is, but what lies on its edge would be
// torn there, so it has to go along (warp-draw.ts spillQuads, mesh-draw.ts). Told on a small picture of the block.
import { netBox } from './mesh-draw';
import type { Animated } from './keys';
import { warpActive, type Rect } from './warp-draw';

/** The box whose edge may be drawn across; null where the whole picture is bent, or the paths of it are. */
export function edgeOf(a: Animated): Rect | null {
  const net = netBox(a.mesh);
  if (net) return a.mesh?.net.whole && !a.mesh.net.outside ? net : null;
  return warpActive(a) && !a.paths ? a.wbox ?? null : null;
}

/** The longest side of the small picture, and how many of its pixels beside the edge are looked past: the box ends where the drawing did. */
const SIDE = 480, PAST = 2;

const seen = new Map<string, boolean>(), ids = new WeakMap<object, number>();
let last = 0;
const idOf = (o: object | null | undefined): number => { if (!o) return 0; let id = ids.get(o); if (!id) { id = ++last; ids.set(o, id); } return id; };
let small: OffscreenCanvas | null = null;

/** `rect`: the block's own space that is drawn; `of`: what it is drawn from, `local` at which of its frames. `draw` says whether all of it was there to be drawn. */
export function crossesEdge(box: Rect, rect: Rect, of: ReadonlyArray<object | null | undefined>, local: number, draw: (g: OffscreenCanvasRenderingContext2D, scale: number, w: number, h: number) => boolean): boolean {
  if (box.x <= rect.x && box.y <= rect.y && box.x + box.w >= rect.x + rect.w && box.y + box.h >= rect.y + rect.h) return false;
  const key = `${of.map(idOf).join()}|${local}|${box.x},${box.y},${box.w},${box.h}|${rect.x},${rect.y},${rect.w},${rect.h}`, have = seen.get(key);
  if (have !== undefined) return have;
  const s = Math.min(1, SIDE / Math.max(rect.w, rect.h)), w = Math.max(1, Math.round(rect.w * s)), h = Math.max(1, Math.round(rect.h * s));
  small ??= new OffscreenCanvas(w, h);
  if (small.width !== w || small.height !== h) { small.width = w; small.height = h; }
  const g = small.getContext('2d', { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, h);
  const done = draw(g, s, w, h), px = g.getImageData(0, 0, w, h).data, on = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && px[(y * w + x) * 4 + 3] > 24;
  const x0 = Math.round((box.x - rect.x) * s), y0 = Math.round((box.y - rect.y) * s), x1 = Math.round((box.x + box.w - rect.x) * s) - 1, y1 = Math.round((box.y + box.h - rect.y) * s) - 1;
  // drawn all the way from inside the box to past its edge
  const over = (x: number, y: number, dx: number, dy: number): boolean => { for (let k = -1; k <= PAST; k++) if (!on(x + dx * k, y + dy * k)) return false; return true; };
  let out = false;
  for (let x = Math.max(0, x0); x <= Math.min(w - 1, x1) && !out; x++) out = over(x, y0, 0, -1) || over(x, y1, 0, 1);
  for (let y = Math.max(0, y0); y <= Math.min(h - 1, y1) && !out; y++) out = over(x0, y, -1, 0) || over(x1, y, 1, 0);
  if (done) { if (seen.size > 400) seen.delete(seen.keys().next().value as string); seen.set(key, out); }
  return out;
}
