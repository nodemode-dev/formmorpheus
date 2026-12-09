// SVG path data as absolute segments (M, L, C, Q, Z), so a fill can be moved, scaled, flattened for the area
// operations and written back. Arcs become cubic curves; H, V, S and T become L, C and Q. Pure.

export type Seg =
  | { c: 'M'; x: number; y: number }
  | { c: 'L'; x: number; y: number }
  | { c: 'C'; x1: number; y1: number; x2: number; y2: number; x: number; y: number }
  | { c: 'Q'; x1: number; y1: number; x: number; y: number }
  | { c: 'Z' };

const NUM = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;
const ARGS: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };

/** An arc's arguments in sevens. Its two flags are single digits that may touch what follows ("0 01 2 2"). */
function arcArgs(text: string): number[][] {
  const out: number[][] = [];
  let i = 0;
  const skip = (): void => { while (i < text.length && /[\s,]/.test(text[i])) i++; };
  const number = (): number | null => {
    skip();
    const m = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/.exec(text.slice(i));
    if (!m) return null;
    i += m[0].length;
    return Number(m[0]);
  };
  const flag = (): number | null => { skip(); const ch = text[i]; if (ch !== '0' && ch !== '1') return null; i++; return Number(ch); };
  for (;;) {
    const rx = number(), ry = number(), rot = number(), large = flag(), sweep = flag(), x = number(), y = number();
    if (rx === null || ry === null || rot === null || large === null || sweep === null || x === null || y === null) break;
    out.push([rx, ry, rot, large, sweep, x, y]);
  }
  return out;
}

function tokens(d: string): Array<{ cmd: string; args: number[] }> {
  const out: Array<{ cmd: string; args: number[] }> = [];
  const re = /([MmLlHhVvCcSsQqTtAaZz])([^MmLlHhVvCcSsQqTtAaZz]*)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(d))) {
    const cmd = m[1];
    const nums = m[2].match(NUM)?.map(Number) ?? [];
    // arc flags may be written together ("a1 1 0 01 2 2"): split a run of flag digits
    const n = ARGS[cmd.toLowerCase()];
    if (n === 0) { out.push({ cmd, args: [] }); continue; }
    if (cmd.toLowerCase() === 'a') {
      for (const args of arcArgs(m[2])) out.push({ cmd, args });
      continue;
    }
    for (let i = 0; i + n <= nums.length; i += n) {
      // further pairs after a moveto are lineto
      const c = i === 0 ? cmd : cmd === 'm' ? 'l' : cmd === 'M' ? 'L' : cmd;
      out.push({ cmd: c, args: nums.slice(i, i + n) });
    }
  }
  return out;
}

/** Cubic curves for one SVG elliptical arc (endpoint form), in quarter turns at most. */
function arcToCubics(x1: number, y1: number, rxIn: number, ryIn: number, angle: number, large: number, sweep: number, x2: number, y2: number): Seg[] {
  if (x1 === x2 && y1 === y2) return [];
  let rx = Math.abs(rxIn), ry = Math.abs(ryIn);
  if (!rx || !ry) return [{ c: 'L', x: x2, y: y2 }];
  const phi = (angle * Math.PI) / 180, cos = Math.cos(phi), sin = Math.sin(phi);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  const x1p = cos * dx + sin * dy, y1p = -sin * dx + cos * dy;
  const lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
  const sign = large === sweep ? -1 : 1;
  const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
  const coef = sign * Math.sqrt(Math.max(0, num / (rx * rx * y1p * y1p + ry * ry * x1p * x1p)));
  const cxp = (coef * rx * y1p) / ry, cyp = (-coef * ry * x1p) / rx;
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2, cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
  const ang = (ux: number, uy: number, vx: number, vy: number): number => {
    const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    return a;
  };
  const t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
  if (!sweep && dt > 0) dt -= Math.PI * 2;
  if (sweep && dt < 0) dt += Math.PI * 2;
  const parts = Math.max(1, Math.ceil(Math.abs(dt) / (Math.PI / 2)));
  const step = dt / parts;
  const k = (4 / 3) * Math.tan(step / 4);
  const out: Seg[] = [];
  const pt = (t: number): [number, number] => [cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin, cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos];
  const dv = (t: number): [number, number] => [-rx * Math.sin(t) * cos - ry * Math.cos(t) * sin, -rx * Math.sin(t) * sin + ry * Math.cos(t) * cos];
  for (let i = 0; i < parts; i++) {
    const a = t1 + i * step, b = a + step;
    const [ax, ay] = pt(a), [bx, by] = pt(b), [dax, day] = dv(a), [dbx, dby] = dv(b);
    out.push({ c: 'C', x1: ax + k * dax, y1: ay + k * day, x2: bx - k * dbx, y2: by - k * dby, x: bx, y: by });
  }
  return out;
}

