// Vector drawings (Content.kind 'vector'): which drawing shows when, the outline of a pressure stroke, edits of a
// drawing's strokes and fills, and the area operations (add, subtract, intersect, exclude). Pure; no DOM.
import * as pcModule from 'polygon-clipping';
import type { MultiPolygon } from 'polygon-clipping';
import { uid } from './model';
import { updateAny } from './group-inner-ops';
import type { Content, Movie } from './types';
import type { VecFill, VecFrame, VecPath, VecRef, VecStroke, VectorDoc } from './vector-types';
import { boundsOfRings, flatten, mapSegs, parsePath, ringsToD, segsToD, simplify, type Ring } from './vector-path';
import { flattenPath, movePaths, pathD } from './vector-paths';
import { pathAt } from './vector-path-keys';
import { strokeRings } from './vector-brush';
import { hasObjLayers, paintTree, type PaintNode } from './vector-objects';

// the package's ES build exports one default object while its types declare named functions; this reads either
const polygonClipping = (pcModule as unknown as { default?: typeof pcModule }).default ?? pcModule;

export { VEC_THIN } from './vector-brush';

export function emptyFrame(hold = 1): VecFrame {
  return { id: uid('vf'), hold: Math.max(1, Math.round(hold)), fills: [], strokes: [] };
}

export function newVectorDoc(): VectorDoc {
  return { frames: [emptyFrame(1)] };
}

/** Content-local frame where each drawing starts. */
export function vecStarts(doc: VectorDoc): number[] {
  const out: number[] = [];
  let at = 0;
  for (const f of doc.frames) { out.push(at); at += Math.max(1, f.hold); }
  return out;
}

/** The drawing shown at a content-local frame: each holds for its frames, the last until the block ends. */
export function vecIndexAt(doc: VectorDoc | undefined, local: number): number {
  if (!doc || !doc.frames.length) return -1;
  let at = 0;
  for (let i = 0; i < doc.frames.length - 1; i++) {
    at += Math.max(1, doc.frames[i].hold);
    if (local < at) return i;
  }
  return doc.frames.length - 1;
}

export function isBlankFrame(f: VecFrame): boolean {
  return !f.strokes.length && !f.fills.length && !f.paths?.length;
}

/** The outer ring of a stroke's outline (engine/vector-brush.ts); a closed stroke's hole is left out. */
export function strokeRing(s: VecStroke): Ring {
  return strokeRings(s)[0] ?? [];
}

export function strokeD(s: VecStroke): string {
  return ringsToD(strokeRings(s));
}

export function strokeBounds(s: VecStroke): { x: number; y: number; w: number; h: number } | null {
  return boundsOfRings(strokeRings(s));
}

export function fillBounds(f: VecFill): { x: number; y: number; w: number; h: number } | null {
  return boundsOfRings(flatten(parsePath(f.d), 4));
}

/** The drawing's frame `index` changed by `fn`, inside the block with id `id`. */
export function editFrame(movie: Movie, id: string, index: number, fn: (f: VecFrame) => VecFrame): Movie {
  return updateAny(movie, id, (c) => {
    const doc = c.vec;
    if (!doc || !doc.frames[index]) return c;
    const next = fn(doc.frames[index]);
    if (next === doc.frames[index]) return c;
    const frames = doc.frames.slice();
    frames[index] = next;
    return { ...c, vec: { ...doc, frames } };
  });
}

export function withDoc(movie: Movie, id: string, fn: (doc: VectorDoc) => VectorDoc): Movie {
  return updateAny(movie, id, (c) => (c.vec ? { ...c, vec: fn(c.vec) } : c));
}

export function addStroke(f: VecFrame, s: VecStroke): VecFrame {
  return { ...f, strokes: [...f.strokes, s] };
}

export function addFill(f: VecFrame, fill: VecFill): VecFrame {
  // a new fill goes on top of the other fills, still behind every stroke
  return { ...f, fills: [...f.fills, fill] };
}

export function removeItems(f: VecFrame, refs: VecRef[]): VecFrame {
  const s = new Set(refs.filter((r) => r.kind === 'stroke').map((r) => r.id));
  const fl = new Set(refs.filter((r) => r.kind === 'fill').map((r) => r.id));
  const ph = new Set(refs.filter((r) => r.kind === 'path').map((r) => r.id));
  if (!s.size && !fl.size && !ph.size) return f;
  const out: VecFrame = { ...f, strokes: f.strokes.filter((x) => !s.has(x.id)), fills: f.fills.filter((x) => !fl.has(x.id)) };
  if (f.paths) out.paths = f.paths.filter((p) => !ph.has(p.id));
  return out;
}

