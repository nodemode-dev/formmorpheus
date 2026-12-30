// A finger beside a Stage handle. Every handle on the Stage is an SVG shape that takes the press on itself, which suits a
// mouse or a pen. A finger lands beside it: the nearest handle within reach then gets the press as if it had been hit,
// and the rest of that drag keeps the same distance to the finger, so nothing jumps under it.
import { keyReach } from './key-lanes';

/** Handles that belong to a box: a press nearer to the box's middle than to the handle is a press on what is in the box. */
const BOXED = '.fm-box-h, .fm-box-s, .fm-box-rot, .fm-box-more, .fm-multi-h, .fm-multi-s, .fm-multi-rot, .fm-cam-h, .fm-cam-rot';
const BOX_OF: Array<[string, string]> = [['.fm-stage-box', '.fm-box-line'], ['.fm-multi', '.fm-multi-line'], ['.fm-cam-ov', '.fm-cam-frame']];
const LOOSE = '.fm-path-key, .fm-path-h, .fm-warp-h, .fm-shov-node, .fm-shov-h, .fm-fx-ring, .fm-bones-ov:not(.is-weights) .fm-bone-tip, .fm-bones-ov:not(.is-rig, .is-weights) .fm-bone.is-loose .fm-bone-joint, .fm-bones-ov.is-rig:not(.is-draw) .fm-bone-joint';
const BONE = '.fm-bones-ov:not(.is-draw, .is-weights) .fm-bone-shape';
/** Hit exactly, these keep the press: the turning ring around a corner, and a guide line. */
const OWN = '.fm-box-ring, .fm-gd-hit';
const PIVOT = '.fm-pivot.is-editing .fm-pivot-hit';
/** On a bone, its tip comes first this near to it. */
const BONE_BODY = 12;
/** The dots on the edge of a bone's strength area, in the middle of what a finger paints on: a shorter reach. */
const EDGE = '.fm-bones-edge';
const EDGE_REACH = 14;

/** Where the finger really is while a handle beside it gets its press; null at any other time. */
export const fingerAt: { point: { clientX: number; clientY: number } | null } = { point: null };

function middle(n: Element): [number, number] | null {
  const r = n.getBoundingClientRect();
  return r.width || r.height ? [r.left + r.width / 2, r.top + r.height / 2] : null;
}

/** The point of a bone's shape (head to tip) nearest to (x, y). */
function onBone(n: SVGPolygonElement, x: number, y: number): [number, number] | null {
  const m = n.getScreenCTM();
  if (!m || n.points.numberOfItems < 3 || !n.getClientRects().length) return null;
  const a = n.points.getItem(0).matrixTransform(m), b = n.points.getItem(2).matrixTransform(m);
  const dx = b.x - a.x, dy = b.y - a.y;
  const k = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return [a.x + dx * k, a.y + dy * k];
}

function nearest(space: Element, x: number, y: number, reach: number): { node: Element; at: [number, number] } | null {
  let best: { node: Element; at: [number, number] } | null = null, bd = reach;
  const take = (node: Element, at: [number, number] | null, least = 0, limit = Infinity): void => {
    if (!at) return;
    const d = Math.max(least, Math.hypot(at[0] - x, at[1] - y));
    if (d <= bd && d <= limit) { best = { node, at }; bd = d; }
  };
  const pivot = space.querySelector(PIVOT);
  if (pivot) { take(pivot, middle(pivot)); return best; }
  for (const [box, line] of BOX_OF) {
    const host = space.querySelector(box), c = host && middle(host.querySelector(line) ?? host);
    if (!host || !c) continue;
    const limit = Math.hypot(c[0] - x, c[1] - y);
    for (const n of host.querySelectorAll(BOXED)) take(n, middle(n), 0, limit);
  }
  for (const n of space.querySelectorAll(LOOSE)) take(n, middle(n));
  for (const n of space.querySelectorAll(EDGE)) take(n, middle(n), 0, EDGE_REACH);
  for (const n of space.querySelectorAll<SVGPolygonElement>(BONE)) take(n, onBone(n, x, y), BONE_BODY);
  return best;
}

/** Gives fingers their reach on the handles in `space`, the Stage's own space inside `root`. */
export function stageFinger(root: HTMLElement, space: HTMLElement): void {
  let held: { id: number; dx: number; dy: number } | null = null;
  let sending = false;
  const send = (to: Element, e: PointerEvent, dx: number, dy: number): void => {
    const twin = new PointerEvent(e.type, {
      pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: e.isPrimary, button: e.button, buttons: e.buttons, pressure: e.pressure,
      width: e.width, height: e.height, clientX: e.clientX + dx, clientY: e.clientY + dy, screenX: e.screenX + dx, screenY: e.screenY + dy,
      ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey, metaKey: e.metaKey, bubbles: true, cancelable: true, composed: true, view: window,
    });
    e.stopImmediatePropagation();
    sending = true;
    try { to.dispatchEvent(twin); } finally { sending = false; }
    if (twin.defaultPrevented) e.preventDefault();
  };
  root.addEventListener('pointerdown', (e) => {
    if (sending) return;
    if (e.isPrimary) held = null;
    const on = e.target as Element;
    if (e.pointerType !== 'touch' || !e.isPrimary || !space.contains(on) || !(on instanceof SVGElement || on instanceof HTMLCanvasElement)) return;
    if (root.matches('.is-shape-tool, .fm-fx-picking') || on.matches(OWN)) return;
    const hit = nearest(space, e.clientX, e.clientY, on.matches('.fm-bone-shape') ? BONE_BODY : keyReach(e));
    if (!hit || hit.node === on) return;
    held = { id: e.pointerId, dx: hit.at[0] - e.clientX, dy: hit.at[1] - e.clientY };
    fingerAt.point = { clientX: e.clientX, clientY: e.clientY };
    try { send(hit.node, e, held.dx, held.dy); } finally { fingerAt.point = null; }
  }, true);
  const follow = (e: PointerEvent): void => {
    if (sending || !held || e.pointerId !== held.id) return;
    const { dx, dy } = held;
    if (e.type !== 'pointermove') held = null;
    if (e.type !== 'pointercancel') send(e.target as Element, e, dx, dy);
  };
  for (const type of ['pointermove', 'pointerup', 'pointercancel'] as const) root.addEventListener(type, follow, true);
}