export function parsePath(d: string): Seg[] {
  const out: Seg[] = [];
  let x = 0, y = 0, sx = 0, sy = 0;
  let lastC: [number, number] | null = null, lastQ: [number, number] | null = null;
  for (const { cmd, args: a } of tokens(d)) {
    const rel = cmd === cmd.toLowerCase() && cmd !== 'z';
    const ox = rel ? x : 0, oy = rel ? y : 0;
    let nextC: [number, number] | null = null, nextQ: [number, number] | null = null;
    switch (cmd.toLowerCase()) {
      case 'm': x = a[0] + ox; y = a[1] + oy; sx = x; sy = y; out.push({ c: 'M', x, y }); break;
      case 'l': x = a[0] + ox; y = a[1] + oy; out.push({ c: 'L', x, y }); break;
      case 'h': x = a[0] + (rel ? x : 0); out.push({ c: 'L', x, y }); break;
      case 'v': y = a[0] + (rel ? y : 0); out.push({ c: 'L', x, y }); break;
      case 'c': {
        const s: Seg = { c: 'C', x1: a[0] + ox, y1: a[1] + oy, x2: a[2] + ox, y2: a[3] + oy, x: a[4] + ox, y: a[5] + oy };
        out.push(s); nextC = [s.x2, s.y2]; x = s.x; y = s.y; break;
      }
      case 's': {
        const rx: number = lastC ? 2 * x - lastC[0] : x;
        const ry: number = lastC ? 2 * y - lastC[1] : y;
        const s: Seg = { c: 'C', x1: rx, y1: ry, x2: a[0] + ox, y2: a[1] + oy, x: a[2] + ox, y: a[3] + oy };
        out.push(s); nextC = [s.x2, s.y2]; x = s.x; y = s.y; break;
      }
      case 'q': {
        const s: Seg = { c: 'Q', x1: a[0] + ox, y1: a[1] + oy, x: a[2] + ox, y: a[3] + oy };
        out.push(s); nextQ = [s.x1, s.y1]; x = s.x; y = s.y; break;
      }
      case 't': {
        const qx: number = lastQ ? 2 * x - lastQ[0] : x;
        const qy: number = lastQ ? 2 * y - lastQ[1] : y;
        const s: Seg = { c: 'Q', x1: qx, y1: qy, x: a[0] + ox, y: a[1] + oy };
        out.push(s); nextQ = [qx, qy]; x = s.x; y = s.y; break;
      }
      case 'a': {
        const ex = a[5] + ox, ey = a[6] + oy;
        out.push(...arcToCubics(x, y, a[0], a[1], a[2], a[3] ? 1 : 0, a[4] ? 1 : 0, ex, ey));
        x = ex; y = ey; break;
      }
      case 'z': out.push({ c: 'Z' }); x = sx; y = sy; break;
      default: break;
    }
    lastC = nextC; lastQ = nextQ;
  }
  return out;
}

const r2 = (n: number): string => String(Math.round(n * 100) / 100);

export function segsToD(segs: Seg[]): string {
  let s = '';
  for (const g of segs) {
    if (g.c === 'Z') s += 'Z';
    else if (g.c === 'C') s += `C${r2(g.x1)} ${r2(g.y1)} ${r2(g.x2)} ${r2(g.y2)} ${r2(g.x)} ${r2(g.y)}`;
    else if (g.c === 'Q') s += `Q${r2(g.x1)} ${r2(g.y1)} ${r2(g.x)} ${r2(g.y)}`;
    else s += `${g.c}${r2(g.x)} ${r2(g.y)}`;
  }
  return s;
}

