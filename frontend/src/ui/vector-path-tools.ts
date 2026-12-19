import type { Engine } from '../engine/engine';
import type { Content } from '../engine/types';
import type { VecAnchor, VecFrame, VecPath, VecRef } from '../engine/vector-types';
import { editFrame } from '../engine/vector';
import {
  addPath, anchorAt, autoSmooth, dist, moveAnchor, moveHandle, nearestOnPath, newPath, pathBox, pathsOf, pullHandles,
  removeAnchor, smoothThrough, splitAt, toggleCorner, tracePath, updatePath, type P,
} from '../engine/vector-paths';
import { crossings, cutPath, eraseNear, fitFreehand, joinEnds, smoothPath } from '../engine/vector-path-ops';
import { uid } from '../engine/model';
import { softMoveAnchors } from '../engine/vector-tween';
import { bendSegment, segEnds, segStraight } from '../engine/vector-segment';

/** Direct Selection over a path's line: the arrow with a short curve beside it. */
const SEG_CURSOR = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path d="M3 2v15l4-4 3 6 2-1-3-6h5z" fill="#fff" stroke="#000" stroke-width="1.2" stroke-linejoin="round"/><path d="M13 21c2-5 5-6 9-6" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/><path d="M13 21c2-5 5-6 9-6" fill="none" stroke="#000" stroke-width="1.4" stroke-linecap="round"/></svg>')}") 3 2, pointer`;

/** A frame with path `id` replaced by `pieces` (the first keeps the id; keys go, as the points no longer match). */
function replaceWithPieces(f: VecFrame, id: string, pieces: Array<{ pts: VecAnchor[]; closed: boolean }>): VecFrame {
  const list = pathsOf(f);
  const at = list.findIndex((p) => p.id === id);
  if (at < 0) return f;
  const { keys: _k, ...src } = list[at];
  const made: VecPath[] = pieces.map((pc, k) => ({ ...src, id: k ? uid('vh') : src.id, pts: pc.pts, closed: pc.closed }));
  const paths = list.slice();
  paths.splice(at, 1, ...made);
  return { ...f, paths };
}

/** The path tools: drawing paths point by point and editing their points and handles. */
export type PathTool = 'pen' | 'curve' | 'direct' | 'addpt' | 'delpt' | 'convert' | 'pencil' | 'smooth' | 'join' | 'scissors' | 'knife' | 'patherase';
export const PATH_TOOLS: ReadonlySet<string> = new Set<PathTool>(['pen', 'curve', 'direct', 'addpt', 'delpt', 'convert', 'pencil', 'smooth', 'join', 'scissors', 'knife', 'patherase']);
const TRAIL_TOOLS = new Set(['pencil', 'smooth', 'knife', 'patherase']);

/** What the path tools ask of the Vector editor. */
export interface PathHost {
  content(): Content | null;
  index(c: Content): number;
  local(c: Content, e: { clientX: number; clientY: number }): [number, number] | null;
  pixel(c: Content): number;
  /** The line color and width new paths take, and the rest of the stroke style (caps, joins, dashes, side). */
  style(): { color: string; width: number; extra?: Partial<VecPath> };
  schedule(): void;
  setPicked(refs: VecRef[]): void;
  /** The points of path `p` at the Playhead (its keyed points when it is animated). */
  shown(c: Content, p: VecPath): VecAnchor[];
  /** Writes the new points of path `id` at the Playhead: its base points, or a key there when it is animated. */
  write(label: string, c: Content, i: number, id: string, pts: VecAnchor[] | ((now: VecAnchor[]) => VecAnchor[]), merge: string | null): boolean;
  /** The item's object layer, or a group above it, is hidden or locked: its points and lines cannot be grabbed. */
  blocked(item: { obj?: string }): boolean;
}

type Drag =
  | { kind: 'pull'; id: string; index: number; from: [number, number]; pointer: number; on: boolean; convert?: boolean }
  | { kind: 'anchors'; id: string; from: [number, number]; moved: [number, number]; pointer: number; on: boolean; base: VecAnchor[] }
  | { kind: 'handle'; id: string; index: number; which: 'in' | 'out'; pointer: number }
  /** A segment grabbed at `t`: a straight one moves with its two points, a curved one bends through the pointer. */
  | { kind: 'segment'; id: string; seg: number; t: number; closed: boolean; straight: boolean; from: [number, number]; pointer: number; on: boolean; base: VecAnchor[] }
  | { kind: 'curve'; id: string; index: number; from: [number, number]; pointer: number; on: boolean; base: VecAnchor[] }
  | { kind: 'marquee'; id: string | null; from: [number, number]; to: [number, number]; pointer: number; add: boolean }
  | { kind: 'trail'; tool: string; pts: P[]; pointer: number; c: string; i: number };

