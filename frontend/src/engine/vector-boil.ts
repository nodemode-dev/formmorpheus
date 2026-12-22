// Line boil keyed on a Vector block: Start (1) and Stop (0) keys on lanes with one channel, `state`. An object of the
// drawing has a lane of its own, kind 'lineboil:<tag>' (0.99.1); the tag is on the object (ext BOIL_TAG), so a copied
// drawing, an in-between or a pasted block keeps it, and a tag on a group covers what is in it. The lane 'lineboil'
// (0.98.0) is for the whole drawing. An object follows the last key before the Playhead on its own lane, on those of
// the groups it is in or on the whole drawing's; an object no key covers draws by its own Line boil tick. A Start
// carries the whole Style Palette as it was (`Key.styles`) and which styles the object used (`Key.uses`), so a moved,
// copied, pasted or split key keeps its look. A Stop holds the look of the Start before it, still. Before the
// first key an object is still when that key is a Start, and draws by its own tick when it is a Stop. Pure; no DOM.
import { nodeLabel } from '@formai/vector/engine/doc';
import { fxBase } from '@formai/vector/engine/groupfx';
import type { LayerNode, VNode } from '@formai/vector/engine/types';
import { styleKind, type BrushStyle } from '@formai/vector/extras/styles/kinds';
import { fillStyleOf, lineStyleOf } from '@formai/vector/extras/styles/line';
import type { DrawStyleOf, StyleUse } from '@formai/vector/extras/styles/list';
import { vstrokeOf } from '@formai/vector/extras/vbrush/node';
import * as keyOps from './key-ops';
import { isBoilLane, laneOf } from './keys';
import { uid } from './model';
import type { Content, Key, KeyKind, KeyLane } from './types';

export const BOIL_LANE = 'lineboil' as const;
/** Where an object keeps the tag of its Line boil lane. */
export const BOIL_TAG = 'formmorpheus.boil';
const STATE = 'state';

export type StyleUses = Partial<Record<StyleUse, string>>;

const laneFor = (tag: string): KeyKind => `${BOIL_LANE}:${tag}`;
const keysOn = (c: Content, kind: KeyKind): Key[] => laneOf(c, kind)?.channels[STATE] ?? [];
const isStart = (k: Key): boolean => k.value >= 0.5;

/** The block's Line boil lanes that have keys: the whole drawing's and the objects'. */
export const boilLanes = (c: Content): KeyLane[] => (c.keys ?? []).filter((l) => isBoilLane(l.kind) && !!l.channels[STATE]?.length);

const canBoil = (s: BrushStyle): boolean => !!styleKind(s.kind)?.params.some((p) => p.id === 'boil');
/** Whether any of the styles can boil. */
export const anyBoils = (list: readonly BrushStyle[]): boolean => list.some(canBoil);
const ticked = (s: BrushStyle): boolean => canBoil(s) && Number(s.p?.boil ?? 0) > 0;

const switched = [new WeakMap<BrushStyle, BrushStyle>(), new WeakMap<BrushStyle, BrushStyle>()];
/** The style with Line boil on or off: one object per style, so the library's outline caches keep working. */
function withBoil(s: BrushStyle, on: boolean): BrushStyle {
  if (!canBoil(s) || ticked(s) === on) return s;
  const map = switched[on ? 1 : 0];
  let out = map.get(s);
  if (!out) { out = { ...s, p: { ...(s.p ?? {}), boil: on ? 1 : 0 } }; map.set(s, out); }
  return out;
}

const tagOf = (n: VNode): string | undefined => { const v = n.ext?.[BOIL_TAG]; return typeof v === 'string' ? v : undefined; };
const kidsOf = (n: VNode): VNode[] => ('children' in n && Array.isArray(n.children) ? (n.children as VNode[]) : []);

/** The styles an object uses itself: on its line, its fill and as a brush. */
export function usesOf(n: VNode): StyleUses {
  const line = lineStyleOf(n), fill = fillStyleOf(n), brush = vstrokeOf(n)?.bstyle;
  return { ...(line ? { line } : {}), ...(fill ? { fill } : {}), ...(brush ? { brush } : {}) };
}