/** Every point of the path through `fn` (an affine map keeps curves exact). */
export function mapSegs(segs: Seg[], fn: (x: number, y: number) => [number, number]): Seg[] {
  return segs.map((g): Seg => {
    if (g.c === 'Z') return g;
    const [x, y] = fn(g.x, g.y);
    if (g.c === 'C') { const [x1, y1] = fn(g.x1, g.y1); const [x2, y2] = fn(g.x2, g.y2); return { c: 'C', x1, y1, x2, y2, x, y }; }
    if (g.c === 'Q') { const [x1, y1] = fn(g.x1, g.y1); return { c: 'Q', x1, y1, x, y }; }
    return { c: g.c, x, y };
  });
}

export type Ring = Array<[number, number]>;

/** The path as closed rings of points; curves are cut into pieces no longer than `step` pixels. */
export function flatten(segs: Seg[], step = 2): Ring[] {
  const rings: Ring[] = [];
  let cur: Ring = [];
  let x = 0, y = 0;
  const close = (): void => { if (cur.length >= 3) rings.push(cur); cur = []; };
  for (const g of segs) {
    if (g.c === 'M') { close(); x = g.x; y = g.y; cur.push([x, y]); continue; }
    if (g.c === 'Z') { close(); continue; }
    if (!cur.length) cur.push([x, y]);
    if (g.c === 'L') { x = g.x; y = g.y; cur.push([x, y]); continue; }
    const len = Math.hypot(g.x - x, g.y - y) + (g.c === 'C' ? Math.hypot(g.x1 - x, g.y1 - y) + Math.hypot(g.x2 - g.x1, g.y2 - g.y1) : Math.hypot(g.x1 - x, g.y1 - y));
    const n = Math.max(2, Math.min(200, Math.ceil(len / step)));
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = 1 - t;
      if (g.c === 'C') cur.push([u * u * u * x + 3 * u * u * t * g.x1 + 3 * u * t * t * g.x2 + t * t * t * g.x, u * u * u * y + 3 * u * u * t * g.y1 + 3 * u * t * t * g.y2 + t * t * t * g.y]);
      else cur.push([u * u * x + 2 * u * t * g.x1 + t * t * g.x, u * u * y + 2 * u * t * g.y1 + t * t * g.y]);
    }
    x = g.x; y = g.y;
  }
  close();
  return rings;
}

export function ringsToD(rings: Ring[]): string {
  return rings.filter((r) => r.length >= 3).map((r) => `M${r.map(([px, py]) => `${r2(px)} ${r2(py)}`).join('L')}Z`).join('');
}

export function boundsOfRings(rings: Ring[]): { x: number; y: number; w: number; h: number } | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of rings) for (const [x, y] of r) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return Number.isFinite(x0) ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

/** Fewer points along a polyline, keeping it within `tol` pixels (Ramer, Douglas and Peucker). */
export function simplify(pts: Ring, tol: number, closed = false): Ring {
  if (pts.length < 4) return pts.slice();
  const keep = new Uint8Array(pts.length);
  keep[0] = 1; keep[pts.length - 1] = 1;
  const stack: Array<[number, number]> = [[0, pts.length - 1]];
  const t2 = tol * tol;
  while (stack.length) {
    const [a, b] = stack.pop() as [number, number];
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    let worst = -1, at = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i];
      let d2: number;
      if (!l2) d2 = (px - ax) ** 2 + (py - ay) ** 2;
      else {
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
        d2 = (px - ax - t * dx) ** 2 + (py - ay - t * dy) ** 2;
      }
      if (d2 > worst) { worst = d2; at = i; }
    }
    if (worst > t2 && at > 0) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  const out = pts.filter((_, i) => keep[i]);
  return closed && out.length > 3 && out[0][0] === out[out.length - 1][0] && out[0][1] === out[out.length - 1][1] ? out.slice(0, -1) : out;
}
