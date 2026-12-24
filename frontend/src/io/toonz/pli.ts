// Toonz vector levels (.pli): numbered drawings of thick quadratic lines, the crossings of those lines with the color
// of each side (regions.ts makes the filled areas from them), and the level's palette. A file is a run of tags that
// name each other by their place in the file. Versions 5.5 and up, as OpenToonz and Tahoma2D write them. Pure; no DOM.
import { emptyPalette, readStyle, type ToonzPalette } from './palette';

export interface PliStroke {
  /** x, y, thickness of each control point: 2n + 1 of them for n quadratics. y goes up; thickness is a radius. */
  pts: number[];
  loop: boolean;
  style: number;
  /** The groups it is in, outermost first; empty when it is in none. */
  group: number[];
  /** 0 butt, 1 round, 2 projecting. */
  cap: number;
  /** 0 miter, 1 round, 2 bevel. */
  join: number;
}

/** One side of a crossing: line `stroke` leaves it at `w` (0 to 1), upward when `out`, toward branch `next`. */
export interface PliBranch { stroke: number; inter: number; next: number; style: number; w: number; out: boolean }

export interface PliImage { strokes: PliStroke[]; branches: PliBranch[] }
export interface PliLevel { frames: Map<string, PliImage>; palette: ToonzPalette }

const END = 0, SET8 = 1, SET16 = 2, SET32 = 3, CHAIN = 10, GROUP = 14, IMAGE = 16, COLOR = 17, STYLE = 20, CROSS = 21, LOOP = 23, OUTLINE = 24, PRECISION = 25;

type Tag =
  | { t: 'chain'; pts: number[]; loop: boolean }
  | { t: 'group'; type: number; at: number[] }
  | { t: 'image'; id: string; at: number[] }
  | { t: 'color'; color: number }
  | { t: 'style'; id: number; page: number; v: string[] }
  | { t: 'cross'; b: PliBranch[] }
  | { t: 'outline'; cap: number; join: number };

const MAX_POINTS = 20_000_000;

/** `1`, `1a`: the way a cell names a drawing. */
export const frameKey = (n: number, suffix: string): string => `${n}${suffix}`;

