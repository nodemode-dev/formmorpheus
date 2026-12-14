// Offset Path, and Align and Distribute for the items of a Vector drawing, as FormPath's Object and Align panels
// offer them. Pure, no DOM.
import { fitFreehand } from './vector-path-ops';
import { flattenPath, type P } from './vector-paths';
import type { VecAnchor } from './vector-types';

/**
 * The path grown (d > 0) or shrunk (d < 0) by `d` movie pixels: its outline walked at a fine step, each point pushed
 * along its normal (a closed path outward by its winding), then fitted back to smooth points.
 */
export function offsetPts(pts: VecAnchor[], closed: boolean, d: number, tol = 0.75): VecAnchor[] {
  const flat = flattenPath(pts, closed, tol);
  if (closed && flat.length > 2 && Math.hypot(flat[0].x - flat[flat.length - 1].x, flat[0].y - flat[flat.length - 1].y) < 1e-6) flat.pop();
  const n = flat.length;
  if (n < 2 || !d) return pts;
  let area = 0;
  for (let i = 0; i < n; i++) { const a = flat[i], b = flat[(i + 1) % n]; area += a.x * b.y - b.x * a.y; }
  // with screen y down, a positive area runs clockwise; outward is then to the left of the direction of travel
  const side = closed ? (area > 0 ? -1 : 1) : 1;
  const out: P[] = [];
  for (let i = 0; i < n; i++) {
    const prev = flat[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], next = flat[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    let tx = next.x - prev.x, ty = next.y - prev.y;
    const l = Math.hypot(tx, ty) || 1;
    tx /= l; ty /= l;
    out.push({ x: flat[i].x + ty * d * side, y: flat[i].y - tx * d * side });
  }
  return fitFreehand(out, Math.max(0.5, Math.abs(d) * 0.02), closed);
}

export type AlignHow = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom' | 'hspace' | 'vspace';
export interface Box { x: number; y: number; w: number; h: number }

/**
 * How far each box moves to line up with the others (their joint box), or, for the two spacing choices, so the gaps
 * between them are equal (three or more; the outer two stay). Same order as `boxes`.
 */
export function alignMoves(boxes: Box[], how: AlignHow): Array<[number, number]> {
  if (boxes.length < 2) return boxes.map(() => [0, 0]);
  const x0 = Math.min(...boxes.map((b) => b.x)), y0 = Math.min(...boxes.map((b) => b.y));
  const x1 = Math.max(...boxes.map((b) => b.x + b.w)), y1 = Math.max(...boxes.map((b) => b.y + b.h));
  if (how === 'hspace' || how === 'vspace') {
    const out: Array<[number, number]> = boxes.map(() => [0, 0]);
    if (boxes.length < 3) return out;
    const h = how === 'hspace';
    const order = boxes.map((b, i) => i).sort((a, b) => (h ? boxes[a].x - boxes[b].x : boxes[a].y - boxes[b].y));
    const total = order.reduce((s, i) => s + (h ? boxes[i].w : boxes[i].h), 0);
    const gap = ((h ? x1 - x0 : y1 - y0) - total) / (boxes.length - 1);
    let at = h ? x0 : y0;
    for (const i of order) {
      const b = boxes[i];
      out[i] = h ? [at - b.x, 0] : [0, at - b.y];
      at += (h ? b.w : b.h) + gap;
    }
    return out;
  }
  return boxes.map((b): [number, number] => {
    switch (how) {
      case 'left': return [x0 - b.x, 0];
      case 'hcenter': return [(x0 + x1) / 2 - (b.x + b.w / 2), 0];
      case 'right': return [x1 - (b.x + b.w), 0];
      case 'top': return [0, y0 - b.y];
      case 'vcenter': return [0, (y0 + y1) / 2 - (b.y + b.h / 2)];
      default: return [0, y1 - (b.y + b.h)];
    }
  });
}