/** Moves the picked strokes and fills by dx, dy pixels. */
export function moveItems(f: VecFrame, refs: VecRef[], dx: number, dy: number): VecFrame {
  if (!dx && !dy) return f;
  const s = new Set(refs.filter((r) => r.kind === 'stroke').map((r) => r.id));
  const fl = new Set(refs.filter((r) => r.kind === 'fill').map((r) => r.id));
  const ph = new Set(refs.filter((r) => r.kind === 'path').map((r) => r.id));
  return movePaths({
    ...f,
    strokes: f.strokes.map((x) => (s.has(x.id) ? { ...x, pts: x.pts.map((v, i) => (i % 3 === 0 ? v + dx : i % 3 === 1 ? v + dy : v)) } : x)),
    fills: f.fills.map((x) => (fl.has(x.id) ? { ...x, d: segsToD(mapSegs(parsePath(x.d), (px, py) => [px + dx, py + dy])) } : x)),
  }, ph, dx, dy);
}

/** Recolours the picked strokes and fills. */
export function colorItems(f: VecFrame, refs: VecRef[], color: string): VecFrame {
  const s = new Set(refs.filter((r) => r.kind === 'stroke').map((r) => r.id));
  const fl = new Set(refs.filter((r) => r.kind === 'fill').map((r) => r.id));
  const ph = new Set(refs.filter((r) => r.kind === 'path').map((r) => r.id));
  const out: VecFrame = { ...f, strokes: f.strokes.map((x) => (s.has(x.id) ? { ...x, color } : x)), fills: f.fills.map((x) => (fl.has(x.id) ? { ...x, color } : x)) };
  // a path's line takes the colour; its fill is set with the Fill tool
  if (f.paths) out.paths = f.paths.map((p) => (ph.has(p.id) ? { ...p, stroke: color } : p));
  return out;
}

/**
 * Moves the pen samples of a stroke near sample `at` by dx, dy: the sample itself all the way, its neighbours less
 * the further they are along the line, out to `reach` pixels; so a drawn line bends like a soft curve.
 */
export function bendStroke(s: VecStroke, at: number, dx: number, dy: number, reach: number): VecStroke {
  const n = Math.floor(s.pts.length / 3);
  if (at < 0 || at >= n) return s;
  const pts = s.pts.slice();
  const dist = new Float64Array(n);
  for (let i = at + 1; i < n; i++) dist[i] = dist[i - 1] + Math.hypot(s.pts[i * 3] - s.pts[(i - 1) * 3], s.pts[i * 3 + 1] - s.pts[(i - 1) * 3 + 1]);
  for (let i = at - 1; i >= 0; i--) dist[i] = dist[i + 1] + Math.hypot(s.pts[i * 3] - s.pts[(i + 1) * 3], s.pts[i * 3 + 1] - s.pts[(i + 1) * 3 + 1]);
  for (let i = 0; i < n; i++) {
    const w = reach > 0 ? Math.max(0, 1 - dist[i] / reach) : i === at ? 1 : 0;
    if (!w) continue;
    const k = w * w * (3 - 2 * w);
    pts[i * 3] += dx * k;
    pts[i * 3 + 1] += dy * k;
  }
  return { ...s, pts };
}

/** The samples a stroke's points sit on: the ones its simplified line keeps, so a long line shows a handful. */
export function strokeNodes(s: VecStroke, tol = 6): number[] {
  const n = Math.floor(s.pts.length / 3);
  if (n <= 2) return Array.from({ length: n }, (_, i) => i);
  const ring: Ring = Array.from({ length: n }, (_, i): [number, number] => [s.pts[i * 3], s.pts[i * 3 + 1]]);
  const kept = simplify(ring, tol);
  const out: number[] = [];
  let j = 0;
  for (const [x, y] of kept) {
    while (j < n && (ring[j][0] !== x || ring[j][1] !== y)) j++;
    if (j < n) out.push(j);
  }
  return out;
}

export type AreaOp = 'union' | 'subtract' | 'intersect' | 'exclude';

export function itemArea(f: VecFrame, r: VecRef): MultiPolygon | null {
  if (r.kind === 'stroke') {
    const s = f.strokes.find((x) => x.id === r.id);
    const rings = s ? strokeRings(s) : [];
    if (!rings.length || rings[0].length < 3) return null;
    const outer = polygonClipping.union([[rings[0]]]);
    // a closed stroke's inside is its hole, not part of its area
    return rings[1] && rings[1].length >= 3 ? polygonClipping.difference(outer, [[rings[1]]]) : outer;
  }
  if (r.kind === 'path') {
    // a closed path is its inside; an open one has no area to combine
    const p = f.paths?.find((x) => x.id === r.id);
    if (!p || !p.closed || p.pts.length < 3) return null;
    const ring = flattenPath(p.pts, true, 1).map((q): [number, number] => [q.x, q.y]);
    return ring.length >= 3 ? polygonClipping.union([[ring]]) : null;
  }
  const fill = f.fills.find((x) => x.id === r.id);
  if (!fill) return null;
  const rings = flatten(parsePath(fill.d), 1.5);
  if (!rings.length) return null;
  const polys: MultiPolygon = rings.map((ring) => [ring]);
  return fill.rule === 'nonzero' ? polygonClipping.union(polys[0], ...polys.slice(1)) : polygonClipping.xor(polys[0], ...polys.slice(1));
}

