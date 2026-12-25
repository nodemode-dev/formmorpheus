// What Ungroup moves from a group onto its blocks: a still group's move, turn, even scale, opacity and volume.
import { composeMotion } from './key-ops';
import { animate } from './keys';
import type { Content, KeyKind, Movie } from './types';

const hasKeys = (c: Content, kind: KeyKind): boolean => c.keys.some((l) => l.kind === kind && Object.values(l.channels).some((k) => k.length));

/** A move, turn and even scale can be given to each block exactly; a stretch, skew, flip or animation cannot. */
function carriesMove(g: Content): boolean {
  const t = g.transform;
  return !hasKeys(g, 'move') && !t.skewX && !t.skewY && !t.flipH && !t.flipV && (t.stretchX ?? 1) === (t.stretchY ?? 1);
}

/** Whether the group has something of its own that its blocks cannot take over. */
export function ungroupLoses(g: Content): boolean {
  // an effect lane works without any key, so its being there counts
  return !carriesMove(g) || g.keys.some((l) => l.kind !== 'move' && (l.kind !== 'opacity' && l.kind !== 'volume' || hasKeys(g, l.kind)))
    || g.mask !== 'none' || g.blend !== 'normal' || !!(g.rig || g.parent || g.fx || g.transition || g.character || g.symbol)
    || g.speed !== undefined && g.speed !== 1 || !!g.reverse;
}

/** Volume keys are levels of their own (opacity keys multiply the block's opacity), so they are scaled with it. */
function scaleVolumeKeys(c: Content, by: number): Content {
  return { ...c, keys: c.keys.map((l) => (l.kind === 'volume' ? { ...l, channels: Object.fromEntries(Object.entries(l.channels).map(([id, list]) => [id, list.map((k) => ({ ...k, value: Math.min(2, k.value * by) }))])) } : l)) };
}

/** Block `c` of group `g` as it must be to look and sound the same outside it. */
export function carryGroup(movie: Movie, g: Content, c: Content, inner: Set<string>): Content {
  const a = animate({ ...g, keys: [] }, 0);
  let out = c;
  // a block that follows another block of the group gets the move through that one
  if (carriesMove(g) && !(c.parent && inner.has(c.parent))) {
    const s = a.scaleX, th = (a.rotation * Math.PI) / 180;
    if (a.x || a.y || a.rotation || s !== 1) {
      const now = animate(c, 0), t = c.transform;
      const px = a.px ?? 0, py = a.py ?? 0;
      // places are offsets from the movie centre: the group turns and scales them about its pivot, then moves them
      const zx = now.x + (now.px ?? 0) - px, zy = now.y + (now.py ?? 0) - py;
      const dx = px + a.x + s * (Math.cos(th) * zx - Math.sin(th) * zy) - (now.x + (now.px ?? 0));
      const dy = py + a.y + s * (Math.sin(th) * zx + Math.cos(th) * zy) - (now.y + (now.py ?? 0));
      out = composeMotion(out, 0, {
        x: now.x + dx, y: now.y + dy, rotation: now.rotation + a.rotation,
        scaleX: (now.scaleX / (t.stretchX ?? 1)) * s, scaleY: (now.scaleY / (t.stretchY ?? 1)) * s,
      });
    }
  }
  if (g.opacity !== 1) out = { ...out, opacity: out.opacity * g.opacity };
  if (g.volume !== 1) out = scaleVolumeKeys({ ...out, volume: Math.min(2, out.volume * g.volume) }, g.volume);
  if (g.hidden) out = { ...out, hidden: true };
  return out;
}
