// Vector brushes: palette style kinds that give a brush stroke's outline a profile drawn along its line (tapered,
// rough, dashed, zigzag, wavy, calligraphic). Each works from the stroke's smoothed centre line and its pressure, so
// it follows the line however it was drawn and stays editable. Pure, no DOM.
import type { VecStroke, VecStyle } from './vector-types';
import type { Ring } from './vector-path';
import { outlineAlong, radiusAt, samples, smoothLine, strokeRings, type S } from './vector-brush';
import { hash01, pnum, registerStyleKind, type StyleParam } from './vector-style-kinds';

/** The smoothed centre line of a stroke, null for a dot. */
export function centreOf(st: VecStroke): { pts: S[]; closed: boolean } | null {
  const raw = samples(st);
  if (raw.length < 2) return null;
  const closed = !!st.closed && raw.length > 2;
  return { pts: smoothLine(raw, Math.max(0.75, st.size * 0.2), closed), closed };
}

/** Points every `step` pixels along a line (pressure carried along), the last point kept. */
export function resample(pts: S[], step: number, closed: boolean): S[] {
  const line = closed ? [...pts, pts[0]] : pts;
  const out: S[] = [line[0]];
  let carry = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let at = step - carry;
    while (at <= len) {
      const t = at / (len || 1);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
      at += step;
    }
    carry = len - (at - step);
    if (out.length > 20000) break;
  }
  const last = line[line.length - 1];
  if (!closed && Math.hypot(last[0] - out[out.length - 1][0], last[1] - out[out.length - 1][1]) > step * 0.25) out.push(last);
  if (closed && out.length > 1 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < step * 0.5) out.pop();
  return out;
}