/** An object's place: the ids of it and of what it is in, and their tags, nearest first. */
interface Place { ids: string[]; tags: string[] }
const places = new WeakMap<LayerNode[], Map<string, Place>>();
function placesOf(layers: LayerNode[]): Map<string, Place> {
  let out = places.get(layers);
  if (out) return out;
  out = new Map();
  const walk = (list: VNode[], up: Place): void => {
    for (const n of list) {
      const tag = tagOf(n), here = { ids: [n.id, ...up.ids], tags: tag ? [tag, ...up.tags] : up.tags };
      out!.set(n.id, here);
      walk(kidsOf(n), here);
    }
  };
  walk(layers, { ids: [], tags: [] });
  places.set(layers, out);
  return out;
}

/** What covers an object at `local`: whether it boils, the last Start's key if any, and whether a key of its own or its group's says so; null when it draws by its own tick. */
function stateAt(c: Content, tags: readonly string[], local: number): { on: boolean; look: Key | null; own: boolean } | null {
  const lists = [...tags.map((t) => keysOn(c, laneFor(t))), keysOn(c, BOIL_LANE)];
  let first: Key | null = null, last: Key | null = null, look: Key | null = null, own = false;
  lists.forEach((keys, i) => {
    for (const k of keys) {
      if (!first || k.frame < first.frame) first = k;
      if (k.frame > local) break;
      if (!last || k.frame > last.frame) { last = k; own = i < lists.length - 1; }
      if (isStart(k) && k.styles && (!look || k.frame > look.frame)) look = k;
    }
  });
  if (!first || (!last && !isStart(first))) return null;
  return { on: !!last && isStart(last), look, own };
}

/** The palette being edited, shown on the objects with these ids (null: on all) in place of what is keyed. */
export interface BoilDraft { ids: ReadonlySet<string> | null }

/**
 * What the block's objects draw with at its own frame `local`, or null when it has no Line boil keys (the drawing's own
 * styles). `layers` are the layers, as stored, of the drawing that shows. A Start boils the ticked styles; when none is
 * ticked, every one that can, so a Start always shows: judged over what an object uses on its own lane, over the whole
 * palette on the drawing's.
 */
export function boilStylesAt(c: Content, local: number, layers: LayerNode[], draft: BoilDraft | null = null): DrawStyleOf | null {
  const live = c.vec?.styles;
  if (!live || !boilLanes(c).length) return null;
  const at = placesOf(layers), seen = new Map<string, ReturnType<typeof stateAt>>();
  return (id, node, use) => {
    const nid = fxBase(node.id), place = at.get(nid);
    let s = seen.get(nid);
    if (s === undefined) { s = stateAt(c, place?.tags ?? [], local); seen.set(nid, s); }
    if (!s) return undefined;
    const drafted = !!draft && (!draft.ids || !!place?.ids.some((x) => draft.ids!.has(x)));
    const styles = drafted ? live : s.look?.styles ?? live, kept = drafted ? undefined : s.look?.uses;
    const find = (x: string | undefined): BrushStyle | undefined => (x ? styles.find((q) => q.id === x) : undefined);
    const style = find(kept?.[use]) ?? find(id);
    if (!style) return undefined;
    if (!drafted && !s.on) return withBoil(style, false);
    const among = s.own ? Object.values({ ...usesOf(node), ...kept }).map(find) : styles;
    return among.some((q) => q && ticked(q)) ? style : withBoil(style, true);
  };
}

function findNode(list: VNode[], id: string): VNode | null {
  for (const n of list) { if (n.id === id) return n; const k = findNode(kidsOf(n), id); if (k) return k; }
  return null;
}

/**
 * What the keys at `local` say for the objects `ids` of the drawing with these layers, or for the whole drawing with no
 * ids: 'start', 'stop', or null when there is no key there or they differ.
 */
export function boilKeyAt(c: Content, local: number, layers: LayerNode[], ids: readonly string[]): 'start' | 'stop' | null {
  const frame = Math.round(local), at = placesOf(layers);
  const on = (tags: readonly string[]): 'start' | 'stop' | null => {
    for (const kind of [...tags.map(laneFor), BOIL_LANE]) { const k = keysOn(c, kind).find((x) => x.frame === frame); if (k) return isStart(k) ? 'start' : 'stop'; }
    return null;
  };
  const all = new Set(ids.length ? ids.map((id) => on(at.get(id)?.tags ?? [])) : [on([])]);
  return all.size === 1 ? [...all][0] : null;
}

