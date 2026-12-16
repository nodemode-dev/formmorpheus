// A board panel shown under the Stage as a drawing reference (Use as Reference): its picture and sketch, faded, over the
// movie's background and under every layer, only in the panel's scene when it has one. The Stage alone passes it to the
// renderer, so no export ever draws it.
import { boardOf, sceneSpan } from '../engine/board';
import type { StageUnder } from '../engine/render';
import type { BoardPanel, Movie } from '../engine/types';
import { boardImage, boardImageSettled } from './board-images';
import { drawPanel } from './board-view';

type Blobs = { get(id: string): Blob | undefined };

let built: { panel: BoardPanel; movie: { w: number; h: number; bg: string }; final: boolean; canvas: OffscreenCanvas; gen: number } | null = null;
let gen = 0;

function picture(m: Movie, p: BoardPanel, blobs: Blobs): { canvas: OffscreenCanvas; gen: number } {
  const bg = m.transparent ? '#ffffff' : m.background;
  if (built && built.panel === p && built.movie.w === m.width && built.movie.h === m.height && built.movie.bg === bg && (built.final || !boardImageSettled(p.image))) return built;
  const w = Math.min(1600, m.width), h = Math.max(1, Math.round((w * m.height) / m.width));
  const canvas = new OffscreenCanvas(w, h);
  const img = boardImage(blobs, p.image);
  drawPanel(canvas.getContext('2d') as OffscreenCanvasRenderingContext2D, p, m, 0, 0, w, img);
  built = { panel: p, movie: { w: m.width, h: m.height, bg }, final: boardImageSettled(p.image), canvas, gen: ++gen };
  return built;
}

/** The Stage's reference for movie `m`, and a key that changes whenever what it draws changes. Null: none. */
export function boardRef(m: Movie, blobs: Blobs): { under: StageUnder; key: string } | null {
  const b = boardOf(m);
  const ref = b.ref;
  const p = ref ? b.panels.find((x) => x.id === ref.panel) : undefined;
  if (!ref || !p) return null;
  const pic = picture(m, p, blobs);
  const span = sceneSpan(m, p);
  const under: StageUnder = (ctx, frame, x, y, w, h) => {
    if (span && (frame < span[0] || frame >= span[1])) return;
    ctx.save();
    ctx.globalAlpha = ref.opacity;
    ctx.drawImage(pic.canvas, x, y, w, h);
    ctx.restore();
  };
  return { under, key: `${p.id}:${ref.opacity}:${pic.gen}:${span ? span.join('-') : 'all'}` };
}
