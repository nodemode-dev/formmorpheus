// An SVG file as one Vector drawing: its filled shapes become fills and its outlined shapes become strokes, scaled
// to fit the movie and centred. Pictures, text and other markup the vector model has no place for are left out.
import { uid } from '../engine/model';
import { t } from '../ui/i18n';
import type { BezNode } from '../engine/shape-types';
import type { Movie } from '../engine/types';
import { fill as fillItem, parseColor } from '@formai/vector/engine/paint';
import type { Paint, PathNode, SubPath, VNode } from '@formai/vector/engine/types';
import { makeVStroke } from '@formai/vector/extras/vbrush/node';
import { baseLayer, type VecDrawing } from '../engine/vector-doc';
import { parseSvgParts, type SvgShape } from './svg-import';

/** A shape's points in movie pixels, each with its two handles (the SVG nodes keep handles as offsets). */
function shapePath(s: SvgShape, map: (x: number, y: number) => [number, number]): SubPath {
  return {
    closed: s.closed,
    pts: s.nodes.map((a: BezNode) => {
      const [x, y] = map(a.x, a.y), [ix, iy] = map(a.x + a.ix, a.y + a.iy), [ox, oy] = map(a.x + a.ox, a.y + a.oy);
      return { x, y, ix, iy, ox, oy };
    }),
  };
}

const paintOf = (hex: string): Paint => ({ type: 'color', color: parseColor(hex) ?? { kind: 'rgb', r: 0, g: 0, b: 0 } });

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
export function svgToVectorFrame(text: string, movie: Movie): { frame: VecDrawing; skipped: number } {
  const doc = parseSvgParts(text, undefined, { holes: true });
  const s = Math.min(movie.width / doc.width, movie.height / doc.height);
  const ox = (movie.width - doc.width * s) / 2, oy = (movie.height - doc.height * s) / 2;
  const map = (x: number, y: number): [number, number] => [ox + x * s, oy + y * s];
  const fills: PathNode[] = [], strokes: VNode[] = [];
  let skipped = 0;
  const parts = doc.parts.map((p, i) => ({ p, z: p.z ?? i })).sort((a, b) => a.z - b.z).map((x) => x.p);
  for (const part of parts) {
    if (part.hidden || part.undisplayed) continue;
    if (part.raster) { skipped++; continue; }
    const opacity = part.opacity < 1 ? part.opacity : 1;
    let open: { group: number; at: number } | null = null;
    for (const shape of part.shapes) {
      if (shape.hidden || shape.nodes.length < 2) continue;
      const fill = solid(shape.fill);
      if (fill && shape.closed) {
        const sub = shapePath(shape, map);
        if (open && shape.group !== undefined && open.group === shape.group) { const f = fills[open.at]; fills[open.at] = { ...f, d: [...f.d, sub] }; }
        else {
          fills.push({ id: uid('vn'), kind: 'path', d: [sub], rule: shape.evenodd ? 'evenodd' : 'nonzero', opacity, blend: 'normal', ap: { items: [fillItem(paintOf(fill))], effects: [] } });
          open = shape.group !== undefined ? { group: shape.group, at: fills.length - 1 } : null;
        }
      }
      const st = shape.stroke;
      if (st && st.width > 0) strokes.push(makeVStroke({ pts: samples(shape, map), size: Math.max(0.5, st.width * s), thin: 0 }, { id: uid('vn'), opacity, blend: 'normal', ap: { items: [fillItem(paintOf(st.color))], effects: [] } }, null));
    }
  }
  if (!fills.length && !strokes.length) throw new Error(t('This SVG file has no shapes that a vector drawing can hold.'));
  return { frame: { id: uid('vf'), hold: 1, layers: [{ ...baseLayer(), children: [...fills, ...strokes] }] }, skipped };
}