/**
 * Pen draws a path point by point (a click a corner, a drag a smooth point with its handles; click the first point to
 * close, Enter or Escape to end it open); Curvature draws a smooth curve through the clicks (Alt for a corner); Direct
 * Selection picks points (Shift adds, a drag of empty Stage boxes them), moves them and their handles (Alt breaks a
 * smooth point's pair), and moves a whole path by a line; Add Point and Delete Point add a point on a line or take one
 * out; Convert Point turns a smooth point into a corner, and a click-drag pulls a corner's handles out.
 */
export class PathTools {
  /** The path being drawn or edited, and its picked points (indexes). */
  active: string | null = null;
  readonly sel = new Set<number>();
  /** Pen or Curvature is drawing `active`, still open. */
  private draft = false;
  /** Soft falloff of a point move, in movie pixels: the points around the moved ones follow, less the further they are (0: off). */
  falloff = 0;
  private drag: Drag | null = null;
  private hover: [number, number] | null = null;
  /** The segment under the pointer with Direct Selection and no drag, lit on the overlay. */
  private hoverSeg: { id: string; seg: number } | null = null;

  constructor(private readonly engine: Engine, private readonly host: PathHost) {
    window.addEventListener('pointermove', (e) => {
      if (!this.draft || this.drag) return;
      const c = host.content();
      const at = c ? host.local(c, e) : null;
      if (at) { this.hover = at; host.schedule(); }
    });
  }

  handles(tool: string): boolean { return PATH_TOOLS.has(tool); }

  /** Direct Selection with no drag: lights the segment under the pointer (points and handles win) and gives its cursor. */
  hoverDirect(c: Content, at: [number, number] | null): string {
    let seg: { id: string; seg: number } | null = null;
    const i = this.host.index(c);
    const f = i >= 0 && c.vec ? c.vec.frames[i] : null;
    if (f && at && !this.drag) {
      const slop = 8 * this.host.pixel(c);
      if (!this.anchorHit(c, f, at, slop)) { const l = this.lineHit(c, f, at, slop); if (l) seg = { id: l.id, seg: l.seg }; }
    }
    const was = this.hoverSeg;
    if (was?.id !== seg?.id || was?.seg !== seg?.seg) { this.hoverSeg = seg; this.host.schedule(); }
    return seg ? SEG_CURSOR : '';
  }

  /** The pointer left the Stage: no segment stays lit. */
  leave(): void { if (this.hoverSeg) { this.hoverSeg = null; this.host.schedule(); } }

  /** Ends a path being drawn (open), and forgets the picked points. */
  finish(): void {
    this.draft = false;
    this.hover = null;
    this.host.schedule();
  }

  reset(): void { this.finish(); this.active = null; this.sel.clear(); this.drag = null; this.joinFrom = null; }

  private path(f: VecFrame | null, id: string | null): VecPath | null {
    return f && id ? pathsOf(f).find((p) => p.id === id) ?? null : null;
  }

  /** The point (or handle of a picked point) of a path under `at`. */
  private anchorHit(c: Content, f: VecFrame, at: [number, number], slop: number, only: string | null = null): { id: string; index: number; part: 'anchor' | 'in' | 'out' } | null {
    let best: { id: string; index: number; part: 'anchor' | 'in' | 'out' } | null = null, bestD = slop;
    for (const p of pathsOf(f)) {
      if ((only && p.id !== only) || this.host.blocked(p)) continue;
      const pts = this.host.shown(c, p);
      pts.forEach((a, index) => {
        const d = Math.hypot(a.x - at[0], a.y - at[1]);
        if (d < bestD) { bestD = d; best = { id: p.id, index, part: 'anchor' }; }
        if (p.id === this.active && (this.sel.has(index) || this.sel.has(index - 1) || this.sel.has(index + 1))) {
          const di = Math.hypot(a.ix - at[0], a.iy - at[1]), dout = Math.hypot(a.ox - at[0], a.oy - at[1]);
          if (di < bestD && (Math.abs(a.ix - a.x) > 0.01 || Math.abs(a.iy - a.y) > 0.01)) { bestD = di; best = { id: p.id, index, part: 'in' }; }
          if (dout < bestD && (Math.abs(a.ox - a.x) > 0.01 || Math.abs(a.oy - a.y) > 0.01)) { bestD = dout; best = { id: p.id, index, part: 'out' }; }
        }
      });
    }
    return best;
  }

