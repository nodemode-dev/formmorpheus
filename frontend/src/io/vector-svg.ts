// An SVG file as one Vector drawing: its filled shapes become fills and its outlined shapes become strokes, scaled
// to fit the movie and centred. Pictures, text and other markup the vector model has no place for are left out.
import { uid } from '../engine/model';
import { t } from '../ui/i18n';
import type { BezNode } from '../engine/shape-types';
import type { Movie } from '../engine/types';
import type { VecFill, VecFrame, VecStroke } from '../engine/vector-types';
import { segsToD, type Seg } from '../engine/vector-path';
import { parseSvgParts, type SvgShape } from './svg-import';

function shapeSegs(s: SvgShape, map: (x: number, y: number) => [number, number]): Seg[] {
  const n = s.nodes;
  if (!n.length) return [];
  const out: Seg[] = [];
  const [x0, y0] = map(n[0].x, n[0].y);
  out.push({ c: 'M', x: x0, y: y0 });
  const last = s.closed ? n.length : n.length - 1;
  for (let i = 0; i < last; i++) {
    const a: BezNode = n[i], b: BezNode = n[(i + 1) % n.length];
    const [x1, y1] = map(a.x + a.ox, a.y + a.oy), [x2, y2] = map(b.x + b.ix, b.y + b.iy), [x, y] = map(b.x, b.y);
    out.push({ c: 'C', x1, y1, x2, y2, x, y });
  }
  if (s.closed) out.push({ c: 'Z' });
  return out;
}

/** Pen samples every few pixels along a shape's outline, for a stroke of even width. */
function samples(s: SvgShape, map: (x: number, y: number) => [number, number]): number[] {
  const n = s.nodes;
  const pts: number[] = [];
  if (!n.length) return pts;
  const last = s.closed ? n.length : n.length - 1;
  const [sx, sy] = map(n[0].x, n[0].y);
  pts.push(sx, sy, 1);
  for (let i = 0; i < last; i++) {
    const a = n[i], b = n[(i + 1) % n.length];
    const P = [map(a.x, a.y), map(a.x + a.ox, a.y + a.oy), map(b.x + b.ix, b.y + b.iy), map(b.x, b.y)];
    const len = Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]) + Math.hypot(P[2][0] - P[1][0], P[2][1] - P[1][1]) + Math.hypot(P[3][0] - P[2][0], P[3][1] - P[2][1]);
    const steps = Math.max(1, Math.min(400, Math.ceil(len / 3)));
    for (let k = 1; k <= steps; k++) {
      const t = k / steps, u = 1 - t;
      const x = u * u * u * P[0][0] + 3 * u * u * t * P[1][0] + 3 * u * t * t * P[2][0] + t * t * t * P[3][0];
      const y = u * u * u * P[0][1] + 3 * u * u * t * P[1][1] + 3 * u * t * t * P[2][1] + t * t * t * P[3][1];
      pts.push(Math.round(x * 100) / 100, Math.round(y * 100) / 100, 1);
    }
  }
  return pts;
}

const solid = (p: SvgShape['fill']): string | null => (p ? (p.kind === 'solid' ? p.color : p.stops?.[0]?.color ?? p.color) : null);

/** One drawing from the SVG's text; throws when the file cannot be read or holds no shapes. */
export function svgToVectorFrame(text: string, movie: Movie): { frame: VecFrame; skipped: number } {
  const doc = parseSvgParts(text, undefined, { holes: true });
  const s = Math.min(movie.width / doc.width, movie.height / doc.height);
  const ox = (movie.width - doc.width * s) / 2, oy = (movie.height - doc.height * s) / 2;
  const map = (x: number, y: number): [number, number] => [ox + x * s, oy + y * s];
  const fills: VecFill[] = [], strokes: VecStroke[] = [];
  let skipped = 0;
  const parts = doc.parts.map((p, i) => ({ p, z: p.z ?? i })).sort((a, b) => a.z - b.z).map((x) => x.p);
  for (const part of parts) {
    if (part.hidden || part.undisplayed) continue;
    if (part.raster) { skipped++; continue; }
    const alpha = part.opacity < 1 ? part.opacity : undefined;
    let open: { group: number; fill: VecFill } | null = null;
    for (const shape of part.shapes) {
      if (shape.hidden || shape.nodes.length < 2) continue;
      const fill = solid(shape.fill);
      if (fill && shape.closed) {
        const d = segsToD(shapeSegs(shape, map));
        if (open && shape.group !== undefined && open.group === shape.group) open.fill.d += ' ' + d;
        else {
          const f: VecFill = { id: uid('vp'), d, color: fill, rule: shape.evenodd ? 'evenodd' : 'nonzero', ...(alpha !== undefined ? { alpha } : {}) };
          fills.push(f);
          open = shape.group !== undefined ? { group: shape.group, fill: f } : null;
        }
      }
      const st = shape.stroke;
      if (st && st.width > 0) strokes.push({ id: uid('vs'), pts: samples(shape, map), color: st.color, size: Math.max(0.5, st.width * s), thin: 0, ...(alpha !== undefined ? { alpha } : {}) });
    }
  }
  if (!fills.length && !strokes.length) throw new Error(t('This SVG file has no shapes that a vector drawing can hold.'));
  return { frame: { id: uid('vf'), hold: 1, fills, strokes }, skipped };
}