export function readPli(b: Uint8Array): PliLevel {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length < 16) throw new Error('The drawing file is empty.');
  const magic = dv.getUint32(0, true);
  if (magic !== 0x4d494c50 && magic !== 0x504c494d) throw new Error('This is not a Toonz vector file.');
  const le = magic === 0x4d494c50;
  const major = b[4], minor = b[5], from = (a: number, c: number): boolean => major > a || (major === a && minor >= c);
  if (!from(5, 5)) throw new Error('This vector file is from an older Toonz than can be read. Open it in OpenToonz or Tahoma2D and save it again.');
  if (major > 150) throw new Error('This vector file is from a newer Toonz than can be read.');
  let p = 6;
  if (from(5, 8)) p += 2 + dv.getUint16(p, le);
  p += 6;   // file length, number of drawings
  let level255 = 0;
  if (!from(5, 7)) level255 = b[p++] / 255;
  p += from(6, 5) ? 3 : 2;   // the gap closing tolerance: only used while painting

  const tags = new Map<number, Tag>();
  const images: Array<Extract<Tag, { t: 'image' }>> = [];
  let palette: Extract<Tag, { t: 'group' }> | null = null;
  let wide = 2, scale = 1 / 128, total = 0;

  while (p < b.length) {
    const at = p;
    let type = b[p++], len = 0;
    if (type === 0xff) { type = dv.getUint16(p, le); p += 2; len = type >> 14; type &= 0x3fff; } else { len = type >> 6; type &= 0x3f; }
    if (len === 1) len = b[p++];
    else if (len === 2) { len = dv.getUint16(p, le); p += 2; } else if (len === 3) { len = dv.getUint32(p, le); p += 4; }
    if (type === END) break;
    let q = p;
    const end = p + len;
    if (end > b.length) break;   // a file cut short: what came before it is kept
    p = end;
    const uint = (): number => { const v = wide === 1 ? b[q] : wide === 2 ? dv.getUint16(q, le) : dv.getUint32(q, le); q += wide; return v; };
    // the sign is its own bit, not two's complement; -0 counts as negative
    const sint = (): number => { const v = uint(), top = wide === 1 ? 0x80 : wide === 2 ? 0x8000 : 0x80000000; return v >= top ? -(v - top) : v; };
    const u16 = (): number => { const v = dv.getUint16(q, le); q += 2; return v; };
    switch (type) {
      case SET8: wide = 1; break;
      case SET16: wide = 2; break;
      case SET32: wide = 4; break;
      case PRECISION: scale = 1 / (sint() || 128); break;
      case CHAIN: case LOOP: {
        const neu = from(5, 7), ratio = neu ? b[q++] / 255 : level255;
        let x = sint(), y = sint(), n: number;
        const pts = [x * scale, y * scale, b[q++] * ratio];
        n = Math.floor((len - 2 * wide - (neu ? 2 : 1)) / (4 * wide + (neu ? 2 : 3)));
        total += n;
        if (total > MAX_POINTS) throw new Error('The drawing file is too large to read.');
        for (; n > 0; n--) {
          x += sint(); y += sint();
          let th: number;
          if (neu) th = b[q++]; else { const v = u16(); th = v & 0x8000 ? -(v & 0x7fff) : v; }
          pts.push(x * scale, y * scale, th * ratio);
          x += sint(); y += sint();
          pts.push(x * scale, y * scale, b[q++] * ratio);
        }
        tags.set(at, { t: 'chain', pts, loop: type === LOOP });
        break;
      }
      case GROUP: {
        const kind = b[q++], list: number[] = [];
        while (q + wide <= end) list.push(uint());
        const g: Tag = { t: 'group', type: kind, at: list };
        tags.set(at, g);
        if (!palette && list.length && tags.get(list[0])?.t === 'style') palette = g;
        break;
      }
      case IMAGE: {
        const n = u16();
        let suffix = '';
        if (major >= 150) {
          const k = dv.getUint32(q, le);
          q += 4;
          if (k > 0 && q + k <= end) { suffix = new TextDecoder().decode(b.subarray(q, q + k)); q += k; }
        } else if (from(6, 6)) { const c = b[q++]; if (c > 0) suffix = String.fromCharCode(c); }
        const list: number[] = [];
        while (q + wide <= end) list.push(uint());
        images.push({ t: 'image', id: frameKey(n, suffix), at: list });
        break;
      }
      case COLOR: q += 2; tags.set(at, { t: 'color', color: q + wide <= end ? uint() : 1 }); break;
      case OUTLINE: tags.set(at, { t: 'outline', cap: b[q], join: b[q + 1] }); break;
      case STYLE: {
        const id = u16(), page = from(5, 6) ? u16() : 0, v: string[] = [];
        while (q < end) {
          const k = b[q++];
          if (k === 1) v.push(String(b[q++]));
          else if (k === 4) v.push(String(u16()));
          else if (k === 2 || k === 3) {
            const whole = u16(), neg = whole >= 0x8000, frac = u16() / 65536;
            v.push(String(neg ? -(whole - 0x8000) - frac : whole + frac));
          } else if (k === 5) { const w = u16(), h = u16(); q += w * h * 4; v.push(''); }
          else if (k === 6) { const n = u16(); v.push(new TextDecoder().decode(b.subarray(q, Math.min(end, q + n)))); q += n; }
          else break;
        }
        tags.set(at, { t: 'style', id, page, v });
        break;
      }
      case CROSS: {
        const n = dv.getUint32(q, le), out: PliBranch[] = [];
        q += 4;
        if (n > len) break;
        for (let i = 0; i < n && q < end; i++) {
          const stroke = sint(), cur = sint(), next = uint(), style = u16();
          let w: number;
          if (b[q] & 0x80) w = b[q++] & 1;
          else { const hi = dv.getUint32(q, false), lo = dv.getUint32(q + 4, le); q += 8; const f = new DataView(new ArrayBuffer(8)); f.setUint32(0, hi); f.setUint32(4, lo); w = f.getFloat64(0); }
          out.push({ stroke, inter: Math.abs(cur) - 1, next, style, w, out: cur > 0 });
        }
        tags.set(at, { t: 'cross', b: out });
        break;
      }
      default: break;
    }
  }

  const frames = new Map<string, PliImage>();
  let groups = 0;
  for (const im of images) {
    const img: PliImage = { strokes: [], branches: [] };
    let style = 1, cap = 1, join = 1;
    const walk = (list: number[], group: number[], depth: number): void => {
      for (const o of list) {
        const t = tags.get(o);
        if (!t) continue;
        if (t.t === 'color') style = t.color;
        else if (t.t === 'outline') { cap = t.cap; join = t.join; }
        else if (t.t === 'chain') img.strokes.push({ pts: t.pts, loop: t.loop, style, group, cap, join });
        else if (t.t === 'group' && depth < 64) walk(t.at, [...group, ++groups], depth + 1);
        else if (t.t === 'cross') img.branches = t.b;
      }
    };
    walk(im.at, [], 0);
    frames.set(im.id, img);
  }
  return { frames, palette: palette ? paletteOf(palette.at.map((o) => tags.get(o)), from(5, 6)) : emptyPalette() };
}

/** The palette group: perhaps a reference picture's path, then the page names, then the styles, then the keys of an animated palette (left out). */
function paletteOf(list: Array<Tag | undefined>, paged: boolean): ToonzPalette {
  const out = emptyPalette();
  let pages = !paged;
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    if (!s || s.t !== 'style') continue;
    if (i === 0 && s.v.length === 1 && s.v[0].startsWith('refimage')) continue;
    if (!pages) { pages = true; continue; }
    if (!s.v.length) break;
    if (s.page === 65535 || s.id < 1) continue;
    while (out.styles.length < s.id) out.styles.push({ name: '', color: [255, 0, 0, 255] });
    out.styles[s.id] = readStyle(s.v);
  }
  return out;
}