  /** The line of a path under `at` (top path first). */
  lineHit(c: Content, f: VecFrame, at: [number, number], slop: number): { id: string; seg: number; t: number } | null {
    const list = pathsOf(f);
    for (let k = list.length - 1; k >= 0; k--) {
      const p = list[k];
      if (this.host.blocked(p)) continue;
      const r = nearestOnPath(this.host.shown(c, p), p.closed, { x: at[0], y: at[1] });
      if (r && r.d <= Math.max(slop, (p.width ?? 4) / 2 + slop / 2)) return { id: p.id, seg: r.seg, t: r.t };
    }
    return null;
  }

  down(tool: string, e: PointerEvent, c: Content, i: number, f: VecFrame, at: [number, number]): void {
    const px = this.host.pixel(c);
    const slop = 8 * px;
    if (TRAIL_TOOLS.has(tool)) { this.drag = { kind: 'trail', tool, pts: [{ x: at[0], y: at[1] }], pointer: e.pointerId, c: c.id, i }; return; }
    if (tool === 'scissors') {
      const l = this.lineHit(c, f, at, slop);
      const p = l ? this.path(f, l.id) : null;
      if (!l || !p) return;
      const pieces = cutPath(this.host.shown(c, p), p.closed, [{ seg: l.seg, t: l.t }]).map((pts) => ({ pts, closed: false }));
      if (pieces.length) this.engine.run('Cut Path', (mv) => editFrame(mv, c.id, i, (fr) => replaceWithPieces(fr, l.id, pieces)));
      this.reset();
      return;
    }
    if (tool === 'join') {
      // the first click picks the end of an open path, the second the end it joins (the same path's other end closes it)
      const end = this.endHit(c, f, at, slop * 1.5);
      if (!end) { this.joinFrom = null; this.host.schedule(); return; }
      const from = this.joinFrom;
      if (!from) { this.joinFrom = end; this.active = end.id; this.host.schedule(); return; }
      const a = this.path(f, from.id), b = this.path(f, end.id);
      this.joinFrom = null;
      if (!a || !b) return;
      const r = joinEnds({ ...a, pts: this.host.shown(c, a) }, from.pt, { ...b, pts: this.host.shown(c, b) }, end.pt);
      if (!r) return;
      const bid = b.id;
      this.engine.run(a.id === b.id ? 'Close Path' : 'Join Paths', (mv) => editFrame(mv, c.id, i, (fr) => {
        const done = replaceWithPieces(fr, a.id, [r]);
        return a.id === bid ? done : updatePath(done, bid, () => null);
      }));
      this.active = a.id;
      this.host.schedule();
      return;
    }
    switch (tool as PathTool) {
      case 'pen': case 'curve': {
        const cur = this.draft ? this.path(f, this.active) : null;
        if (!cur) this.draft = false;
        // a click on a point of the path being drawn: the first closes it; Curvature moves any of them
        if (cur) {
          const pts = this.host.shown(c, cur);
          if (pts.length >= 2 && dist({ x: at[0], y: at[1] }, pts[0]) <= slop) {
            const id = cur.id;
            this.engine.run('Close Path', (mv) => editFrame(mv, c.id, i, (fr) => updatePath(fr, id, (p) => ({ ...p, closed: true, pts: tool === 'curve' ? smoothThrough(p.pts, true) : p.pts }))));
            this.draft = false;
            this.sel.clear();
            this.host.schedule();
            return;
          }
          if (tool === 'curve') {
            const hit = pts.findIndex((a) => dist({ x: at[0], y: at[1] }, a) <= slop);
            if (hit >= 0) { this.sel.clear(); this.sel.add(hit); this.drag = { kind: 'curve', id: cur.id, index: hit, from: at, pointer: e.pointerId, on: false, base: pts }; return; }
          }
          const id = cur.id;
          const corner = tool === 'curve' && e.altKey;
          const next = (now: VecAnchor[]): VecAnchor[] => {
            const add = anchorAt(at[0], at[1]);
            if (corner) add.smooth = false;
            const out = [...now, add];
            return tool === 'curve' ? smoothThrough(out, false) : out;
          };
          const n = pts.length;
          this.host.write(tool === 'curve' ? 'Curve Point' : 'Pen Point', c, i, id, next, null);
          this.sel.clear(); this.sel.add(n);
          if (tool === 'pen') this.drag = { kind: 'pull', id, index: n, from: at, pointer: e.pointerId, on: false };
          return;
        }
        // a new path: the editor's colour and width for its line
        const st = this.host.style();
        const p = { ...newPath([anchorAt(at[0], at[1])], false, { stroke: st.color, width: st.width }), ...st.extra };
        if (!this.engine.run(tool === 'curve' ? 'Curvature' : 'Pen', (mv) => editFrame(mv, c.id, i, (fr) => addPath(fr, p)))) return;
        this.active = p.id;
        this.draft = true;
        this.sel.clear(); this.sel.add(0);
        this.host.setPicked([{ kind: 'path', id: p.id }]);
        if (tool === 'pen') this.drag = { kind: 'pull', id: p.id, index: 0, from: at, pointer: e.pointerId, on: false };
        return;
      }
      case 'direct': {
        const h = this.anchorHit(c, f, at, slop);
        if (h) {
          const p = this.path(f, h.id);
          if (!p) return;
          if (h.id !== this.active) { this.active = h.id; this.sel.clear(); }
          if (h.part !== 'anchor') { this.drag = { kind: 'handle', id: h.id, index: h.index, which: h.part, pointer: e.pointerId }; return; }
          if (e.shiftKey) { if (this.sel.has(h.index)) this.sel.delete(h.index); else this.sel.add(h.index); }
          else if (!this.sel.has(h.index)) { this.sel.clear(); this.sel.add(h.index); }
          this.host.setPicked([{ kind: 'path', id: h.id }]);
          this.drag = { kind: 'anchors', id: h.id, from: at, moved: [0, 0], pointer: e.pointerId, on: false, base: this.host.shown(c, p) };
          return;
        }
        const l = this.lineHit(c, f, at, slop);
        const lp = l ? this.path(f, l.id) : null;
        const base = lp ? this.host.shown(c, lp) : [];
        const ends = l && lp ? segEnds(base.length, lp.closed, l.seg) : null;
        if (l && lp && ends) {
          // a segment: its two points are picked (Shift adds or takes them out); a drag moves it or bends it
          if (l.id !== this.active) { this.active = l.id; this.sel.clear(); }
          const has = this.sel.has(ends[0]) && this.sel.has(ends[1]);
          if (e.shiftKey) { for (const k of ends) { if (has) this.sel.delete(k); else this.sel.add(k); } }
          else if (!has) { this.sel.clear(); this.sel.add(ends[0]); this.sel.add(ends[1]); }
          this.host.setPicked([{ kind: 'path', id: l.id }]);
          this.hoverSeg = null;
          this.drag = { kind: 'segment', id: l.id, seg: l.seg, t: l.t, closed: lp.closed, straight: segStraight(base, l.seg, lp.closed), from: at, pointer: e.pointerId, on: false, base };
          return;
        }
        if (!e.shiftKey) this.sel.clear();
        this.drag = { kind: 'marquee', id: this.active, from: at, to: at, pointer: e.pointerId, add: e.shiftKey };
        this.host.schedule();
        return;
      }
      case 'addpt': {
        const l = this.lineHit(c, f, at, slop);
        if (!l) return;
        const p = this.path(f, l.id);
        if (!p) return;
        let at2 = -1;
        this.host.write('Add Point', c, i, l.id, (now) => { const r = splitAt(now, p.closed, l.seg, l.t); at2 = r.index; return r.pts; }, null);
        this.active = l.id;
        this.sel.clear();
        if (at2 >= 0) this.sel.add(at2);
        this.host.schedule();
        return;
      }
      case 'delpt': {
        const h = this.anchorHit(c, f, at, slop);
        if (!h || h.part !== 'anchor') return;
        const p = this.path(f, h.id);
        if (!p) return;
        const left = p.pts.length - 1;
        if (left < (p.closed ? 3 : 2)) {
          this.engine.run('Delete Path', (mv) => editFrame(mv, c.id, i, (fr) => updatePath(fr, h.id, () => null)));
          if (this.active === h.id) this.reset();
          return;
        }
        const idx = h.index;
        this.engine.run('Delete Point', (mv) => editFrame(mv, c.id, i, (fr) => updatePath(fr, h.id, (q) => ({ ...q, pts: removeAnchor(q.pts, idx), ...(q.keys ? { keys: q.keys.map((k) => ({ ...k, pts: removeAnchor(k.pts, idx) })) } : {}) }))));
        this.sel.clear();
        return;
      }
      case 'convert': {
        const h = this.anchorHit(c, f, at, slop);
        if (!h || h.part !== 'anchor') return;
        this.active = h.id;
        this.sel.clear(); this.sel.add(h.index);
        this.drag = { kind: 'pull', id: h.id, index: h.index, from: at, pointer: e.pointerId, on: false, convert: true };
        return;
      }
    }
  }

