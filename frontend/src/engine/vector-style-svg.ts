// Vector items through their palette styles as SVG, matching engine/vector-style-draw.ts: a gradient fitted to the
// item's box, a tile as a <pattern> laid over the movie, a profile outline as path data, stamps as one path per
// color. Definitions gather in `SvgDefs` and go into the file's <defs>. Pure, no DOM.
import type { VecStroke, VecStyle } from './vector-types';
import { styleKind } from './vector-style-kinds';
import { gradInBox, shapeSig, strokeGeo, type Box } from './vector-style-draw';
import { ringsToD } from './vector-path';

export interface SvgDefs { list: string[]; tiles: Map<string, string>; seq: number }

export const newDefs = (): SvgDefs => ({ list: [], tiles: new Map(), seq: 0 });

const esc = (s: string): string => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch] as string);
const n2 = (v: number): string => String(Math.round(v * 100) / 100);

/** The fill (or stroke) value for an area painted with style `s`: a color, or a url() of a definition it adds. */
export function svgPaint(s: VecStyle, box: Box | null, defs: SvgDefs): string {
  const p = styleKind(s).paint?.(s);
  if (!p || p.type === 'color') return esc(s.color);
  if (p.type === 'grad') {
    if (!box) return esc(s.color);
    const g = p.grad, q = gradInBox(g, box), id = `sg${defs.seq++}`;
    const stops = g.stops.map((x) => `<stop offset="${Math.max(0, Math.min(1, x.at))}" stop-color="${esc(x.color)}"/>`).join('');
    defs.list.push(g.type === 'radial'
      ? `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${n2(q.x1)}" cy="${n2(q.y1)}" r="${n2(q.r)}" fx="${n2(q.fx)}" fy="${n2(q.fy)}">${stops}</radialGradient>`
      : `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n2(q.x1)}" y1="${n2(q.y1)}" x2="${n2(q.x2)}" y2="${n2(q.y2)}">${stops}</linearGradient>`);
    return `url(#${id})`;
  }
  const key = `${shapeSig(s)}|${s.color}|${p.color2}`;
  let id = defs.tiles.get(key);
  if (!id) {
    id = `st${defs.seq++}`;
    defs.tiles.set(key, id);
    const t = p.tile, col = (c: 1 | 2): string => esc(c === 1 ? s.color : p.color2);
    const prims = t.prims.map((q) => {
      const op = q.a !== undefined && q.a < 1 ? ` fill-opacity="${q.a}"` : '';
      return q.kind === 'rect' ? `<rect x="${n2(q.x)}" y="${n2(q.y)}" width="${n2(q.w)}" height="${n2(q.h)}" fill="${col(q.c)}"${op}/>` : `<circle cx="${n2(q.x)}" cy="${n2(q.y)}" r="${n2(q.r)}" fill="${col(q.c)}"${op}/>`;
    }).join('');
    defs.list.push(`<pattern id="${id}" patternUnits="userSpaceOnUse" width="${n2(t.w)}" height="${n2(t.h)}"${t.angle ? ` patternTransform="rotate(${n2(t.angle)})"` : ''}><rect width="${n2(t.w)}" height="${n2(t.h)}" fill="${col(t.bg)}"/>${prims}</pattern>`);
  }
  return `url(#${id})`;
}

const op = (a: number): string => (a < 1 ? ` fill-opacity="${n2(a)}"` : '');

/** A brush stroke drawn with style `s` (its profile outline, or its stamps) as SVG elements; `own` is its plain outline. */
export function strokeSvg(st: VecStroke, s: VecStyle, alpha: number, own: () => string, defs: SvgDefs): string {
  const k = styleKind(s);
  if (!k.outline && !k.stamps && (!k.paint || k.paint(s).type === 'color')) return `<path d="${esc(own())}" fill="${esc(s.color)}"${op(alpha)}/>`;
  const g = strokeGeo(st, s);
  if (g.stamps) return g.stamps.map((x) => `<path d="${esc(x.d)}" fill="${esc(x.color ?? s.color)}"${op(alpha)}/>`).join('');
  return `<path d="${esc(k.outline ? ringsToD(g.rings) : own())}" fill="${svgPaint(s, g.box, defs)}"${op(alpha)}/>`;
}