function putKey(c: Content, kind: KeyKind, frame: number, start: boolean, styles: BrushStyle[], uses: StyleUses | null): Content {
  const out = keyOps.setKeys(c, kind, frame, { [STATE]: start ? 1 : 0 }, 'hold');
  const carry = (k: Key): Key => {
    if (k.frame !== frame) return k;
    const { styles: _s, uses: _u, ...rest } = k;
    return start ? { ...rest, styles, ...(uses && Object.keys(uses).length ? { uses } : {}) } : rest;
  };
  return { ...out, keys: out.keys.map((l) => (l.kind === kind ? { ...l, channels: { ...l.channels, [STATE]: (l.channels[STATE] ?? []).map(carry) } } : l)) };
}

/**
 * A Start key at `local` with the Style Palette as it is now, or a Stop key, for the objects `ids` of drawing `index`,
 * or for the whole drawing with no ids (over any object's key on that frame). A key already there becomes it. A copy
 * made inside a drawing shares its original's lane until it is keyed without it: then it gets one of its own.
 */
export function setBoilKeys(c: Content, local: number, start: boolean, index: number, ids: readonly string[]): Content {
  const vec = c.vec, f = vec?.frames[index];
  if (c.kind !== 'vector' || !vec || !f) return c;
  const frame = Math.round(local);
  if (!ids.length) {
    const clear = boilLanes(c).filter((l) => l.kind !== BOIL_LANE).reduce((acc, l) => keyOps.deleteKey(acc, l.kind, frame), c);
    return putKey(clear, BOIL_LANE, frame, start, vec.styles, null);
  }
  const want = new Set(ids), shared = new Map<string, string[]>();
  const count = (list: VNode[]): void => { for (const n of list) { const t = tagOf(n); if (t) shared.set(t, [...(shared.get(t) ?? []), n.id]); count(kidsOf(n)); } };
  count(f.layers);
  let out = c;
  const tags = new Map<string, string>(), split = new Map<string, string>();
  for (const id of ids) {
    const n = findNode(f.layers, id);
    if (!n) continue;
    const had = tagOf(n);
    let tag = had;
    if (!had) tag = uid('lb');
    else if (!(shared.get(had) ?? []).every((x) => want.has(x))) {
      tag = split.get(had);
      if (!tag) {
        tag = uid('lb');
        split.set(had, tag);
        const from = laneOf(out, laneFor(had));
        if (from) out = { ...out, keys: out.keys.flatMap((l) => (l === from ? [l, { ...from, kind: laneFor(tag!) }] : [l])) };
      }
    }
    if (!tag) continue;
    if (tag !== had) tags.set(id, tag);
    out = putKey(out, laneFor(tag), frame, start, vec.styles, kidsOf(n).length && n.kind !== 'compound' ? null : usesOf(n));
  }
  if (!tags.size) return out;
  const mark = (list: VNode[]): VNode[] => list.map((n) => {
    const tag = tags.get(n.id), kids = kidsOf(n);
    const next = tag ? ({ ...n, ext: { ...(n.ext ?? {}), [BOIL_TAG]: tag } } as VNode) : n;
    return kids.length ? ({ ...next, children: mark(kids) } as VNode) : next;
  });
  const frames = vec.frames.slice();
  frames[index] = { ...f, layers: mark(f.layers) as LayerNode[] };
  return { ...out, vec: { ...vec, frames } };
}

const names = new WeakMap<Content, Map<string, string>>();
/** The name of the object lane `kind` is for ("Mouth", "Ellipse 2" for the second of that name), or '' for the whole drawing's lane or an object no longer there. */
export function boilName(c: Content, kind: KeyKind): string {
  let map = names.get(c);
  if (!map) {
    map = new Map();
    const used = new Map<string, number>();
    const walk = (list: VNode[]): void => {
      for (const n of list) {
        const tag = tagOf(n);
        if (tag && !map!.has(laneFor(tag)) && laneOf(c, laneFor(tag))) {
          const name = nodeLabel(n), k = (used.get(name) ?? 0) + 1;
          used.set(name, k);
          map!.set(laneFor(tag), k > 1 ? `${name} ${k}` : name);
        }
        walk(kidsOf(n));
      }
    };
    for (const f of c.vec?.frames ?? []) walk(f.layers);
    names.set(c, map);
  }
  return map.get(kind) ?? '';
}
