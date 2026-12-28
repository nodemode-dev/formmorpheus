// What Ungroup moves from a group onto its blocks: a still group's move, turn, even scale, opacity and volume.
import { loopStart } from '@formai/vector/motion/keys';
import { bakeKeys } from './key-loops';
import { composeMotion } from './key-ops';
import { animate, laneOf } from './keys';
import type { Content, Key, KeyKind, Movie } from './types';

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
    || g.mask !== 'none' || g.blend !== 'normal' || !!(g.rig || g.mesh || g.fx || g.transition || g.character || g.symbol)
    || g.speed !== undefined && g.speed !== 1 || !!g.reverse;
}

/** Volume keys are levels of their own (opacity keys multiply the block's opacity), so they are scaled with it. */
function scaleVolumeKeys(c: Content, by: number): Content {
  return { ...c, keys: c.keys.map((l) => (l.kind === 'volume' ? { ...l, channels: Object.fromEntries(Object.entries(l.channels).map(([id, list]) => [id, list.map((k) => ({ ...k, value: Math.min(2, k.value * by) }))])) } : l)) };
}

/** Block `c` with its places keyed so that a turn, which mixes x and y, keeps the motion: a key the turn adds to only one
 *  of them would end that one's loop, or change its ease. */
function steadied(c: Content): Content {
  const lane = laneOf(c, 'move'), x = lane?.channels.x ?? [], y = lane?.channels.y ?? [];
  if (!lane || !(x.length || y.length)) return c;
  const put = (nx: Key[], ny: Key[]): Content => ({ ...c, keys: c.keys.map((l) => (l === lane ? { ...lane, channels: { ...lane.channels, x: nx, y: ny } } : l)) });
  // only one of them moves: the other stands still on the same keys, so eases and loops stay
  const plain = (list: Key[], value?: number): Key[] => list.map(({ sp: _sp, ...k }) => (value === undefined ? k : { ...k, value }));
  if (!y.length) return put(plain(x), plain(x, c.transform.y));
  if (!x.length) return put(plain(y, c.transform.x), plain(y));
  const shape = (list: Key[]): string => list.map((k) => [k.frame, k.ease, k.out, k.in, k.loop?.mode, loopStart(list, k)].join(' ')).join();
  if (shape(x) === shape(y)) return c;
  const bx = bakeKeys(x, c.duration), by = bakeKeys(y, c.duration);
  const even = (list: Key[]): boolean => list.every((k, i) => !k.sp && (k.ease === 'linear' || (list[i + 1]?.frame ?? k.frame) - k.frame <= 1));
  if (even(bx) && even(by)) return put(bx, by);
  const first = Math.min(bx[0].frame, by[0].frame), last = Math.max(bx[bx.length - 1].frame, by[by.length - 1].frame);
  const at = Array.from({ length: last - first + 1 }, (_, i) => animate(c, first + i));
  const each = (id: 'x' | 'y'): Key[] => at.map((a, i) => ({ frame: first + i, value: a[id], ease: 'linear' }));
  return put(each('x'), each('y'));
}

/** Block `c` of group `g` as it must be to look and sound the same outside it. */
export function carryGroup(movie: Movie, g: Content, c: Content, inner: Set<string>): Content {
  const a = animate({ ...g, keys: [] }, 0), led = !!c.parent && inner.has(c.parent);
  let out = c;
  // a block that follows another block of the group gets the move, and what the group follows, through that one
  if (g.parent && !led) {
    const { parentBone: _bone, ...rest } = c;
    out = { ...rest, parent: g.parent, ...(g.parentBone ? { parentBone: g.parentBone } : {}) };
  }
  if (carriesMove(g) && !led) {
    const s = a.scaleX, th = (a.rotation * Math.PI) / 180;
    if (a.x || a.y || a.rotation || s !== 1) {
      const now = animate(c, 0), t = c.transform;
      const px = a.px ?? 0, py = a.py ?? 0;
      // places are offsets from the movie centre: the group turns and scales them about its pivot, then moves them
      const zx = now.x + (now.px ?? 0) - px, zy = now.y + (now.py ?? 0) - py;
      const dx = px + a.x + s * (Math.cos(th) * zx - Math.sin(th) * zy) - (now.x + (now.px ?? 0));
      const dy = py + a.y + s * (Math.sin(th) * zx + Math.cos(th) * zy) - (now.y + (now.py ?? 0));
      out = composeMotion(a.rotation ? steadied(out) : out, 0, {
        x: now.x + dx, y: now.y + dy, rotation: now.rotation + a.rotation,
        scaleX: (now.scaleX / (t.stretchX ?? 1)) * s, scaleY: (now.scaleY / (t.stretchY ?? 1)) * s,
      });
      // springs hang down in the group's own space, which was turned with it
      if (a.rotation && c.rig?.bones.some((b) => b.spring?.pull)) out = { ...out, sway: { ...out.sway, down: (out.sway?.down ?? 0) + a.rotation } };
    }
  }
  if (g.opacity !== 1) out = { ...out, opacity: out.opacity * g.opacity };
  if (g.volume !== 1) out = scaleVolumeKeys({ ...out, volume: Math.min(2, out.volume * g.volume) }, g.volume);
  if (g.hidden) out = { ...out, hidden: true };
  return out;
}
