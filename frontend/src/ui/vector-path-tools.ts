import type { Engine } from '../engine/engine';
import type { Content } from '../engine/types';
import type { VecAnchor, VecFrame, VecPath, VecRef } from '../engine/vector-types';
import { editFrame } from '../engine/vector';
import {
  addPath, anchorAt, autoSmooth, dist, moveAnchor, moveHandle, nearestOnPath, newPath, pathBox, pathsOf, pullHandles,
  removeAnchor, smoothThrough, splitAt, toggleCorner, tracePath, updatePath,
} from '../engine/vector-paths';

/** The path tools: drawing paths point by point and editing their points and handles. */
export type PathTool = 'pen' | 'curve' | 'direct' | 'addpt' | 'delpt' | 'convert';
export const PATH_TOOLS: ReadonlySet<string> = new Set<PathTool>(['pen', 'curve', 'direct', 'addpt', 'delpt', 'convert']);

/** What the path tools ask of the Vector editor. */
export interface PathHost {
  content(): Content | null;
  index(c: Content): number;
  local(c: Content, e: { clientX: number; clientY: number }): [number, number] | null;
  pixel(c: Content): number;
  style(): { color: string; width: number };
  schedule(): void;
  setPicked(refs: VecRef[]): void;
  /** The points of path `p` at the Playhead (its keyed points when it is animated). */
  shown(c: Content, p: VecPath): VecAnchor[];
  /** Writes the new points of path `id` at the Playhead: its base points, or a key there when it is animated. */
  write(label: string, c: Content, i: number, id: string, pts: VecAnchor[] | ((now: VecAnchor[]) => VecAnchor[]), merge: string | null): boolean;
}

type Drag =
  | { kind: 'pull'; id: string; index: number; from: [number, number]; pointer: number; on: boolean; convert?: boolean }
  | { kind: 'anchors'; id: string; from: [number, number]; moved: [number, number]; pointer: number; on: boolean; base: VecAnchor[] }
  | { kind: 'handle'; id: string; index: number; which: 'in' | 'out'; pointer: number }
  | { kind: 'curve'; id: string; index: number; from: [number, number]; pointer: number; on: boolean; base: VecAnchor[] }
  | { kind: 'marquee'; id: string | null; from: [number, number]; to: [number, number]; pointer: number; add: boolean };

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
  private drag: Drag | null = null;
  private hover: [number, number] | null = null;

  constructor(private readonly engine: Engine, private readonly host: PathHost) {
    window.addEventListener('pointermove', (e) => {
      if (!this.draft || this.drag) return;
      const c = host.content();
      const at = c ? host.local(c, e) : null;
      if (at) { this.hover = at; host.schedule(); }
    });
  }

  handles(tool: string): boolean { return PATH_TOOLS.has(tool); }

  /** Ends a path being drawn (open), and forgets the picked points. */
  finish(): void {
    this.draft = false;
    this.hover = null;
    this.host.schedule();
  }

  reset(): void { this.finish(); this.active = null; this.sel.clear(); this.drag = null; }

  private path(f: VecFrame | null, id: string | null): VecPath | null {
    return f && id ? pathsOf(f).find((p) => p.id === id) ?? null : null;
  }

  /** The point (or handle of a picked point) of a path under `at`. */
  private anchorHit(c: Content, f: VecFrame, at: [number, number], slop: number, only: string | null = null): { id: string; index: number; part: 'anchor' | 'in' | 'out' } | null {
    let best: { id: string; index: number; part: 'anchor' | 'in' | 'out' } | null = null, bestD = slop;
    for (const p of pathsOf(f)) {
      if (only && p.id !== only) continue;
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
      const r = nearestOnPath(this.host.shown(c, p), p.closed, { x: at[0], y: at[1] });
      if (r && r.d <= Math.max(slop, (p.width ?? 4) / 2 + slop / 2)) return { id: p.id, seg: r.seg, t: r.t };
    }
    return null;
  }

  down(tool: string, e: PointerEvent, c: Content, i: number, f: VecFrame, at: [number, number]): void {
    const px = this.host.pixel(c);
    const slop = 8 * px;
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
        const p = newPath([anchorAt(at[0], at[1])], false, { stroke: st.color, width: st.width });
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
        const l = this.lineHit(c, f, at, 6 * px);
        if (l) {
          // a line of a path: the whole path is picked and moves with the drag
          const p = this.path(f, l.id);
          if (!p) return;
          this.active = l.id;
          this.sel.clear();
          this.host.shown(c, p).forEach((_, k) => this.sel.add(k));
          this.host.setPicked([{ kind: 'path', id: l.id }]);
          this.drag = { kind: 'anchors', id: l.id, from: at, moved: [0, 0], pointer: e.pointerId, on: false, base: this.host.shown(c, p) };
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
        // an animated path gets the point in every key, at the same place along its line
        if (p.keys?.length) this.engine.run('Add Point', (mv) => editFrame(mv, c.id, i, (fr) => updatePath(fr, l.id, (q) => ({ ...q, keys: q.keys?.map((k) => ({ ...k, pts: k.pts.length === q.pts.length ? k.pts : splitAt(k.pts, q.closed, l.seg, l.t).pts })) }))), 'add-point-keys');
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
      this.host.write('Move Points', c, i, d.id, d.base.map((a, k) => (pick.has(k) ? moveAnchor(a, dx, dy) : a)), `path-move-${d.id}`);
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
    const p = this.path(f, this.active);
    if (p) {
      const pts = this.host.shown(c, p);
      const r = 3.5 * px;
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
