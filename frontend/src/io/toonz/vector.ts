// One Toonz vector drawing as formvector nodes: the filled areas under the lines, group by group, in the order Toonz draws
// them. A line of one width stays a path with a stroke, a line whose width changes becomes a brush stroke; the colors
// are links to the palette's swatches, so changing a swatch recolors every drawing. Pure; no DOM.
import type { AppearanceItem, Anchor, Color, FillItem, GroupNode, LayerNode, Paint, PathNode, StrokeItem, StrokeNode, SubPath, Swatch, VNode } from '@formai/vector/engine/types';
import { uid } from '../../engine/model';
import { baseLayer } from '../../engine/vector-doc';
import type { ToonzPalette, ToonzStyle } from './palette';
import { chunkAt, regionsOf, type Region } from './regions';
import type { PliImage, PliStroke } from './pli';

/** Stage units to movie pixels: `k` pixels for one unit, the middle of the stage at `cx`, `cy`; y turns over. */
export interface Place { k: number; cx: number; cy: number }

const rgb = (s: ToonzStyle): Color => ({ kind: 'rgb', r: s.color[0], g: s.color[1], b: s.color[2] });
const paints = (s: ToonzStyle | undefined): s is ToonzStyle => !!s && (s.color[3] > 0 || (!!s.grad && s.grad.to[3] > 0));

export const swatchId = (level: string, i: number): string => `tz-${level}-${i}`;

/** The palette as swatches that recolor whatever uses them. */
export function swatchesOf(level: string, name: string, p: ToonzPalette, used: Set<number>): Swatch[] {
  return p.styles.flatMap((s, i): Swatch[] => (i && used.has(i) ? [{ id: swatchId(level, i), name: s.name && !/^color_\d+$/.test(s.name) ? s.name : `${name} ${i}`, paint: { type: 'color', color: rgb(s) }, global: true, spot: false, group: name }] : []));
}

const r2 = (n: number): number => Math.round(n * 100) / 100;