/**
 * The picked strokes and fills combined into one fill, in drawing order: Add joins them, Subtract takes the upper
 * ones out of the lowest, Intersect keeps where all overlap, Exclude keeps where an odd number overlap. The fill takes
 * the lowest one's colour and its place among the fills; the picked items go. Null when there is nothing left.
 */
export function combine(f: VecFrame, refs: VecRef[], op: AreaOp): { frame: VecFrame; id: string } | null {
  const paths = f.paths ?? [];
  const order = (r: VecRef): number => (r.kind === 'fill' ? f.fills.findIndex((x) => x.id === r.id) : r.kind === 'path' ? f.fills.length + paths.findIndex((x) => x.id === r.id) : f.fills.length + paths.length + f.strokes.findIndex((x) => x.id === r.id));
  const has = (r: VecRef): boolean => (r.kind === 'fill' ? f.fills.some((x) => x.id === r.id) : r.kind === 'path' ? paths.some((x) => x.id === r.id && x.closed) : f.strokes.some((x) => x.id === r.id));
  const picked = refs.filter((r) => order(r) >= 0 && has(r)).sort((a, b) => order(a) - order(b));
  if (picked.length < 2) return null;
  const areas = picked.map((r) => itemArea(f, r)).filter((a): a is MultiPolygon => !!a && a.length > 0);
  if (areas.length < 2) return null;
  const [first, ...rest] = areas;
  const out = op === 'union' ? polygonClipping.union(first, ...rest)
    : op === 'subtract' ? polygonClipping.difference(first, ...rest)
      : op === 'intersect' ? polygonClipping.intersection(first, ...rest)
        : polygonClipping.xor(first, ...rest);
  const low = picked[0];
  const lowPath = low.kind === 'path' ? paths.find((x) => x.id === low.id) : null;
  const src = lowPath ? { color: lowPath.fill ?? lowPath.stroke ?? '#000000', alpha: lowPath.alpha } : low.kind === 'fill' ? f.fills.find((x) => x.id === low.id) : f.strokes.find((x) => x.id === low.id);
  const rings: Ring[] = out.flatMap((poly) => poly.map((ring) => simplify(ring as Ring, 0.25, true)));
  const fill: VecFill = { id: uid('vp'), d: ringsToD(rings), color: src?.color ?? '#000000', ...(src?.alpha !== undefined && src.alpha < 1 ? { alpha: src.alpha } : {}) };
  const without = removeItems(f, picked);
  if (!rings.length) return { frame: without, id: '' };
  const at = low.kind === 'fill' ? Math.min(f.fills.findIndex((x) => x.id === low.id), without.fills.length) : without.fills.length;
  const fills = without.fills.slice();
  fills.splice(at, 0, fill);
  return { frame: { ...without, fills }, id: fill.id };
}

/** A new drawing at content-local frame `local`: the one showing there ends just before, and the new one is empty, or a copy of it. */
export function insertDrawing(doc: VectorDoc, local: number, copy: boolean): { doc: VectorDoc; index: number } | null {
  const i = vecIndexAt(doc, local);
  if (i < 0) return null;
  const starts = vecStarts(doc);
  const k = local - starts[i];
  if (k <= 0) return null;
  const src = doc.frames[i];
  const last = i === doc.frames.length - 1;
  const fresh: VecFrame = copy
    ? { ...src, id: uid('vf'), hold: last ? 1 : Math.max(1, src.hold - k), strokes: src.strokes.map((s) => ({ ...s, id: uid('vs') })), fills: src.fills.map((x) => ({ ...x, id: uid('vp') })), ...(src.paths ? { paths: src.paths.map(({ keys: _k, ...p }) => ({ ...p, id: uid('vh') })) } : {}) }
    : { ...emptyFrame(last ? 1 : Math.max(1, src.hold - k)) };
  const frames = doc.frames.slice();
  frames[i] = { ...src, hold: k };
  frames.splice(i + 1, 0, fresh);
  return { doc: { ...doc, frames }, index: i + 1 };
}

/** Every drawing with its strokes and fills renumbered (a pasted or duplicated block must not share ids). */
export function freshIds(doc: VectorDoc): VectorDoc {
  return { frames: doc.frames.map((f) => ({ ...f, id: uid('vf'), strokes: f.strokes.map((s) => ({ ...s, id: uid('vs') })), fills: f.fills.map((x) => ({ ...x, id: uid('vp') })), ...(f.paths ? { paths: f.paths.map((p) => ({ ...p, id: uid('vh') })) } : {}) })) };
}

