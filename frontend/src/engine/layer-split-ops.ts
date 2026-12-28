// Convert Layers to Tracks: each top-level layer (a group with its members, a clipping layer with its base)
// of a Drawing becomes its own Drawing on a new track; a hidden one becomes a hidden track. Pure model code: no DOM.
import { content as makeContent, track as makeTrack, uid } from './model';
import { OpError, deleteContent } from './ops';
import type { Bind, Content, DrawingLayer, Movie, Rig, Track } from './types';

/** Visible bundles, bottom first: a layer plus what hangs on it (group members, layers clipped to it). */
function bundles(layers: DrawingLayer[]): DrawingLayer[][] {
  const out: DrawingLayer[][] = [];
  let i = 0;
  while (i < layers.length) {
    const head = layers[i];
    const bundle = [head];
    i++;
    if (head.group) {
      const inGroup = new Set([head.id]);
      while (i < layers.length && layers[i].parent && inGroup.has(layers[i].parent as string)) {
        inGroup.add(layers[i].id);
        bundle.push(layers[i++]);
      }
    }
    while (i < layers.length && layers[i].clipping && !layers[i].parent && !head.parent) bundle.push(layers[i++]);
    out.push(bundle);
  }
  return out;
}

/** Contents that followed `from` now follow `to`, however deep in groups they sit. */
function repoint(tracks: Track[], from: string, to: string): Track[] {
  return tracks.map((t) => {
    let changed = false;
    const content = t.content.map((c) => {
      let n = c;
      if (c.parent === from) n = { ...n, parent: to };
      if (c.tracks.length) { const inner = repoint(c.tracks, from, to); if (inner.some((x, i) => x !== c.tracks[i])) n = { ...n, tracks: inner }; }
      if (n !== c) changed = true;
      return n;
    });
    return changed ? { ...t, content } : t;
  });
}

/** Whether a Drawing holds at least two separable layers. */
export function canSplitLayers(c: Content): boolean {
  return c.kind === 'drawing' && bundles(c.layers).length >= 2;
}

function fresh(bundle: DrawingLayer[]): DrawingLayer[] {
  const ids = new Map(bundle.map((l) => [l.id, uid('l')]));
  return bundle.map((l, k) => {
    // a member keeps its own visibility; the head's travels as its track's `hidden`
    const next: DrawingLayer = { ...l, id: ids.get(l.id)!, visible: k === 0 ? true : l.visible };
    if (l.parent) next.parent = ids.get(l.parent) ?? null;
    if (k === 0) { next.opacity = 1; next.blend = 'normal'; next.clipping = false; }
    return next;
  });
}

/** The skeleton for the block of one layer: the layer's own binding, and what was painted on it, are the block's then. `moves`: the bones that move the layer; the others reach nothing in it. */
function rigOf(rig: Rig, layer: string, moves: ReadonlySet<string> | undefined): Rig {
  const { bind, ...rest } = JSON.parse(JSON.stringify(rig)) as Rig, { shapes, ...all } = bind ?? {}, { paint, ...own } = shapes?.[layer] ?? {}, now: Bind = own.how ? { ...all, ...own } : { ...own, ...all };
  // the bones that were picked for the layer itself
  if (own.bones) now.bones = own.bones;
  return { ...rest, bones: moves ? rest.bones.map((b) => (moves.has(b.id) ? b : { ...b, strength: 0 })) : rest.bones, ...(paint ? { paint } : {}), ...(Object.keys(now).length ? { bind: now } : {}) };
}

/** The Drawing is replaced by one new track per layer (the first track of a movie is its bottom one, as the first layer is), same span, canvas, transform, keys and mask. `moves`: the bones that move each layer, by its id, when the layers bend one by one (bone-parts.ts bonesByLayer). */
export function layersToTracks(movie: Movie, id: string, moves: ReadonlyMap<string, ReadonlySet<string>> = new Map()): { movie: Movie; ids: string[] } {
  const host = movie.tracks.findIndex((t) => t.content.some((c) => c.id === id));
  if (host < 0) throw new OpError('That content no longer exists.');
  const hostTrack = movie.tracks[host];
  const src = hostTrack.content.find((c) => c.id === id) as Content;
  if (src.kind !== 'drawing') throw new OpError('That content is not a drawing.');
  const list = bundles(src.layers);
  if (list.length < 2) throw new OpError('This drawing has only one layer.');
  const ids: string[] = [];
  const made = list.map((bundle) => {
    const head = bundle[0];
    const extra: Partial<Content> = {
      name: head.name, layers: fresh(bundle), offset: src.offset, transform: { ...src.transform },
      opacity: src.opacity * head.opacity, blend: head.blend !== 'normal' ? head.blend : src.blend,
      mask: src.mask, maskInvert: src.maskInvert, highlight: src.highlight,
      keys: JSON.parse(JSON.stringify(src.keys)) as Content['keys'],
    };
    if (src.canvas) extra.canvas = { ...src.canvas };
    if (src.pivot) extra.pivot = { ...src.pivot };
    if (src.rig) extra.rig = rigOf(src.rig, head.id, moves.get(head.id));
    if (src.mesh) extra.mesh = src.mesh;
    if (src.onion) extra.onion = { ...src.onion };
    if (src.sway) extra.sway = src.sway;
    if (src.parent) extra.parent = src.parent;
    if (src.parentBone) extra.parentBone = src.parentBone;
    const d = makeContent('drawing', src.start, src.duration, extra);
    ids.push(d.id);
    const t = makeTrack(head.name, [d]);
    if (!head.visible || hostTrack.hidden) t.hidden = true;
    if (hostTrack.screen) t.screen = true;
    return t;
  });
  const stripped = deleteContent(movie, [id]);
  const tracks = [...stripped.tracks];
  const emptyHost = tracks[host] && tracks[host].content.length === 0;
  // an empty host is replaced; one that still holds other blocks stays and the new tracks sit just above it
  tracks.splice(emptyHost ? host : host + 1, emptyHost ? 1 : 0, ...made);
  // what followed the Drawing follows its bottom piece
  return { movie: { ...stripped, tracks: repoint(tracks, id, ids[0]) }, ids };
}