  /** The first click of Join: an end of an open path. */
  private joinFrom: { id: string; pt: P } | null = null;

  /** An end of an open path under `at`. */
  private endHit(c: Content, f: VecFrame, at: [number, number], slop: number): { id: string; pt: P } | null {
    let best: { id: string; pt: P } | null = null, bestD = slop;
    for (const p of pathsOf(f)) {
      if (p.closed || !p.pts.length) continue;
      const pts = this.host.shown(c, p);
      for (const a of [pts[0], pts[pts.length - 1]]) {
        const d = Math.hypot(a.x - at[0], a.y - at[1]);
        if (d < bestD) { bestD = d; best = { id: p.id, pt: { x: a.x, y: a.y } }; }
      }
    }
    return best;
  }

  /** What a finished trail does: Pencil makes a path, Smooth refits the one it ran along, Knife cuts across, Path Eraser rubs out. */
  private endTrail(d: Extract<Drag, { kind: 'trail' }>): void {
    const c = this.host.content();
    if (!c || c.id !== d.c || !c.vec?.frames[d.i] || d.pts.length < 2) return;
    const f = c.vec.frames[d.i], px = this.host.pixel(c), i = d.i;
    if (d.tool === 'pencil') {
      const first = d.pts[0], last = d.pts[d.pts.length - 1];
      const closed = d.pts.length > 8 && dist(first, last) <= 10 * px;
      const pts = fitFreehand(d.pts, 2.5 * px, closed);
      if (pts.length < 2) return;
      const st = this.host.style();
      const p = { ...newPath(pts, closed, { stroke: st.color, width: st.width }), ...st.extra };
      if (this.engine.run('Pencil', (mv) => editFrame(mv, c.id, i, (fr) => addPath(fr, p)))) { this.active = p.id; this.sel.clear(); this.host.setPicked([{ kind: 'path', id: p.id }]); }
      return;
    }
    if (d.tool === 'smooth') {
      // the path the trail ran along most closely
      let best: { p: VecPath; n: number } | null = null;
      for (const p of pathsOf(f)) {
        const pts = this.host.shown(c, p);
        let n = 0;
        for (const q of d.pts) { const r = nearestOnPath(pts, p.closed, q); if (r && r.d <= 12 * px) n++; }
        if (n && (!best || n > best.n)) best = { p, n };
      }
      if (!best) return;
      const p = best.p, pts = smoothPath(this.host.shown(c, p), p.closed, 4 * px);
      this.host.write('Smooth Path', c, i, p.id, pts, null);
      this.active = p.id;
      return;
    }
    const pieces = new Map<string, Array<{ pts: VecAnchor[]; closed: boolean }>>();
    for (const p of pathsOf(f)) {
      const pts = this.host.shown(c, p);
      if (d.tool === 'knife') {
        const at = crossings(pts, p.closed, d.pts[0], d.pts[d.pts.length - 1]);
        if (at.length) pieces.set(p.id, cutPath(pts, p.closed, at).map((q) => ({ pts: q, closed: false })));
      } else {
        const left = eraseNear(pts, p.closed, d.pts, Math.max(8 * px, this.host.style().width / 2));
        if (left) pieces.set(p.id, left.map((q) => ({ pts: q, closed: false })));
      }
    }
    if (!pieces.size) return;
    this.engine.run(d.tool === 'knife' ? 'Knife' : 'Erase Path', (mv) => editFrame(mv, c.id, i, (fr) => {
      let out = fr;
      for (const [id, list] of pieces) out = list.length ? replaceWithPieces(out, id, list) : updatePath(out, id, () => null);
      return out;
    }));
    this.reset();
  }

