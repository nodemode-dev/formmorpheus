// A half-clear member of a group: drawn straight into the group with its opacity, a part of it that lies over another lets
// the other show through (a fill under its line, the lower of two layers). Such a member is drawn whole first and then laid
// down half clear, as a block on a track of its own is. Pure.
import type { Animated } from './keys';
import type { Content, DrawingLayer, Track } from './types';

const several = (ls: DrawingLayer[]): boolean => ls.filter((l) => l.visible && !l.group && l.pixels).length > 1;
/** A blend mode inside works on what lies under the group as well, so such a member stays as it is. */
const plain = (ls: DrawingLayer[]): boolean => ls.every((l) => !l.visible || l.blend === 'normal');
const plainTracks = (ts: Track[]): boolean => ts.every((t) => t.hidden || t.content.every((c) => c.blend === 'normal' && c.mask === 'none'
  && (c.kind === 'group' ? plainTracks(c.tracks) : plain(c.layers) && c.flip.every((r) => r.hidden || (r.blend === 'normal' && r.frames.every((f) => plain(f.layers)))))));

/** Whether a member of a group needs a surface of its own to fade as one picture. */
export function fadesWhole(c: Content, a: Animated): boolean {
  if (a.opacity >= 1) return false;
  switch (c.kind) {
    case 'vector': return true;
    case 'shape': case 'solid': return !!c.shape?.fill && !!c.shape.stroke;
    case 'text': return !!(c.text && (c.text.stroke || c.text.shadow || c.text.box || c.text.glow));
    case 'drawing': return several(c.layers) && plain(c.layers);
    case 'flipbook': {
      const rows = c.flip.filter((r) => !r.hidden && r.opacity > 0);
      return (rows.length > 1 || rows.some((r) => r.frames.some((f) => several(f.layers)))) && rows.every((r) => r.blend === 'normal' && r.frames.every((f) => plain(f.layers)));
    }
    case 'group': return c.blend === 'normal' && plainTracks(c.tracks);
    default: return false;
  }
}
