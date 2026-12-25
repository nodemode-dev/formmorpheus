// Freehand Selection on the Stage: with the choice on, a drag from an empty part of the Stage draws a loop, and the contents
// that lie inside it are selected on release. This file keeps the choice and the loop; stage-view decides what a press is.
import { el } from './dom';
import { inPoly, type Pt } from './timeline-extras';
import '../styles/stage-loop.css';

const KEY = 'fm.stage.freehand';
let on = false;
try { on = localStorage.getItem(KEY) === '1'; } catch { /* storage blocked: off */ }

/** Whether a drag on empty Stage draws a selection loop (off by default, kept between sessions). */
export const freehandSelect = {
  get on(): boolean { return on; },
  set(next: boolean): void {
    on = next;
    try { localStorage.setItem(KEY, next ? '1' : '0'); } catch { /* not kept */ }
  },
};

const START_PX = 6;

export interface LoopEnd {
  /** The closed loop in Stage space pixels, or null when the press never became a drag. */
  pts: Pt[] | null;
  /** The selection the loop adds to (Shift). */
  base: string[];
  /** What a plain click there selects; null leaves the selection as it is. */
  click: string[] | null;
}

export class StageLoop {
  private readonly svg = el('<svg class="fm-stage-loop" hidden aria-hidden="true"><polygon class="fm-stage-loop-under"/><polygon class="fm-stage-loop-line"/></svg>') as unknown as SVGSVGElement;
  private readonly lines = Array.from(this.svg.querySelectorAll('polygon'));
  private press: { pointer: number; pts: Pt[]; base: string[]; click: string[] | null; drawing: boolean } | null = null;

  constructor(space: HTMLElement) { space.append(this.svg); }

  get held(): boolean { return !!this.press; }
  holds(pointer: number): boolean { return this.press?.pointer === pointer; }

  begin(pointer: number, at: Pt, base: string[], click: string[] | null): void {
    this.press = { pointer, pts: [at], base, click, drawing: false };
    window.addEventListener('keydown', this.key, true);
  }

  /** Adds a point; true once the press has become a loop. */
  move(x: number, y: number): boolean {
    const p = this.press;
    if (!p) return false;
    const [lx, ly] = p.pts[p.pts.length - 1];
    if (Math.hypot(x - lx, y - ly) < (p.drawing ? 2 : START_PX)) return p.drawing;
    p.pts.push([x, y]);
    const s = p.pts.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(' ');
    for (const l of this.lines) l.setAttribute('points', s);
    if (!p.drawing) { p.drawing = true; this.svg.removeAttribute('hidden'); }
    return true;
  }

  end(): LoopEnd | null {
    const p = this.press;
    this.cancel();
    return p && { pts: p.drawing ? p.pts : null, base: p.base, click: p.click };
  }

  cancel(): void {
    if (!this.press) return;
    this.press = null;
    this.svg.setAttribute('hidden', '');
    window.removeEventListener('keydown', this.key, true);
  }

  private readonly key = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape' || !this.press?.drawing) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    this.cancel();
  };
}

/** True when every corner of a content's box lies inside the loop. */
export function loopHolds(loop: readonly Pt[], corners: readonly Pt[]): boolean {
  return corners.every(([x, y]) => inPoly(loop, x, y));
}
