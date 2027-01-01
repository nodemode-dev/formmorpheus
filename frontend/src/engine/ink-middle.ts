// The middles of lines: how deep every pixel lies in them, the lines thinned to one pixel, the rows of pixels from crossing to
// crossing, where a row turns sharply, and its run evened out. For the lines of a painted picture (ink-lines.ts). Pure, no DOM.

/** Pixels (as places in the picture) one after the other along a line. */
export interface Run { px: number[]; closed: boolean }

/** The square of how far every pixel of `m` is from the nearest one that is not, and 0 outside it. */
export function depths(m: Uint8Array, w: number, h: number): Float32Array {
  const g = new Float32Array(w * h), far = w + h, out = new Float32Array(w * h);
  for (let x = 0; x < w; x++) {
    for (let y = 0, d = 0; y < h; y++) { const i = y * w + x; d = m[i] ? d + 1 : 0; g[i] = d; }
    for (let y = h - 1, d = 0; y >= 0; y--) { const i = y * w + x; d = m[i] ? d + 1 : 0; if (d < g[i]) g[i] = d; }
  }
  const at = new Int32Array(w), from = new Float64Array(w + 1);
  for (let y = 0; y < h; y++) {
    const o = y * w;
    // the lowest of the parabolas that stand on the pixels of the row
    let k = -1;
    for (let x = 0; x < w; x++) {
      const v = Math.min(g[o + x], far), f = v * v + x * x;
      let s = -Infinity;
      while (k >= 0) { const q = at[k], u = Math.min(g[o + q], far); s = (f - (u * u + q * q)) / (2 * (x - q)); if (s > from[k]) break; k--; s = -Infinity; }
      at[++k] = x; from[k] = s;
    }
    from[k + 1] = Infinity;
    for (let x = 0, q = 0; x < w; x++) { if (!m[o + x]) continue; while (from[q + 1] < x) q++; const e = x - at[q], v = Math.min(g[o + at[q]], far); out[o + x] = e * e + v * v; }
  }
  return out;
}

/** Takes the edge off `m`, pixel by pixel, until only the middles of its lines are left, one pixel wide. */
export function thin(m: Uint8Array, w: number, h: number): Uint8Array {
  const s = m.slice(), N = [-w, -w + 1, 1, w + 1, w, w - 1, -1, -w - 1], on = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) { s[x] = 0; s[(h - 1) * w + x] = 0; }
  for (let y = 0; y < h; y++) { s[y * w] = 0; s[y * w + w - 1] = 0; }
  let edge: number[] = [];
  for (let i = 0; i < s.length; i++) if (s[i] && !(s[i - 1] && s[i + 1] && s[i - w] && s[i + w])) { edge.push(i); on[i] = 1; }
  for (let quiet = 0, pass = 0; quiet < 2 && edge.length; pass ^= 1) {
    const gone: number[] = [];
    for (const i of edge) {
      if (!s[i]) continue;
      let count = 0, turns = 0;
      for (let k = 0; k < 8; k++) { const a = s[i + N[k]], b = s[i + N[(k + 1) % 8]]; count += a; if (!a && b) turns++; }
      if (count < 2 || count > 6 || turns !== 1) continue;
      const up = s[i - w], right = s[i + 1], down = s[i + w], left = s[i - 1];
      if (pass ? up && left && (right || down) : down && right && (up || left)) continue;
      gone.push(i);
    }
    for (const i of gone) s[i] = 0;
    quiet = gone.length ? 0 : quiet + 1;
    const next: number[] = [];
    for (const i of edge) if (s[i]) next.push(i); else on[i] = 0;
    for (const i of gone) for (const k of N) if (s[i + k] && !on[i + k]) { on[i + k] = 1; next.push(i + k); }
    edge = next;
  }
  // a pixel in the corner of a step is not needed to hold the line together
  for (let i = w + 1; i < s.length - w - 1; i++) {
    if (!s[i]) continue;
    const u = s[i - w], r = s[i + 1], d = s[i + w], l = s[i - 1];
    if ((u && r && !s[i + w - 1]) || (r && d && !s[i - w - 1]) || (d && l && !s[i - w + 1]) || (l && u && !s[i + w + 1])) {
      let parts = 0;
      for (let k = 0; k < 8; k++) if (!s[i + N[k]] && s[i + N[(k + 1) % 8]]) parts++;
      if (parts + (u && r && !s[i - w + 1] ? -1 : 0) + (r && d && !s[i + w + 1] ? -1 : 0) + (d && l && !s[i + w - 1] ? -1 : 0) + (l && u && !s[i - w - 1] ? -1 : 0) <= 1) s[i] = 0;
    }
  }
  return s;
}