export function drawVectorLevel(img: PliImage, pal: ToonzPalette, level: string, at: Place, used: Set<number>): LayerNode[] {
  const X = (x: number): number => r2(at.cx + x * at.k), Y = (y: number): number => r2(at.cy - y * at.k);
  const flat = (i: number, s: ToonzStyle): Paint => { used.add(i); return { type: 'color', color: rgb(s), swatch: swatchId(level, i) }; };
  const base = { opacity: 1, blend: 'normal' as const };
  const looks = (items: AppearanceItem[]) => ({ items, effects: [] });

  /** Quadratics as the cubic anchors of a path; a point where two of them meet keeps both its handles. */
  const curve = (list: Array<[number, number, number, number, number, number]>, closed: boolean): SubPath => {
    const pts: Anchor[] = [];
    const third = (a: number, b: number): number => a + ((b - a) * 2) / 3;
    list.forEach(([x0, y0, x1, y1, x2, y2], i) => {
      if (!i) pts.push({ x: X(x0), y: Y(y0), ix: X(x0), iy: Y(y0), ox: X(x0), oy: Y(y0) });
      const a = pts[pts.length - 1];
      a.ox = X(third(x0, x1)); a.oy = Y(third(y0, y1));
      pts.push({ x: X(x2), y: Y(y2), ix: X(third(x2, x1)), iy: Y(third(y2, y1)), ox: X(x2), oy: Y(y2) });
    });
    if (closed && pts.length > 2) {
      const a = pts[0], z = pts[pts.length - 1];
      if (Math.hypot(a.x - z.x, a.y - z.y) < 0.05) { a.ix = z.ix; a.iy = z.iy; pts.pop(); }
    }
    for (const p of pts) {
      const ux = p.x - p.ix, uy = p.y - p.iy, vx = p.ox - p.x, vy = p.oy - p.y, l = Math.hypot(ux, uy) * Math.hypot(vx, vy);
      if (l > 1e-6 && (ux * vx + uy * vy) / l > 0.999) p.smooth = true;
    }
    return { pts, closed };
  };

  /** Part of a line, forward or backward, as quadratics. */
  const part = (s: PliStroke, a: number, b: number): Array<[number, number, number, number, number, number]> => {
    const back = a > b, lo = chunkAt(s, Math.min(a, b)), hi = chunkAt(s, Math.max(a, b)), out: Array<[number, number, number, number, number, number]> = [];
    for (let i = lo.i; i <= hi.i; i++) {
      const u = i === lo.i ? lo.t : 0, v = i === hi.i ? hi.t : 1, o = i * 6, p = s.pts;
      if (v - u < 1e-9) continue;
      const on = (t: number, k: number): number => (1 - t) * (1 - t) * p[o + k] + 2 * t * (1 - t) * p[o + 3 + k] + t * t * p[o + 6 + k];
      const mid = (k: number): number => (1 - u) * (1 - v) * p[o + k] + (u * (1 - v) + v * (1 - u)) * p[o + 3 + k] + u * v * p[o + 6 + k];
      out.push([on(u, 0), on(u, 1), mid(0), mid(1), on(v, 0), on(v, 1)]);
    }
    return back ? out.reverse().map(([x0, y0, x1, y1, x2, y2]) => [x2, y2, x1, y1, x0, y0]) : out;
  };

  const ring = (r: Region): SubPath => curve(r.edges.flatMap((e) => (e.line ? [[e.line[0], e.line[1], (e.line[0] + e.line[2]) / 2, (e.line[1] + e.line[3]) / 2, e.line[2], e.line[3]] as [number, number, number, number, number, number]] : part(img.strokes[e.stroke], e.a, e.b))), true);

  const gradient = (s: ToonzStyle, box: Region['box']): Paint | null => {
    if (!s.grad) return null;
    const lx = box[2] - box[0], ly = box[3] - box[1], to: ToonzStyle = { name: '', color: s.grad.to }, v = s.grad.v;
    const stop = (offset: number, c: ToonzStyle) => ({ offset, color: rgb(c), opacity: c.color[3] / 255, mid: 0.5 });
    const linear = s.grad.kind === 'linear', px = v[linear ? 1 : 0] || 0, py = v[linear ? 2 : 1] || 0;
    const cx = (box[0] + box[2]) / 2 + px * 0.005 * lx, cy = (box[1] + box[3]) / 2 + py * 0.005 * ly;
    if (linear) {
      const a = ((v[0] || 0) * Math.PI) / 180, size = Math.max(0.01, v[3] || 0), dx = Math.cos(a) * size, dy = Math.sin(a) * size;
      return { type: 'gradient', gradient: { kind: 'linear', stops: [stop(0, to), stop(1, s)], angle: 0, aspect: 1, geom: { x1: X(cx - dx), y1: Y(cy - dy), x2: X(cx + dx), y2: Y(cy + dy) } } };
    }
    const r1 = Math.max(0.01, 0.005 * Math.max(lx, ly) * (v[2] || 0)), r0 = Math.max(0, Math.min(1, 1 - (v[3] || 0) * 0.01));
    return { type: 'gradient', gradient: { kind: 'radial', stops: [stop(0, to), ...(r0 > 0 ? [stop(r0, to)] : []), stop(1, s)], angle: 0, aspect: 1, geom: { x1: X(cx), y1: Y(cy), x2: X(cx + r1), y2: Y(cy) } } };
  };

  const fill = (r: Region): PathNode | null => {
    const s = pal.styles[r.style];
    if (!r.style || !paints(s)) return null;
    // an area painted over this one needs no hole; one that is empty or see-through does
    const holes = r.holes.filter((h) => { const t = pal.styles[h.style]; return !h.style || !t || !!t.grad || t.color[3] < 255 || s.color[3] < 255; });
    const d = [ring(r), ...holes.map(ring)].filter((sp) => sp.pts.length > 1);
    if (!d.length) return null;
    const item: FillItem = { kind: 'fill', paint: gradient(s, r.box) ?? flat(r.style, s), opacity: s.grad ? 1 : r2(s.color[3] / 255), blend: 'normal', visible: true, effects: [] };
    return { ...base, id: uid('vn'), kind: 'path', d, rule: 'evenodd', ap: looks([item]) };
  };

  const line = (st: PliStroke): PathNode | StrokeNode | null => {
    const s = pal.styles[st.style];
    if (!st.style || !paints(s) || st.pts.length < 3) return null;
    const p = st.pts;
    let lo = Infinity, hi = 0;
    for (let i = 2; i < p.length; i += 3) { lo = Math.min(lo, p[i]); hi = Math.max(hi, p[i]); }
    if (hi <= 0.001) return null;   // a line with no width only bounds the colors
    const opacity = r2(s.color[3] / 255), paint = flat(st.style, s);
    if (p.length >= 9 && hi - Math.max(0, lo) <= Math.max(0.02 * hi, 0.004)) {
      const d = [curve(part(st, 0, 1), st.loop)];
      const item: StrokeItem = {
        kind: 'stroke', paint, width: r2(Math.max(0.1, 2 * hi * at.k)), cap: st.cap === 0 ? 'butt' : st.cap === 2 ? 'square' : 'round', join: st.join === 0 ? 'miter' : st.join === 2 ? 'bevel' : 'round', miter: 4, align: 'center',
        dash: [], dashOffset: 0, dashCorners: false, startArrow: 'none', endArrow: 'none', arrowScale: [100, 100], arrowAlign: 'tip', profile: null, brush: null, opacity, blend: 'normal', visible: true, effects: [],
      };
      return { ...base, id: uid('vn'), kind: 'path', d, rule: 'nonzero', ap: looks([item]) };
    }
    const pts: number[] = [], put = (x: number, y: number, t: number): void => {
      const n = pts.length, px = X(x), py = Y(y);
      if (n && Math.abs(pts[n - 3] - px) < 0.02 && Math.abs(pts[n - 2] - py) < 0.02) return;
      pts.push(px, py, Math.round((Math.max(0, t) / hi) * 1000) / 1000);
    };
    put(p[0], p[1], p[2]);
    for (let i = 0; i + 8 < p.length; i += 6) {
      const len = (Math.hypot(p[i + 3] - p[i], p[i + 4] - p[i + 1]) + Math.hypot(p[i + 6] - p[i + 3], p[i + 7] - p[i + 4])) * at.k;
      const n = Math.max(1, Math.min(24, Math.ceil(len / Math.max(6, hi * at.k * 1.5))));
      for (let k = 1; k <= n; k++) {
        const t = k / n, u = 1 - t, q = (o: number): number => u * u * p[i + o] + 2 * u * t * p[i + 3 + o] + t * t * p[i + 6 + o];
        put(q(0), q(1), q(2));
      }
    }
    const item: FillItem = { kind: 'fill', paint, opacity, blend: 'normal', visible: true, effects: [] };
    return { ...base, id: uid('vn'), kind: 'stroke', pts, size: r2(2 * hi * at.k), thin: 1, ...(st.loop && pts.length > 9 ? { closed: true } : {}), ap: looks([item]) };
  };

  const top: VNode[] = [];
  /** The list a group path draws into: the group still open at that depth, or a new one. */
  const into = (path: number[]): VNode[] => {
    let list = top;
    for (const g of path) {
      const last = list[list.length - 1];
      if (last?.kind === 'group' && last.name === `#${g}`) { list = last.children; continue; }
      const made: GroupNode = { ...base, id: uid('vn'), kind: 'group', name: `#${g}`, children: [], clip: false, ap: looks([]) };
      list.push(made);
      list = made.children;
    }
    return list;
  };
  const areas = new Map<number, Region[]>(), first = (r: Region): number => r.edges.find((e) => e.stroke >= 0)?.stroke ?? 0;
  const sort = (r: Region): void => { const k = first(r); areas.set(k, [...(areas.get(k) ?? []), r]); r.holes.forEach(sort); };
  regionsOf(img).forEach(sort);
  for (let i = 0; i < img.strokes.length;) {
    const path = img.strokes[i].group, key = path.join('.');
    let e = i;
    while (e < img.strokes.length && img.strokes[e].group.join('.') === key) e++;
    const list = into(path), mine: Region[] = [];
    for (let k = i; k < e; k++) mine.push(...(areas.get(k) ?? []));
    // larger areas first, so one inside another is painted after it
    mine.sort((a, b) => b.area - a.area);
    for (const r of mine) { const n = fill(r); if (n) list.push(n); }
    for (let k = i; k < e; k++) { const n = line(img.strokes[k]); if (n) list.push(n); }
    i = e;
  }
  const tidy = (list: VNode[]): VNode[] => list.flatMap((n): VNode[] => {
    if (n.kind !== 'group') return [n];
    const children = tidy(n.children), { name: _n, ...rest } = n;
    return children.length > 1 ? [{ ...rest, children }] : children;
  });
  return [{ ...baseLayer(), children: tidy(top) }];
}