const esc = (s: string): string => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch] as string);

/**
 * One path as SVG, with its gradient, caps, joins and dashes. A line inside the edge is twice as wide and clipped to
 * the shape; one outside is twice as wide and painted under the fill (paint-order), which hides its inner half.
 */
function pathSvg(p: VecPath, frame: number): string {
  const d = esc(pathD(pathAt(p, frame), p.closed));
  const pre: string[] = [];
  let fill = p.closed && p.fill ? esc(p.fill) : 'none';
  if (p.closed && p.fill && p.grad && p.grad.stops.length >= 2) {
    const g = p.grad, id = `g-${p.id}`;
    const stops = g.stops.map((s) => `<stop offset="${Math.max(0, Math.min(1, s.at))}" stop-color="${esc(s.color)}"/>`).join('');
    pre.push(g.type === 'radial'
      ? `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${g.x1}" cy="${g.y1}" r="${Math.max(1, Math.hypot(g.x2 - g.x1, g.y2 - g.y1))}">${stops}</radialGradient>`
      : `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${g.x1}" y1="${g.y1}" x2="${g.x2}" y2="${g.y2}">${stops}</linearGradient>`);
    fill = `url(#${id})`;
  }
  let stroke = '';
  if (p.stroke) {
    const side = p.closed && p.align && p.align !== 'center' ? p.align : null;
    const w = (p.width ?? 4) * (side ? 2 : 1);
    stroke = ` stroke="${esc(p.stroke)}" stroke-width="${w}" stroke-linecap="${p.cap ?? 'round'}" stroke-linejoin="${p.join ?? 'round'}"`;
    if (p.dash?.length) stroke += ` stroke-dasharray="${p.dash.join(' ')}"`;
    if (side === 'outside') stroke += ' paint-order="stroke"';
    if (side === 'inside') { pre.push(`<clipPath id="c-${p.id}"><path d="${d}"/></clipPath>`); stroke += ` clip-path="url(#c-${p.id})"`; }
  }
  const op = p.alpha !== undefined && p.alpha < 1 ? ` opacity="${p.alpha}"` : '';
  return `${pre.join('')}<path d="${d}" fill="${fill}"${stroke}${op}/>`;
}

/**
 * One drawing of the block as an SVG file of the movie's size: its fills, then its strokes as filled outlines. With
 * `doc`'s object layers: one group per layer, hidden ones left out, a clipping one masked by the alpha of the one below.
 */
export function frameSvg(f: VecFrame, movie: Movie, frame = -1, doc?: VectorDoc): string {
  const items = (fr: VecFrame): string[] => {
    const out: string[] = [];
    for (const x of fr.fills) out.push(`<path d="${esc(x.d)}" fill="${esc(x.color)}"${x.alpha !== undefined && x.alpha < 1 ? ` fill-opacity="${x.alpha}"` : ''} fill-rule="${x.rule ?? 'evenodd'}"/>`);
    for (const p of fr.paths ?? []) out.push(pathSvg(p, frame));
    for (const s of fr.strokes) if (!s.guide) out.push(`<path d="${esc(strokeD(s))}" fill="${esc(s.color)}"${s.alpha !== undefined && s.alpha < 1 ? ` fill-opacity="${s.alpha}"` : ''}/>`);
    return out;
  };
  const defs: string[] = [];
  const nodes = (list: PaintNode[]): string[] => {
    const out: string[] = [];
    let mask: string | null = null;
    list.forEach((n, k) => {
      const inner = (n.frame ? items(n.frame) : nodes(n.children)).join('');
      if (n.clip && mask) { out.push(`<g mask="url(#${mask})">${inner}</g>`); return; }
      mask = null;
      if (list[k + 1]?.clip) {
        mask = `m-${n.id || 'base'}-${defs.length}`;
        defs.push(`<mask id="${mask}" mask-type="alpha" style="mask-type:alpha" maskUnits="userSpaceOnUse" x="0" y="0" width="${movie.width}" height="${movie.height}">${inner}</mask>`);
      }
      out.push(`<g>${inner}</g>`);
    });
    return out;
  };
  const body = doc && hasObjLayers(doc) ? nodes(paintTree(doc, f)) : items(f);
  const head = defs.length ? `<defs>${defs.join('')}</defs>\n` : '';
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${movie.width}" height="${movie.height}" viewBox="0 0 ${movie.width} ${movie.height}">\n${head}${body.join('\n')}\n</svg>\n`;
}

/** The vector document of a block, or an empty one when a file lost it. */
export function docOf(c: Content): VectorDoc {
  return c.vec ?? newVectorDoc();
}
