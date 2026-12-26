// The layers of a Drawing, and the rows of a Flipbook, as the drawings of a group: so a skeleton can move each of them by
// itself (bone-parts.ts), an arm on a layer of its own without the body on the layer behind it. The block stays what it
// is; the group is made up while it is drawn or bound. Pure model code.
import { hasRowMask } from './flip-draw';
import { content, track } from './model';
import type { Content, DrawingLayer, Track } from './types';

/** A layer with what hangs on it: the layers clipped to it, and in a layer group all it holds. `list` is top first, as the layers are. */
export interface Bundle { head: DrawingLayer; list: DrawingLayer[] }

/** The layers of a Drawing that can be moved by themselves, the top one first. */
export function bundlesOf(layers: DrawingLayer[]): Bundle[] {
  const ids = new Set(layers.map((l) => l.id)), inside = (l: DrawingLayer): boolean => !!l.parent && ids.has(l.parent) && l.parent !== l.id;
  const out: Bundle[] = [];
  let clips: DrawingLayer[] = [];
  for (let i = 0; i < layers.length; i++) {
    const head = layers[i];
    if (inside(head)) { out[out.length - 1]?.list.push(head); continue; }
    // a clipping layer shows on the layer below it, so it goes where that one goes
    if (head.clipping && !head.group && layers.slice(i + 1).some((l) => !inside(l))) { clips.push(head); continue; }
    out.push({ head, list: [...clips, head] });
    clips = [];
  }
  return out;
}

const counts = new WeakMap<object, boolean>();

/** Whether a block has layers, or rows, that bones can move one by one. */
export function layered(c: Content): boolean {
  if (c.kind !== 'drawing' && c.kind !== 'flipbook') return false;
  const key = c.kind === 'drawing' ? c.layers : c.flip, have = counts.get(key);
  if (have !== undefined) return have;
  const many = c.kind === 'drawing' ? bundlesOf(c.layers).length > 1 : c.flip.length > 1 && !hasRowMask(c);
  counts.set(key, many);
  return many;
}

/** The id of a layer's part, which no other block has; and the layer it stands for. */
const partId = (c: Content, layer: string): string => `${c.id}/${layer}`;
export const layerOf = (id: string): string => id.slice(id.indexOf('/') + 1);
/** Whether a content is such a part: it has no parts of its own, also where several layers were joined in it. */
export const isPart = (c: Content): boolean => c.id.includes('/');

/** As long as any block can last. */
const ALWAYS = 1e9;
const made = new WeakMap<Content, Content>();
const pieces = new WeakMap<object, { of: object | undefined; by: unknown; canvas: unknown; piece: Track }>();

/** A Drawing or a Flipbook as a group with a track for each layer or row, at its own frames; anything else as it is. */
export function asGroup(c: Content): Content {
  if (!layered(c)) return c;
  const have = made.get(c);
  if (have) return have;
  const shapes = c.rig ? c.rig.bind?.shapes : c.bind?.shapes;
  // a part stays the same object while its layer, its binding and the canvas do, so that what is worked out for it is kept
  const piece = (key: object, id: string, name: string, make: () => Partial<Content>, hidden: boolean): Track => {
    const bind = shapes?.[id], was = pieces.get(key);
    if (was && was.of === bind && was.by === c.id && was.canvas === c.canvas) return was.piece;
    const one = track(name, [content(c.kind, 0, ALWAYS, { id: partId(c, id), name, ...make(), ...(c.canvas ? { canvas: c.canvas } : {}), ...(bind ? { bind } : {}) })]);
    one.hidden = hidden;
    pieces.set(key, { of: bind, by: c.id, canvas: c.canvas, piece: one });
    return one;
  };
  const tracks = c.kind === 'drawing'
    ? bundlesOf(c.layers).map(({ head, list }) => {
      const layers = (): DrawingLayer[] => list.map((l) => (l === head ? { ...l, opacity: 1, blend: 'normal' as const, clipping: false } : l));
      const make = (): Partial<Content> => ({ layers: layers(), opacity: head.opacity, blend: head.blend === 'passthrough' ? 'normal' : head.blend });
      // of a layer with others on it any may have changed
      return list.length === 1 ? piece(head, head.id, head.name, make, !head.visible) : { ...track(head.name, [content('drawing', 0, ALWAYS, { id: partId(c, head.id), name: head.name, ...make(), ...(c.canvas ? { canvas: c.canvas } : {}), ...(shapes?.[head.id] ? { bind: shapes[head.id] } : {}) })]), hidden: !head.visible };
    })
    : c.flip.map((r) => piece(r, r.id, r.name, () => ({ flip: [{ ...r, hidden: false, opacity: 1, blend: 'normal' as const }], opacity: r.opacity, blend: r.blend }), r.hidden));
  const out: Content = { ...c, kind: 'group', layers: [], flip: [], tracks };
  made.set(c, out);
  return out;
}

/** The layers or rows of a block that can be bound by themselves, the top one first, for a list. */
export function layerRows(c: Content): { id: string; name: string }[] {
  if (!layered(c)) return [];
  return c.kind === 'drawing' ? bundlesOf(c.layers).filter((b) => b.head.visible).map(({ head }) => ({ id: head.id, name: head.name })) : c.flip.filter((r) => !r.hidden).map((r) => ({ id: r.id, name: r.name }));
}
