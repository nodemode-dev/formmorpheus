// Stage helpers for parenting and the camera. A content's handles are drawn and dragged in its own local
// space (the space its Move and Scale values live in); the matrix here carries that space to the screen,
// so a drag under a rotated parent still follows the pointer. No DOM.
import { hasWorldFx, inGroup, invert, levelFrameOf, mul, parentWorld, worldMatrix, type Mat } from '../engine/transform';
import type { Content, Movie } from '../engine/types';
import { end } from '../engine/model';
import { stageBox } from '../engine/shape-ops';
import { layoutText } from '../engine/text-layout';
import { drawnInk, type InkOf, type R4 } from '../engine/ink';

export { inkIndex, type InkOf } from '../engine/ink';

interface ViewLike { scale: number; ox: number; oy: number }

const stripped = new WeakMap<Movie, Movie>();

/** The movie as the Stage draws it: without its camera while Camera mode shows the world from outside. */
export function stageMovie(m: Movie, noCamera: boolean): Movie {
  if (!noCamera || !m.camera) return m;
  let s = stripped.get(m);
  if (!s) {
    const { camera: _camera, ...rest } = m;
    s = rest as Movie;
    stripped.set(m, s);
  }
  return s;
}

/**
 * Screen pixels as the content's parent space shows them, to real screen pixels; null when nothing is above the content.
 * A part inside a group always has its group above it, camera or parent links or not, so its box and handles move,
 * turn and scale with the group at every frame.
 */
export function screenMat(m: Movie, c: Content, frame: number, v: ViewLike): Mat | null {
  if (!hasWorldFx(m) && !inGroup(m, c)) return null;
  const pw = parentWorld(m, c, frame);
  const vm: Mat = [v.scale, 0, 0, v.scale, v.ox, v.oy];
  const vi = invert(vm);
  return vi ? mul(vm, mul(pw, vi)) : null;
}

export function mapPt(s: Mat | null, x: number, y: number): [number, number] {
  return s ? [s[0] * x + s[2] * y + s[4], s[1] * x + s[3] * y + s[5]] : [x, y];
}

// ---- the hugged box: what a content draws at a frame, in its own picture space ------------------------------
// A Group (a character) or a Drawing covers the whole movie, but its outline and handles hug what is drawn.

/** What one non-group content draws at its own local frame `local`, in its picture space; null: nothing; undefined: unknown yet. */
function leafBox(m: Movie, c: Content, local: number, ink: InkOf): R4 | null | undefined {
  const sb = stageBox(c, local + c.start, m);
  if (sb) { const x = m.width / 2 + sb.cx, y = m.height / 2 + sb.cy; return [x - sb.w / 2, y - sb.h / 2, x + sb.w / 2, y + sb.h / 2]; }
  if ((c.kind === 'image' || c.kind === 'video') && c.asset) {
    const a = m.assets[c.asset];
    return a ? [(m.width - a.width) / 2, (m.height - a.height) / 2, (m.width + a.width) / 2, (m.height + a.height) / 2] : null;
  }
  if (c.kind === 'text' && c.text) { const r = layoutText(c.text, m).inner; return [r.x, r.y, r.x + r.w, r.y + r.h]; }
  if (c.kind === 'drawing' || c.kind === 'vector' || c.kind === 'flipbook') return drawnInk(m, c, local, ink);
  return null;
}

/** Grows `acc` by the box `b` carried through `s`. */
function addBox(acc: R4, s: Mat, b: R4): void {
  for (const [u, v] of [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]]) {
    const x = s[0] * u + s[2] * v + s[4], y = s[1] * u + s[3] * v + s[5];
    if (x < acc[0]) acc[0] = x; if (y < acc[1]) acc[1] = y; if (x > acc[2]) acc[2] = x; if (y > acc[3]) acc[3] = y;
  }
}

/** Every drawn content at or under `c` showing at movie frame `frame`, into `acc` through `inv` (the group's world inverse); false when a picture is not decoded yet. */
function groupInto(m: Movie, c: Content, frame: number, inv: Mat, acc: R4, ink: InkOf): boolean {
  if (c.hidden) return true;
  const lf = levelFrameOf(m, c, frame);
  if (lf < c.start || lf >= end(c)) return true;
  if (c.kind === 'group') {
    for (const t of c.tracks) if (!t.hidden) for (const x of t.content) if (!groupInto(m, x, frame, inv, acc, ink)) return false;
    return true;
  }
  if (c.kind === 'audio') return true;
  const b = leafBox(m, c, lf - c.start, ink);
  if (b === undefined) return false;
  if (b) addBox(acc, mul(inv, worldMatrix(m, c, frame)), b);
  return true;
}

export interface Hug { w: number; h: number; cx: number; cy: number }

const hugMemo = new WeakMap<Content, { frame: number; fonts: number; out: Hug | null }>();

/**
 * The box a Group, Drawing, Flipbook or Vector drawing draws at movie frame `frame`, as {w, h} and its centre's offset
 * from the movie centre, in the content's own picture space. A Group is the union of its parts' drawn boxes; a Drawing
 * or Flipbook its ink; a Vector drawing its fills, strokes and paths (engine/vector-bounds.ts). Null for any other kind, and for nothing drawn (the caller keeps the full canvas). Kept per content object
 * (a new object on every edit) and frame, so a redraw costs nothing; a picture still decoding is not kept.
 */
export function hugBox(m: Movie, c: Content, frame: number, ink: InkOf, fonts: number): Hug | null {
  if (c.kind !== 'group' && c.kind !== 'drawing' && c.kind !== 'flipbook' && c.kind !== 'vector') return null;
  const memo = hugMemo.get(c);
  if (memo && memo.frame === frame && memo.fonts === fonts) return memo.out;
  let r: R4 | null | undefined;
  if (c.kind === 'group') {
    const inv = invert(worldMatrix(m, c, frame));
    if (!inv) return null;
    const acc: R4 = [Infinity, Infinity, -Infinity, -Infinity];
    let ok = true;
    for (const t of c.tracks) if (ok && !t.hidden) for (const x of t.content) if (!groupInto(m, x, frame, inv, acc, ink)) { ok = false; break; }
    r = !ok ? undefined : acc[2] > acc[0] && acc[3] > acc[1] ? acc : null;
  } else r = leafBox(m, c, frame - c.start, ink);
  if (r === undefined) return null;
  const out = r && r[2] - r[0] >= 1 && r[3] - r[1] >= 1 ? { w: r[2] - r[0], h: r[3] - r[1], cx: (r[0] + r[2]) / 2 - m.width / 2, cy: (r[1] + r[3]) / 2 - m.height / 2 } : null;
  hugMemo.set(c, { frame, fonts, out });
  return out;
}

/** Real screen pixels back into the content's parent space (screen scale). */
export function unmapPt(s: Mat | null, x: number, y: number): [number, number] {
  if (!s) return [x, y];
  const i = invert(s);
  return i ? [i[0] * x + i[2] * y + i[4], i[1] * x + i[3] * y + i[5]] : [x, y];
}