/** The thin lines as rows of pixels from one end or crossing to the next. */
export function runsOf(s: Uint8Array, w: number): Run[] {
  const N = [1, w, -1, -w, w + 1, w - 1, -w - 1, -w + 1], out: Run[] = [], done = new Uint8Array(s.length);
  const beside = (i: number): number[] => {
    const at = N.filter((k) => s[i + k]).map((k) => i + k);
    // a pixel reached round a corner through another one is not a way of its own
    return at.filter((j) => { const d = Math.abs(j - i); return d === 1 || d === w || !at.some((q) => q !== j && (Math.abs(q - i) === 1 || Math.abs(q - i) === w) && (Math.abs(q - j) === 1 || Math.abs(q - j) === w)); });
  };
  const ways = new Map<number, number[]>();
  for (let i = 0; i < s.length; i++) if (s[i]) ways.set(i, beside(i));
  const went = new Set<number>(), key = (a: number, b: number): number => Math.min(a, b) * 16 + N.indexOf(Math.max(a, b) - Math.min(a, b));
  const walk = (from: number, to: number): number[] => {
    const px = [from];
    let was = from, i = to;
    for (;;) {
      went.add(key(was, i)); px.push(i); done[i] = 1;
      const on = ways.get(i) as number[];
      if (on.length !== 2 || i === from) return px;
      const next = on[0] === was ? on[1] : on[0];
      if (went.has(key(i, next))) return px;
      was = i; i = next;
    }
  };
  for (const [i, on] of ways) if (on.length !== 2) { done[i] = 1; for (const j of on) if (!went.has(key(i, j))) out.push({ px: walk(i, j), closed: false }); if (!on.length) out.push({ px: [i], closed: false }); }
  for (const [i, on] of ways) if (!done[i] && on.length === 2) { const px = walk(i, on[0]), closed = px[px.length - 1] === i; if (closed) px.pop(); out.push({ px, closed }); }
  return out;
}

/** The numbers of a row (x, y, half width) evened out along it, each over about `reach` places to both sides; those at `pins`, and the ends of an open row, stay. `first`: 2 for the half widths alone. */
export function evened(p: Float32Array, closed: boolean, reach: number, pins: number[], first = 0): Float32Array {
  const n = p.length / 3;
  if (n < 3) return p;
  const room = new Int32Array(n).fill(n);
  for (const q of closed ? pins : [0, n - 1, ...pins]) for (let i = 0; i < n; i++) { const d = Math.abs(i - q); room[i] = Math.min(room[i], closed ? Math.min(d, n - d) : d); }
  let a: Float32Array = p, b: Float32Array = new Float32Array(p.length);
  for (let far = 1; far <= Math.max(1, reach); far *= 2) for (let t = 0; t < (far < 2 ? 4 : 2); t++) {
    for (let i = 0; i < n; i++) {
      const s = Math.min(far, room[i]), o = i * 3, l = ((i + n - s) % n) * 3, r = ((i + s) % n) * 3;
      for (let k = 0; k < 3; k++) b[o + k] = k < first ? a[o + k] : a[o + k] / 2 + (a[l + k] + a[r + k]) / 4;
    }
    const c = a === p ? new Float32Array(p.length) : a;
    a = b; b = c;
  }
  return a;
}

/** A sharp turn of a row: at which place of it, where its two straight parts would meet, and how far to both sides the thinning rounded it. */
export interface Corner { at: number; x: number; y: number; reach: number }

/** The sharp turns of a row of x, y and half width. `solid`: whether the line is drawn at a place, which it is out to the point of a corner and not past a bend. */
export function cornersOf(p: Float32Array, closed: boolean, solid: (x: number, y: number) => boolean): Corner[] {
  const n = p.length / 3, found: (Corner & { turn: number })[] = [], at = (i: number): number => ((i + n) % n) * 3;
  for (let i = 0; i < n; i++) for (const wide of [1.3, 2.2, 4, 7.5]) {
    const r = p[i * 3 + 2], reach = Math.max(4, Math.round(wide * r)), far = reach + Math.max(6, Math.round(1.3 * r));
    if (closed ? n < 3 * far : i < far || i + far >= n) break;
    const a0 = at(i - far), a1 = at(i - reach), b0 = at(i + reach), b1 = at(i + far), ux = p[a1] - p[a0], uy = p[a1 + 1] - p[a0 + 1], vx = p[b1] - p[b0], vy = p[b1 + 1] - p[b0 + 1], ul = Math.hypot(ux, uy), vl = Math.hypot(vx, vy);
    if (!ul || !vl) break;
    const cos = (ux * vx + uy * vy) / (ul * vl), det = ux * vy - uy * vx, half = Math.sqrt(Math.max(0, (1 + cos) / 2));
    if (cos > 0.62 || half < 0.14 || Math.abs(det) < 1e-6) continue;
    // the sharper the turn, the farther back the two parts run together
    if (reach < (1.1 * r * Math.sqrt(1 - half * half)) / half) continue;
    const t = ((p[b0] - p[a1]) * vy - (p[b0 + 1] - p[a1 + 1]) * vx) / det, x = p[a1] + ux * t, y = p[a1 + 1] + uy * t, off = Math.hypot(x - p[i * 3], y - p[i * 3 + 1]);
    if (off > (r * (1 / half - 1)) / (1 + half) + 2 + 0.3 * r) continue;
    const ox = ux / ul - vx / vl, oy = uy / ul - vy / vl, l = Math.hypot(ox, oy), tip = r * (0.4 + 0.6 / half);
    if (solid(x + (ox / l) * tip, y + (oy / l) * tip)) { found.push({ at: i, x, y, reach, turn: -cos - off * 0.02 }); break; }
  }
  const out: Corner[] = [];
  for (const c of found.sort((a, b) => b.turn - a.turn)) if (out.every((o) => { const d = Math.abs(o.at - c.at); return (closed ? Math.min(d, n - d) : d) > o.reach + c.reach; })) out.push({ at: c.at, x: c.x, y: c.y, reach: c.reach });
  return out.sort((a, b) => a.at - b.at);
}
