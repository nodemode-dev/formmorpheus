// The box around several selected contents, with the nodes the box of one has: corners that scale all of them about
// the box centre, sides that stretch or skew them, and a node above that turns them together. What a drag does to
// them is ui/multi-pose.ts; the Stage runs it in every mode (stage-view, Grab 'many'). Built once, patched in place.
import type { View } from '../engine/render';
import { apply, type Mat } from '../engine/transform';
import type { Content } from '../engine/types';
import { el, q } from './dom';
import { startDrag, type MultiDrag, type Pt2, type Rect } from './multi-pose';

/** The sides in handle order, as on the box of one block: top, right, bottom, left. */
const SIDES: ReadonlyArray<['x' | 'y', 1 | -1]> = [['y', -1], ['x', 1], ['y', 1], ['x', -1]];

export class MultiBox {
  readonly svg = el(`<svg class="fm-multi" hidden aria-label="Selection box"><polygon class="fm-multi-line"/><line class="fm-multi-stem"/><circle class="fm-multi-rot" r="6"><title>Turn the selection</title></circle>${[0, 1, 2, 3].map((i) => `<circle class="fm-multi-s" data-s="${i}" r="4"><title>Stretch one way (Shift: scale whole, Ctrl or Cmd: skew)</title></circle>`).join('')}${[0, 1, 2, 3].map((i) => `<circle class="fm-multi-h" data-h="${i}" r="6"><title>Scale freely (Shift: keep proportions)</title></circle>`).join('')}</svg>`) as unknown as SVGSVGElement;
  /** The box as it was last drawn, before what a drag does to it. */
  private rect: Rect = { l: 0, t: 0, r: 0, b: 0 };
  private vb = '';

  constructor(space: HTMLElement, private readonly corners: (c: Content) => [number, number][]) {
    space.append(this.svg);
  }

  /** Patch to the selection; `on` is false while another tool's handles show, `keyed` true in Keyframe and Perform. `held`: the box a drag began on and what the drag did to it, which it is drawn with until the drag ends. */
  sync(view: View | null, sel: Content[], on: boolean, size: [number, number], keyed: boolean, held: { rect: Rect; to: Mat } | null): void {
    const show = on && !!view && sel.length > 1;
    if (this.svg.hasAttribute('hidden') === !show) { if (!show) return; } else if (show) this.svg.removeAttribute('hidden'); else { this.svg.setAttribute('hidden', ''); return; }
    this.svg.classList.toggle('is-keyed', keyed);
    const vb = `0 0 ${size[0]} ${size[1]}`;
    if (vb !== this.vb) { this.vb = vb; this.svg.setAttribute('viewBox', vb); }
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    if (held) ({ l, t, r, b } = held.rect);
    else for (const c of sel) for (const [x, y] of this.corners(c)) { l = Math.min(l, x); t = Math.min(t, y); r = Math.max(r, x); b = Math.max(b, y); }
    this.rect = { l, t, r, b };
    const pts = ([[l, t], [r, t], [r, b], [l, b]] as Pt2[]).map(([x, y]) => (held ? apply(held.to, x, y) : ([x, y] as Pt2)));
    const mid = pts.map((p, i): Pt2 => { const n = pts[(i + 1) % 4]; return [(p[0] + n[0]) / 2, (p[1] + n[1]) / 2]; });
    const put = (n: Element, at: Record<string, number>): void => { for (const k in at) n.setAttribute(k, at[k].toFixed(1)); };
    q(this.svg as unknown as HTMLElement, '.fm-multi-line').setAttribute('points', pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' '));
    this.svg.querySelectorAll('.fm-multi-h').forEach((h, i) => put(h, { cx: pts[i][0], cy: pts[i][1] }));
    this.svg.querySelectorAll('.fm-multi-s').forEach((s, i) => put(s, { cx: mid[i][0], cy: mid[i][1] }));
    // the turn node stands off the top side, away from the bottom one
    const up = [mid[0][0] - mid[2][0], mid[0][1] - mid[2][1]], far = 28 / (Math.hypot(up[0], up[1]) || 1);
    const top: Pt2 = far < 28 ? [mid[0][0] + up[0] * far, mid[0][1] + up[1] * far] : [mid[0][0], mid[0][1] - 28];
    put(q(this.svg as unknown as HTMLElement, '.fm-multi-stem'), { x1: mid[0][0], y1: mid[0][1], x2: top[0], y2: top[1] });
    put(q(this.svg as unknown as HTMLElement, '.fm-multi-rot'), { cx: top[0], cy: top[1] });
  }

  /** What a press on `target` with the pointer at `p` holds; null beside the handles. Ctrl or Cmd (`slant`) on a side skews. */
  press(target: Element, p: Pt2, slant: boolean): MultiDrag | null {
    const at = Number((target as SVGElement).dataset?.s);
    if (target.classList.contains('fm-multi-rot')) return startDrag('rotate', this.rect, p);
    if (target.classList.contains('fm-multi-h')) return startDrag('scale', this.rect, p);
    if (!target.classList.contains('fm-multi-s') || !SIDES[at]) return null;
    return startDrag(slant ? 'skew' : 'stretch', this.rect, p, ...SIDES[at]);
  }
}