/** The unit direction at each point, from its neighbours. */
export function dirsOf(pts: Array<[number, number] | S>, closed: boolean): Array<[number, number]> {
  const n = pts.length;
  return pts.map((_, i) => {
    const a = closed ? pts[(i - 1 + n) % n] : pts[Math.max(0, i - 1)];
    const b = closed ? pts[(i + 1) % n] : pts[Math.min(n - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    return [dx / l, dy / l];
  });
}

function lengths(pts: S[]): number[] {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return cum;
}

/** Smooth noise along a line: random values at whole steps, eased between them. */
function valueNoise(x: number, seed: number): number {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return hash01(i, seed) * (1 - u) + hash01(i + 1, seed) * u;
}

const pct = (id: string, label: string, def: number, max = 100, min = 0): StyleParam => ({ id, label, type: 'num', def, min, max, step: 1 });

/** A profile that only changes the width along the line. */
function widthKind(id: string, label: string, params: StyleParam[], width: (st: VecStroke, s: VecStyle, pts: S[], cum: number[], closed: boolean) => { l: number[]; r?: number[] }): void {
  registerStyleKind({
    id, group: 'brush', label, params,
    outline: (st, s) => {
      const c = centreOf(st);
      if (!c) return strokeRings(st);
      const cum = lengths(c.pts);
      const w = width(st, s, c.pts, cum, c.closed);
      return outlineAlong(c.pts, w.l, c.closed, w.r);
    },
  });
}

widthKind('tapered', 'Tapered', [pct('taper', 'Taper', 45, 50, 1)], (st, s, pts, cum) => {
  const t = pnum(s, 'taper', 45) / 100, total = cum[cum.length - 1] || 1;
  return { l: pts.map((p, i) => { const u = cum[i] / total, e = Math.min(u, 1 - u); return radiusAt(st, p[2]) * Math.max(0.04, e >= t ? 1 : Math.sin((e / t) * (Math.PI / 2))); }) };
});

widthKind('rough', 'Rough', [pct('amount', 'Roughness', 45), pct('grain', 'Grain', 60, 400, 5), { id: 'seed', label: 'Seed', type: 'num', def: 1, min: 1, max: 999, step: 1 }], (st, s, pts, cum) => {
  const amt = pnum(s, 'amount', 45) / 100, grain = Math.max(0.5, (st.size * pnum(s, 'grain', 60)) / 100), seed = Math.round(pnum(s, 'seed', 1));
  const side = (k: number) => pts.map((p, i) => {
    const n = valueNoise(cum[i] / grain, seed * 7 + k) * 0.7 + valueNoise((cum[i] / grain) * 3.1, seed * 13 + k) * 0.3;
    return Math.max(0.15, radiusAt(st, p[2]) * (1 + amt * (n - 0.5) * 2));
  });
  return { l: side(1), r: side(2) };
});

widthKind('calligraphic', 'Calligraphic', [{ id: 'angle', label: 'Nib angle', type: 'num', def: 45, min: -90, max: 90, step: 1 }, pct('thin', 'Thinnest', 15, 100, 1)], (st, s, pts, _cum, closed) => {
  const a = (pnum(s, 'angle', 45) * Math.PI) / 180, thin = pnum(s, 'thin', 15) / 100;
  const dirs = dirsOf(pts, closed);
  return { l: pts.map((p, i) => radiusAt(st, p[2]) * (thin + (1 - thin) * Math.abs(Math.sin(Math.atan2(dirs[i][1], dirs[i][0]) - a)))) };
});

registerStyleKind({
  id: 'dashed', group: 'brush', label: 'Dashed',
  params: [pct('dash', 'Dash', 300, 2000, 20), pct('gap', 'Gap', 150, 2000, 20)],
  outline: (st, s) => {
    const c = centreOf(st);
    if (!c) return strokeRings(st);
    const pts = resample(c.pts, Math.max(0.5, st.size * 0.15), c.closed);
    if (c.closed) pts.push(pts[0]);
    const cum = lengths(pts);
    const dash = Math.max(1, (st.size * pnum(s, 'dash', 300)) / 100), gap = Math.max(1, (st.size * pnum(s, 'gap', 150)) / 100);
    const out: Ring[] = [];
    let run: S[] = [];
    const flush = (): void => { if (run.length > 1) out.push(...outlineAlong(run, run.map((p) => radiusAt(st, p[2])), false)); run = []; };
    for (let i = 0; i < pts.length; i++) {
      const on = cum[i] % (dash + gap) < dash;
      if (on) run.push(pts[i]); else flush();
    }
    flush();
    return out;
  },
});

/** A line that swings to either side of the stroke's line: zigzag (straight runs) or wavy (a sine). */
function swingKind(id: 'zigzag' | 'wavy', label: string): void {
  registerStyleKind({
    id, group: 'brush', label,
    params: [pct('amp', 'Height', 100, 800, 5), pct('wave', 'Wavelength', 250, 2000, 20), pct('weight', 'Line weight', 35, 100, 5)],
    outline: (st, s) => {
      const c = centreOf(st);
      if (!c) return strokeRings(st);
      const amp = (st.size * pnum(s, 'amp', 100)) / 100, wave = Math.max(2, (st.size * pnum(s, 'wave', 250)) / 100), weight = pnum(s, 'weight', 35) / 100;
      const pts = resample(c.pts, id === 'zigzag' ? wave / 2 : wave / 16, c.closed);
      const dirs = dirsOf(pts, c.closed), cum = lengths(pts);
      const swung = pts.map((p, i): S => {
        const k = id === 'zigzag' ? (i % 2 ? 1 : -1) * (i === 0 || (!c.closed && i === pts.length - 1) ? 0 : 1) : Math.sin((cum[i] / wave) * Math.PI * 2);
        return [p[0] - dirs[i][1] * amp * k, p[1] + dirs[i][0] * amp * k, p[2]];
      });
      return outlineAlong(swung, swung.map((p) => Math.max(0.3, radiusAt(st, p[2]) * weight)), c.closed);
    },
  });
}
swingKind('zigzag', 'Zigzag');
swingKind('wavy', 'Wavy');
