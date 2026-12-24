// Toonz raster levels (.tlv): each pixel names a line color, a paint color and how much of each. The colors are in the
// palette beside the file. Versions 13 to 15, as OpenToonz and Tahoma2D write them. Pure; no DOM.
import { lzo1xDecompress } from '../lzo';
import { frameKey } from './pli';
import type { ToonzPalette } from './palette';

export interface TlvFrame { width: number; height: number; dpi: number; rgba(p: ToonzPalette): Uint8ClampedArray<ArrayBuffer> }
export interface TlvLevel { width: number; height: number; ids: string[]; frame(id: string): TlvFrame | null }

const MAX_SIDE = 20000;

export function readTlv(b: Uint8Array): TlvLevel {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const magic = String.fromCharCode(...b.subarray(0, 5));
  const version = /^TLV(1[0-5])$/.exec(magic) ? Number(magic.slice(3)) : 0;
  if (!version) throw new Error('This is not a Toonz raster level.');
  if (version < 13) throw new Error('This raster level is from an older Toonz than can be read. Open it in OpenToonz or Tahoma2D and save it again.');
  let p = 8 + (version >= 14 ? 40 : 0) + 4;
  const width = dv.getInt32(p, true), height = dv.getInt32(p + 4, true), count = dv.getInt32(p + 8, true), table = dv.getInt32(p + 12, true);
  if (width < 1 || height < 1 || width > MAX_SIDE || height > MAX_SIDE || count < 0 || count > 60000) throw new Error('The raster level is damaged.');
  const at = new Map<string, number>();
  p = table;
  for (let i = 0; table > 0 && i < count && p + 13 <= b.length; i++) {
    const n = dv.getInt32(p, true);
    let suffix = '';
    p += 4;
    if (version >= 15) { const k = dv.getInt32(p, true); p += 4; if (k < 0 || p + k > b.length) break; suffix = new TextDecoder().decode(b.subarray(p, p + k)); p += k; }
    else { const c = b[p++]; if (c) suffix = String.fromCharCode(c); }
    at.set(frameKey(n, suffix), dv.getInt32(p, true));
    p += 8;
  }
  const frame = (id: string): TlvFrame | null => {
    const o = at.get(id);
    if (o === undefined || o < 0 || o + 48 > b.length) return null;
    const x0 = dv.getInt32(o, true), y0 = dv.getInt32(o + 4, true), w = dv.getInt32(o + 8, true), h = dv.getInt32(o + 12, true);
    const size = dv.getInt32(o + 16, true), dpi = dv.getFloat64(o + 20, true), from = o + 36;
    if (x0 < 0 || y0 < 0 || w < 0 || h < 0 || x0 + w > width || y0 + h > height || size < 0 || from + size > b.length) throw new Error('The raster level is damaged.');
    return {
      width, height, dpi: Number.isFinite(dpi) && dpi > 0 ? dpi : 0,
      rgba(pal) {
        const out = new Uint8ClampedArray(width * height * 4);
        if (!w || !h) return out;
        const cm = lzo1xDecompress(b.subarray(from + 12, from + size), w * h * 4);
        const colors = pal.styles.map((s) => s.color), none = [0, 0, 0, 0] as const;
        for (let y = 0; y < h; y++) {
          // rows go up in the file
          let d = ((height - 1 - (y0 + y)) * width + x0) * 4, s = y * w * 4;
          for (let x = 0; x < w; x++, s += 4, d += 4) {
            const v = (cm[s] | (cm[s + 1] << 8) | (cm[s + 2] << 16) | (cm[s + 3] << 24)) >>> 0;
            const tone = v & 255, ink = colors[v >>> 20] ?? none, paint = colors[(v >>> 8) & 0xfff] ?? none;
            const a = tone / 255, ia = (ink[3] / 255) * (1 - a), pa = (paint[3] / 255) * a, al = ia + pa;
            if (al <= 0) continue;
            for (let k = 0; k < 3; k++) out[d + k] = (ink[k] * ia + paint[k] * pa) / al;
            out[d + 3] = al * 255;
          }
        }
        return out;
      },
    };
  };
  return { width, height, ids: [...at.keys()], frame };
}