  private frameNow(c: Content): VecFrame | null {
    const i = this.host.index(c);
    return i >= 0 && c.vec ? c.vec.frames[i] : null;
  }

  move(e: PointerEvent): boolean {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointer) return false;
    const c = this.host.content();
    if (!c) return true;
    const i = this.host.index(c);
    const at = this.host.local(c, e);
    if (!at || i < 0) return true;
    const px = this.host.pixel(c);
    if (d.kind === 'trail') {
      const last = d.pts[d.pts.length - 1];
      if (Math.hypot(at[0] - last.x, at[1] - last.y) >= 1.5 * px) { if (d.tool === 'knife') d.pts[1] = { x: at[0], y: at[1] }; else d.pts.push({ x: at[0], y: at[1] }); }
      this.host.schedule();
      return true;
    }
    if (d.kind === 'marquee') { d.to = at; this.host.schedule(); return true; }
    if (d.kind === 'handle') {
      this.host.write('Move Handle', c, i, d.id, (now) => now.map((a, k) => (k === d.index ? moveHandle(a, d.which, at[0], at[1], e.altKey) : a)), `path-handle-${d.id}`);
      return true;
    }
    if (d.kind === 'pull') {
      if (!d.on && Math.hypot(at[0] - d.from[0], at[1] - d.from[1]) < 2 * px) return true;
      d.on = true;
      const idx = d.index;
      this.host.write(d.convert ? 'Convert Point' : 'Pen Point', c, i, d.id, (now) => now.map((a, k) => (k === idx ? pullHandles(a, at[0], at[1], e.altKey) : a)), `path-pull-${d.id}-${idx}`);
      return true;
    }
    if (d.kind === 'anchors') {
      if (!d.on && Math.hypot(at[0] - d.from[0], at[1] - d.from[1]) < 1.5 * px) return true;
      d.on = true;
      const dx = at[0] - d.from[0], dy = at[1] - d.from[1];
      const pick = new Set(this.sel);
      this.host.write('Move Points', c, i, d.id, softMoveAnchors(d.base, pick, dx, dy, this.falloff), `path-move-${d.id}`);
      return true;
    }
    if (d.kind === 'segment') {
      if (!d.on && Math.hypot(at[0] - d.from[0], at[1] - d.from[1]) < 1.5 * px) return true;
      d.on = true;
      const dx = at[0] - d.from[0], dy = at[1] - d.from[1];
      const ends = segEnds(d.base.length, d.closed, d.seg);
      const pts = d.straight ? softMoveAnchors(d.base, new Set(ends ?? []), dx, dy, this.falloff) : bendSegment(d.base, d.seg, d.closed, d.t, dx, dy);
      this.host.write(d.straight ? 'Move Segment' : 'Bend Segment', c, i, d.id, pts, `path-seg-${d.id}`);
      return true;
    }
    if (d.kind === 'curve') {
      if (!d.on && Math.hypot(at[0] - d.from[0], at[1] - d.from[1]) < 1.5 * px) return true;
      d.on = true;
      const p = this.path(this.frameNow(c), d.id);
      const moved = d.base.map((a, k) => (k === d.index ? { ...a, x: at[0], y: at[1] } : a));
      this.host.write('Move Points', c, i, d.id, smoothThrough(moved, !!p?.closed), `path-move-${d.id}`);
      return true;
    }
    return true;
  }

  up(e: PointerEvent): boolean {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointer) return false;
    this.drag = null;
    if (d.kind === 'trail') { this.endTrail(d); this.host.schedule(); return true; }
    const c = this.host.content();
    if (d.kind === 'marquee' && c) {
      const f = this.frameNow(c);
      const x0 = Math.min(d.from[0], d.to[0]), x1 = Math.max(d.from[0], d.to[0]), y0 = Math.min(d.from[1], d.to[1]), y1 = Math.max(d.from[1], d.to[1]);
      // the points inside the box, of the active path, or else of the path with the most points inside
      let best: { id: string; idx: number[] } | null = null;
      for (const p of f ? pathsOf(f) : []) {
        const idx: number[] = [];
        this.host.shown(c, p).forEach((a, k) => { if (a.x >= x0 && a.x <= x1 && a.y >= y0 && a.y <= y1) idx.push(k); });
        if (!idx.length) continue;
        if (p.id === d.id) { best = { id: p.id, idx }; break; }
        if (!best || idx.length > best.idx.length) best = { id: p.id, idx };
      }
      if (best) {
        if (best.id !== this.active) { this.active = best.id; if (!d.add) this.sel.clear(); }
        for (const k of best.idx) this.sel.add(k);
        this.host.setPicked([{ kind: 'path', id: best.id }]);
      }
    } else if (d.kind === 'pull' && d.convert && !d.on && c) {
      // a click without a drag on Convert Point toggles corner and smooth
      const i = this.host.index(c), idx = d.index;
      const p = this.path(this.frameNow(c), d.id);
      if (p && i >= 0) this.host.write('Convert Point', c, i, d.id, (now) => toggleCorner(now, p.closed, idx), null);
    } else this.engine.endGesture();
    this.host.schedule();
    return true;
  }

  /** Enter or Escape ends a path being drawn; Delete takes out the picked points. True when the key was used. */
  key(e: KeyboardEvent, tool: string): boolean {
    if ((e.key === 'Enter' || e.key === 'Escape') && this.draft) { this.finish(); return true; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && tool === 'direct' && this.active && this.sel.size) {
      const c = this.host.content();
      const i = c ? this.host.index(c) : -1;
      if (!c || i < 0) return false;
      const id = this.active, drop = new Set(this.sel);
      const p = this.path(this.frameNow(c), id);
      if (!p) return false;
      const left = p.pts.length - drop.size;
      if (left < (p.closed ? 3 : 2)) this.engine.run('Delete Path', (mv) => editFrame(mv, c.id, i, (fr) => updatePath(fr, id, () => null)));
      else this.engine.run('Delete Points', (mv) => editFrame(mv, c.id, i, (fr) => updatePath(fr, id, (q) => ({ ...q, pts: q.pts.filter((_, k) => !drop.has(k)), ...(q.keys ? { keys: q.keys.map((k) => ({ ...k, pts: k.pts.filter((_, n) => !drop.has(n)) })) } : {}) }))));
      this.sel.clear();
      this.host.schedule();
      return true;
    }
    if (e.key.startsWith('Arrow') && tool === 'direct' && this.active && this.sel.size) {
      const c = this.host.content();
      const i = c ? this.host.index(c) : -1;
      if (!c || i < 0) return false;
      const step = (e.shiftKey ? 10 : 1);
      const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0, dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
      const pick = new Set(this.sel);
      this.host.write('Nudge Points', c, i, this.active, (now) => now.map((a, k) => (pick.has(k) ? moveAnchor(a, dx, dy) : a)), `path-nudge-${this.active}`);
      return true;
    }
    return false;
  }

  /** The overlay: every path's line thinly, the active one's points and the handles of its picked points, the pen's next line. */
  draw(ctx: CanvasRenderingContext2D, c: Content, f: VecFrame, px: number, accent: string, paper: string, tool: string): void {
    if (!this.handles(tool) && !this.active) return;
    ctx.lineWidth = 1 * px;
    for (const p of pathsOf(f)) {
      const pts = this.host.shown(c, p);
      if (pts.length < 2 && p.id !== this.active) continue;
      const path = new Path2D();
      tracePath(path, pts, p.closed);
      ctx.strokeStyle = accent;
      ctx.globalAlpha = p.id === this.active ? 1 : 0.5;
      ctx.stroke(path);
    }
    ctx.globalAlpha = 1;
    const dg = this.drag;
    const lit = tool !== 'direct' ? null : dg?.kind === 'segment' ? { id: dg.id, seg: dg.seg } : dg ? null : this.hoverSeg;
    const lp = lit ? this.path(f, lit.id) : null;
    if (lit && lp) {
      // the segment under the pointer, or the one being dragged, drawn bold
      const pts = this.host.shown(c, lp), e = segEnds(pts.length, lp.closed, lit.seg);
      if (e) {
        const a = pts[e[0]], b = pts[e[1]];
        ctx.lineWidth = 2.5 * px;
        ctx.strokeStyle = accent;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.bezierCurveTo(a.ox, a.oy, b.ix, b.iy, b.x, b.y); ctx.stroke();
        ctx.lineWidth = 1 * px;
      }
    }
    const p = this.path(f, this.active);
    if (p) {
      const pts = this.host.shown(c, p);
      const r = 3.5 * px;
      if (tool === 'direct' && this.falloff > 0 && this.sel.size) {
        // how far a point move reaches, around each picked point
        ctx.save();
        ctx.setLineDash([5 * px, 4 * px]);
        ctx.strokeStyle = accent;
        ctx.globalAlpha = 0.6;
        pts.forEach((a, k) => { if (this.sel.has(k)) { ctx.beginPath(); ctx.arc(a.x, a.y, this.falloff, 0, Math.PI * 2); ctx.stroke(); } });
        ctx.restore();
      }
      pts.forEach((a, k) => {
        const near = this.sel.has(k) || this.sel.has(k - 1) || this.sel.has(k + 1);
        if (near) {
          ctx.strokeStyle = accent;
          ctx.beginPath(); ctx.moveTo(a.ix, a.iy); ctx.lineTo(a.x, a.y); ctx.lineTo(a.ox, a.oy); ctx.stroke();
          for (const [hx, hy] of [[a.ix, a.iy], [a.ox, a.oy]]) {
            if (Math.hypot(hx - a.x, hy - a.y) < 0.01) continue;
            ctx.beginPath(); ctx.arc(hx, hy, r * 0.8, 0, Math.PI * 2); ctx.fillStyle = accent; ctx.fill();
          }
        }
        ctx.fillStyle = this.sel.has(k) ? accent : paper;
        ctx.strokeStyle = accent;
        if (a.smooth) { ctx.beginPath(); ctx.arc(a.x, a.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
        else { ctx.fillRect(a.x - r, a.y - r, 2 * r, 2 * r); ctx.strokeRect(a.x - r, a.y - r, 2 * r, 2 * r); }
      });
      // the line the next click would add, and a ring on the first point when the click would close the path
      if (this.draft && this.hover && pts.length && !this.drag) {
        const last = pts[pts.length - 1];
        ctx.setLineDash([4 * px, 3 * px]);
        ctx.strokeStyle = accent;
        ctx.beginPath(); ctx.moveTo(last.x, last.y);
        ctx.bezierCurveTo(last.ox, last.oy, this.hover[0], this.hover[1], this.hover[0], this.hover[1]);
        ctx.stroke();
        ctx.setLineDash([]);
        if (pts.length >= 2 && Math.hypot(this.hover[0] - pts[0].x, this.hover[1] - pts[0].y) <= 8 * px) {
          ctx.beginPath(); ctx.arc(pts[0].x, pts[0].y, r * 2.2, 0, Math.PI * 2); ctx.stroke();
        }
      }
    }
    const d = this.drag;
    if (d?.kind === 'trail' && d.pts.length > 1) {
      // the line being drawn: the Pencil's in the line colour, the others dashed in the accent
      ctx.strokeStyle = d.tool === 'pencil' ? this.host.style().color : accent;
      ctx.lineWidth = d.tool === 'pencil' ? Math.max(px, this.host.style().width) : (d.tool === 'patherase' ? Math.max(16 * px, this.host.style().width) : 1.5 * px);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (d.tool === 'knife' || d.tool === 'smooth') ctx.setLineDash([4 * px, 3 * px]);
      ctx.globalAlpha = d.tool === 'patherase' ? 0.35 : 1;
      ctx.beginPath(); ctx.moveTo(d.pts[0].x, d.pts[0].y);
      for (const q of d.pts.slice(1)) ctx.lineTo(q.x, q.y);
      ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1; ctx.lineWidth = px;
    }
    if (this.joinFrom) { ctx.strokeStyle = accent; ctx.beginPath(); ctx.arc(this.joinFrom.pt.x, this.joinFrom.pt.y, 7 * px, 0, Math.PI * 2); ctx.stroke(); }
    if (d?.kind === 'marquee') {
      ctx.strokeStyle = accent;
      ctx.setLineDash([3 * px, 3 * px]);
      ctx.strokeRect(Math.min(d.from[0], d.to[0]), Math.min(d.from[1], d.to[1]), Math.abs(d.to[0] - d.from[0]), Math.abs(d.to[1] - d.from[1]));
      ctx.setLineDash([]);
    }
  }

  /** The box of a path, for the picked outline of the Select tool. */
  static box(p: VecPath): { x: number; y: number; w: number; h: number } | null { return pathBox(p.pts, p.closed); }

  /** A smooth point's handles from its neighbours, for callers that add a point. */
  static smoothAt(pts: VecAnchor[], closed: boolean, i: number): VecAnchor { return autoSmooth(pts, closed, i); }
}
