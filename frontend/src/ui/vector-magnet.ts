import type { Engine } from '../engine/engine';
import type { Content } from '../engine/types';
import type { VecAnchor, VecFrame, VecPath, VecStroke } from '../engine/vector-types';
import { editFrame } from '../engine/vector';
import { writePoints } from '../engine/vector-path-keys';
import { MAGNET_HALF, magnetDensify, magnetFrame, magnetGrab, type MagnetGrab } from '../engine/vector-magnet';

const KEY = 'formmorpheus.vector.magnet';
export const MAGNET_MIN = 2;
export const MAGNET_MAX = 4000;

/** What the Magnet asks of the Vector editor. */
export interface MagnetHost {
  content(): Content | null;
  index(c: Content): number;
  local(c: Content, e: { clientX: number; clientY: number }): [number, number] | null;
  pixel(c: Content): number;
  /** The points of path `p` at the Playhead. */
  shown(c: Content, p: VecPath): VecAnchor[];
  /** The frame of drawing `i` at the Playhead, from the drawing's start. */
  frameAt(c: Content, i: number): number;
  /** Animate Points is on: edits of paths without keys make their first point keys. */
  animate(): boolean;
  /** The item's object layer, or a group above it, is hidden or locked. */
  blocked(item: { obj?: string }): boolean;
  /** The radius changed: the bar's field follows. */
  radiusChanged(r: number): void;
  schedule(): void;
}

type Drag =
  /** `dense`: the drawing at the press with points added inside the circle; every move writes from it, so an undo gives back the drawing as it was. */
  | { kind: 'pull'; c: string; i: number; from: [number, number]; to: [number, number]; dense: VecFrame; grab: MagnetGrab; pointer: number; on: boolean }
  | { kind: 'size'; from: [number, number]; x0: number; r0: number; pointer: number };

/**
 * The Magnet tool of the Vector studio: a press holds every path point (with its handles) and brush-line sample
 * inside the circle, and the drag pulls each by its weight. Alt-drag on the Stage, or [ and ], change the radius.
 */
export class MagnetTool {
  radius = 80;
  private drag: Drag | null = null;
  private hover: [number, number] | null = null;

  constructor(private readonly engine: Engine, private readonly host: MagnetHost) {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { radius?: unknown };
      if (typeof s.radius === 'number' && Number.isFinite(s.radius)) this.radius = clampR(s.radius);
    } catch { /* the default */ }
  }

  setRadius(r: number, save = true): void {
    const next = clampR(r);
    if (next === this.radius) return;
    this.radius = next;
    this.host.radiusChanged(next);
    if (save) this.save();
    this.host.schedule();
  }

  private save(): void { try { localStorage.setItem(KEY, JSON.stringify({ radius: this.radius })); } catch { /* not kept */ } }

  /** The pointer over the Stage with no drag: the circle follows it. */
  hoverAt(e: PointerEvent): void {
    if (this.drag) return;
    const c = this.host.content();
    const at = c ? this.host.local(c, e) : null;
    if (!at && !this.hover) return;
    this.hover = at;
    this.host.schedule();
  }

  leave(): void { if (this.hover && !this.drag) { this.hover = null; this.host.schedule(); } }

  down(e: PointerEvent, c: Content, i: number, at: [number, number]): void {
    this.hover = at;
    if (e.altKey) { this.drag = { kind: 'size', from: at, x0: e.clientX, r0: this.radius, pointer: e.pointerId }; this.host.schedule(); return; }
    const f = c.vec?.frames[i];
    if (!f) return;
    const allow = (item: VecPath | VecStroke): boolean => !this.host.blocked(item);
    // points no more than a twelfth of the radius apart inside the circle (and not under a screen pixel), so the pull bends smoothly
    const gap = Math.max(this.radius / 12, this.host.pixel(c));
    const dense = magnetDensify(f, at, this.radius, gap, (p) => this.host.shown(c, p), allow);
    const grab = magnetGrab(dense, at, this.radius, (p) => this.host.shown(c, p), allow);
    this.drag = { kind: 'pull', c: c.id, i, from: at, to: at, dense, grab, pointer: e.pointerId, on: false };
    this.host.schedule();
  }

  move(e: PointerEvent): boolean {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointer) return false;
    const c = this.host.content();
    if (!c) return true;
    if (d.kind === 'size') {
      // screen pixels to the right grow the circle, to the left shrink it, one movie pixel per screen pixel at 100%
      this.setRadius(d.r0 + (e.clientX - d.x0) * this.host.pixel(c), false);
      return true;
    }
    const at = this.host.local(c, e);
    if (!at || c.id !== d.c) return true;
    d.to = at;
    this.hover = at;
    const dx = at[0] - d.from[0], dy = at[1] - d.from[1];
    if (!d.on && Math.hypot(dx, dy) < 1.5 * this.host.pixel(c)) { this.host.schedule(); return true; }
    d.on = true;
    if (d.grab.count) {
      const frame = this.host.frameAt(c, d.i), anim = this.host.animate(), grab = d.grab, dense = d.dense;
      this.engine.run('Magnet', (mv) => editFrame(mv, c.id, d.i, () => magnetFrame(dense, grab, dx, dy, (p, pts) => writePoints(p, pts, frame, anim))), `vec-magnet-${c.id}`);
    }
    this.host.schedule();
    return true;
  }

  up(e: PointerEvent): boolean {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointer) return false;
    this.drag = null;
    if (d.kind === 'size') this.save();
    else if (d.on) this.engine.endGesture();
    this.host.schedule();
    return true;
  }

  /** [ and ] shrink and grow the radius by a twentieth (held, they repeat). True when the key was used. */
  key(e: KeyboardEvent): boolean {
    if (e.key !== '[' && e.key !== ']') return false;
    const step = Math.max(1, this.radius * 0.05);
    this.setRadius(Math.round(this.radius + (e.key === ']' ? step : -step)));
    return true;
  }

  /** The circle on the overlay: the reach of the pull, a faint ring where it is one half, and the centre. */
  draw(ctx: CanvasRenderingContext2D, px: number, accent: string): void {
    const d = this.drag;
    const at = d?.kind === 'size' ? d.from : d?.kind === 'pull' ? d.to : this.hover;
    if (!at) return;
    const r = this.radius;
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.25 * px;
    ctx.globalAlpha = 0.9;
    ctx.beginPath(); ctx.arc(at[0], at[1], r, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 1 * px;
    ctx.globalAlpha = 0.35;
    ctx.setLineDash([3 * px, 4 * px]);
    ctx.beginPath(); ctx.arc(at[0], at[1], r * MAGNET_HALF, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.moveTo(at[0] - 4 * px, at[1]); ctx.lineTo(at[0] + 4 * px, at[1]);
    ctx.moveTo(at[0], at[1] - 4 * px); ctx.lineTo(at[0], at[1] + 4 * px);
    ctx.stroke();
    ctx.restore();
  }
}

function clampR(r: number): number { return Math.max(MAGNET_MIN, Math.min(MAGNET_MAX, Math.round(r))); }
