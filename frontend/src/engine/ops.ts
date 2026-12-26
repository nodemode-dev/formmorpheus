import type { BlendMode, Content, Highlight, MaskMode, Movie, PlaybackMode, Track, Transform } from './types';
import { clampSide, content as makeContent, end, fits, relinkCharacter, sourceFrames, sortContent, track as makeTrack, trackName, uid, contentEnd } from './model';
import { clampFps } from './time';
import { tidyGuides } from './guides';
import { shiftKeys } from './key-ops';
import { retimedFields } from './retime-movie';
import { carryGroup, ungroupLoses } from './ungroup-carry';
import * as retime from './retime';

export class OpError extends Error {}

function withTracks(movie: Movie, tracks: Track[]): Movie {
  return { ...movie, tracks };
}

function replaceTrack(movie: Movie, trackId: string, fn: (t: Track) => Track): Movie {
  let hit = false;
  const tracks = movie.tracks.map((t) => {
    if (t.id !== trackId) return t;
    hit = true;
    return fn(t);
  });
  if (!hit) throw new OpError('That track no longer exists.');
  return withTracks(movie, tracks);
}

function findTrackOf(movie: Movie, contentId: string): Track {
  const t = movie.tracks.find((tr) => tr.content.some((c) => c.id === contentId));
  if (!t) throw new OpError('That content no longer exists.');
  return t;
}

export function updateContent(movie: Movie, id: string, fn: (c: Content) => Content): Movie {
  const t = findTrackOf(movie, id);
  // the backstop of the lock: no edit of locked content (its keys, transform or look) gets through, whatever asked
  if (t.locked) throw new OpError('Track is locked');
  return replaceTrack(movie, t.id, (tr) => ({ ...tr, content: tr.content.map((c) => (c.id === id ? fn(c) : c)) }));
}

export function cloneContent(c: Content, start: number): Content {
  const copy = JSON.parse(JSON.stringify(c)) as Content;
  const ids = new Map<string, string>();
  const fresh = (x: Content): Content => {
    const id = uid('c');
    ids.set(x.id, id);
    return { ...x, id, tracks: x.tracks.map((t) => ({ ...t, id: uid('t'), content: t.content.map(fresh) })) };
  };
  // a parent inside the copied group follows the copy; one outside stays
  const relink = (x: Content): Content => {
    const inner: Content = x.tracks.length ? { ...x, tracks: x.tracks.map((t) => ({ ...t, content: t.content.map(relink) })) } : x;
    const next = relinkCharacter(inner, ids);
    if (next.parent && ids.has(next.parent)) return { ...next, parent: ids.get(next.parent) };
    return next;
  };
  return { ...relink(fresh(copy)), start };
}

export function addTrack(movie: Movie, at = 0, name?: string): { movie: Movie; track: Track } {
  const t = makeTrack(name ?? trackName(movie));
  const tracks = [...movie.tracks];
  tracks.splice(Math.max(0, Math.min(at, tracks.length)), 0, t);
  return { movie: withTracks(movie, tracks), track: t };
}

export function deleteTrack(movie: Movie, trackId: string): Movie {
  if (!movie.tracks.some((t) => t.id === trackId)) throw new OpError('That track no longer exists.');
  return withTracks(movie, movie.tracks.filter((t) => t.id !== trackId));
}

export function moveTrack(movie: Movie, trackId: string, to: number): Movie {
  const from = movie.tracks.findIndex((t) => t.id === trackId);
  if (from < 0) throw new OpError('That track no longer exists.');
  const tracks = [...movie.tracks];
  const [t] = tracks.splice(from, 1);
  tracks.splice(Math.max(0, Math.min(to, tracks.length)), 0, t);
  return withTracks(movie, tracks);
}

export function renameTrack(movie: Movie, trackId: string, name: string): Movie {
  const clean = name.trim().slice(0, 80);
  if (!clean) throw new OpError('A track needs a name.');
  return replaceTrack(movie, trackId, (t) => ({ ...t, name: clean }));
}

export function setTrackHidden(movie: Movie, trackId: string, hidden: boolean): Movie {
  return replaceTrack(movie, trackId, (t) => ({ ...t, hidden }));
}

export function setAllHidden(movie: Movie, hidden: boolean): Movie {
  return withTracks(movie, movie.tracks.map((t) => (t.hidden === hidden ? t : { ...t, hidden })));
}

export function removeEmptySection(movie: Movie, trackId: string, frame: number): Movie {
  return replaceTrack(movie, trackId, (t) => {
    const items = sortContent(t.content);
    const before = items.filter((c) => end(c) <= frame);
    const after = items.filter((c) => c.start > frame);
    if (items.some((c) => c.start <= frame && frame < end(c))) throw new OpError('The Playhead is over content, not an empty section.');
    const gapStart = before.length ? end(before[before.length - 1]) : 0;
    const gapEnd = after.length ? after[0].start : gapStart;
    const shift = gapEnd - gapStart;
    if (shift <= 0) return t;
    return { ...t, content: items.map((c) => (c.start > frame ? { ...c, start: c.start - shift } : c)) };
  });
}

export function placeContent(movie: Movie, trackId: string | null, item: Content, trackIndex = 0): { movie: Movie; trackId: string } {
  let m = movie;
  let target = trackId ? m.tracks.find((t) => t.id === trackId) : undefined;
  if (target && !fits(target, item.start, item.duration)) target = undefined;
  if (!target) {
    const added = addTrack(m, trackIndex);
    m = added.movie;
    target = added.track;
  }
  const id = target.id;
  m = replaceTrack(m, id, (t) => ({ ...t, content: sortContent([...t.content, item]) }));
  return { movie: m, trackId: id };
}

export function moveContent(movie: Movie, ids: string[], deltaFrames: number, toTrackDelta: number): Movie {
  if (!ids.length) return movie;
  const idSet = new Set(ids);
  const moving: { c: Content; from: number }[] = [];
  movie.tracks.forEach((t, ti) => t.content.forEach((c) => { if (idSet.has(c.id)) moving.push({ c, from: ti }); }));
  if (!moving.length) throw new OpError('That content no longer exists.');
  if (moving.some((x) => movie.tracks[x.from].locked) || movie.tracks.some((t, i) => t.locked && moving.some((x) => Math.max(0, Math.min(movie.tracks.length - 1, x.from + toTrackDelta)) === i))) throw new OpError('Track is locked');
  const minStart = Math.min(...moving.map((x) => x.c.start));
  const dt = Math.max(-minStart, deltaFrames);
  // a track that holds none of the moving content stays the same object (history, packing and diffs share it)
  const tracks = movie.tracks.map((t) => (t.content.some((c) => idSet.has(c.id)) ? { ...t, content: t.content.filter((c) => !idSet.has(c.id)) } : t));
  for (const { c, from } of moving) {
    const to = Math.max(0, Math.min(tracks.length - 1, from + toTrackDelta));
    const next = { ...c, start: c.start + dt };
    if (!fits(tracks[to], next.start, next.duration)) throw new OpError('There is other content in the way.');
    tracks[to] = { ...tracks[to], content: sortContent([...tracks[to].content, next]) };
  }
  return withTracks(movie, tracks);
}

export function trimContent(movie: Movie, id: string, edge: 'start' | 'end', deltaFrames: number, ripple = false): Movie {
  const t = findTrackOf(movie, id);
  if (t.locked) throw new OpError('Track is locked');
  const items = sortContent(t.content);
  const idx = items.findIndex((c) => c.id === id);
  const c = items[idx];
  const limit = sourceFrames(movie, c);
  let next: Content;
  if (edge === 'end') {
    const room = ripple ? Number.POSITIVE_INFINITY : (items[idx + 1]?.start ?? Number.POSITIVE_INFINITY) - end(c);
    const maxGrow = Math.min(room, retime.isRetimed(c) || c.speed === 0 ? retime.growEnd(c, limit) : limit - c.offset - c.duration);
    const d = Math.max(1 - c.duration, Math.min(maxGrow, deltaFrames));
    next = retime.afterTrimEnd(c, d);
    if (ripple) {
      const shifted = items.map((x, i) => (i > idx ? { ...x, start: x.start + d } : i === idx ? next : x));
      return replaceTrack(movie, t.id, (tr) => ({ ...tr, content: shifted }));
    }
  } else {
    const prevEnd = idx > 0 ? end(items[idx - 1]) : 0;
    const roomBack = ripple ? items[0].start : c.start - prevEnd;
    const retimed = retime.isRetimed(c) || c.speed === 0;
    const sourceBack = retimed ? retime.startBack(c, limit) : Number.isFinite(limit) ? c.offset : Number.POSITIVE_INFINITY;
    const d = Math.max(-Math.min(roomBack, sourceBack), Math.min(c.duration - 1, deltaFrames));
    // keys are local to the content's first frame: shift them back so they stay put in movie time
    // looping or unbounded content (flipbooks, groups, drawings) may take a negative offset, so its frames stay put too
    next = shiftKeys(retimed ? retime.afterTrimStart(c, d, Number.isFinite(limit)) : { ...c, start: c.start + d, duration: c.duration - d, offset: Number.isFinite(limit) ? Math.max(0, c.offset + d) : c.offset + d }, -d);
    if (ripple) {
      const shifted = items.map((x, i) => (i < idx ? { ...x, start: Math.max(0, x.start + d) } : i === idx ? next : x));
      return replaceTrack(movie, t.id, (tr) => ({ ...tr, content: shifted }));
    }
  }
  return replaceTrack(movie, t.id, (tr) => ({ ...tr, content: tr.content.map((x) => (x.id === id ? next : x)) }));
}

export function splitContent(movie: Movie, id: string, frame: number): { movie: Movie; right: string } {
  const t = findTrackOf(movie, id);
  if (t.locked) throw new OpError('Track is locked');
  const c = t.content.find((x) => x.id === id) as Content;
  if (frame <= c.start || frame >= end(c)) throw new OpError('Put the Playhead inside the content to split it.');
  const leftLen = frame - c.start;
  const offs = retime.isRetimed(c) || c.speed === 0 ? retime.splitOffsets(c, leftLen) : { left: c.offset, right: c.offset + leftLen };
  const right = shiftKeys({ ...cloneContent(c, frame), duration: c.duration - leftLen, offset: offs.right, name: c.name }, -leftLen);
  const left = { ...c, duration: leftLen, offset: offs.left };
  delete right.transition;
  // a fade belongs to the outer edge of a sound block: the cut is a hard edge
  if (c.kind === 'audio') {
    delete left.fadeOut;
    delete right.fadeIn;
    if (left.fadeIn) left.fadeIn = Math.min(left.fadeIn, leftLen);
    if (right.fadeOut) right.fadeOut = Math.min(right.fadeOut, right.duration);
  }
  const m = replaceTrack(movie, t.id, (tr) => ({ ...tr, content: sortContent(tr.content.map((x) => (x.id === id ? left : x)).concat(right)) }));
  return { movie: m, right: right.id };
}

export function duplicateContent(movie: Movie, id: string): { movie: Movie; copy: string } {
  const t = findTrackOf(movie, id);
  const ti = movie.tracks.indexOf(t);
  const c = t.content.find((x) => x.id === id) as Content;
  const copy = cloneContent(c, c.start);
  const { movie: m } = placeContent(movie, null, copy, ti);
  return { movie: m, copy: copy.id };
}

/** Duplicates several blocks at their own times: the copies of one layer's blocks share one new layer above it. */
export function duplicateContents(movie: Movie, ids: string[]): { movie: Movie; copies: string[] } {
  const idSet = new Set(ids), copies: string[] = [];
  let m = movie;
  for (const t of movie.tracks) {
    let tid: string | null = null;
    for (const c of t.content) {
      if (!idSet.has(c.id)) continue;
      const copy = cloneContent(c, c.start);
      const placed = placeContent(m, tid, copy, m.tracks.findIndex((x) => x.id === t.id));
      copies.push(copy.id);
      m = placed.movie;
      tid = placed.trackId;
    }
  }
  if (!copies.length) throw new OpError('That content no longer exists.');
  return { movie: m, copies };
}

export function duplicateAfter(movie: Movie, id: string): { movie: Movie; copy: string } {
  const t = findTrackOf(movie, id);
  const items = sortContent(t.content);
  const idx = items.findIndex((x) => x.id === id);
  const c = items[idx];
  const copy = cloneContent(c, end(c));
  const pushBy = Math.max(0, end(copy) - (items[idx + 1]?.start ?? Number.POSITIVE_INFINITY));
  const placed = items.map((x, i) => (i > idx ? { ...x, start: x.start + pushBy } : x));
  const m = replaceTrack(movie, t.id, (tr) => ({ ...tr, content: sortContent([...placed, copy]) }));
  return { movie: m, copy: copy.id };
}

export function fillDuration(movie: Movie, id: string): Movie {
  const t = findTrackOf(movie, id);
  const items = sortContent(t.content);
  const idx = items.findIndex((x) => x.id === id);
  const c = items[idx];
  const stop = Math.min(items[idx + 1]?.start ?? movie.duration, Math.max(movie.duration, end(c)));
  const limit = sourceFrames(movie, c);
  const avail = retime.isRetimed(c) || c.speed === 0 ? c.duration + retime.growEnd(c, limit) : limit - c.offset;
  const duration = Math.max(c.duration, Math.min(stop - c.start, avail));
  return updateContent(movie, id, (x) => retime.withDuration(x, duration));
}

export function deleteContent(movie: Movie, ids: string[]): Movie {
  const idSet = new Set(ids);
  if (movie.tracks.some((t) => t.locked && t.content.some((c) => idSet.has(c.id)))) throw new OpError('Track is locked');
  return withTracks(movie, movie.tracks.map((t) => (t.content.some((c) => idSet.has(c.id)) ? { ...t, content: t.content.filter((c) => !idSet.has(c.id)) } : t)));
}

/** The layer a copied block came from: its id, and its place from the top. */
export interface ClipRow { track: string; row: number }

/**
 * Pastes at `frame`, keeping the blocks' distances and layers. `rows` says which layer each came from: when `trackId` is
 * one of those, every block goes back to its own; else the top one's blocks go on `trackId` and the others on the layers
 * below, as far apart as they were. The blocks of a layer stay together: with no room (or a lock) they get a new layer above.
 */
export function pasteContent(movie: Movie, items: Content[], frame: number, trackId: string | null, rows?: ClipRow[]): { movie: Movie; ids: string[] } {
  if (!items.length) return { movie, ids: [] };
  if (trackId && movie.tracks.some((t) => t.id === trackId && t.locked)) throw new OpError('Track is locked');
  const base = Math.min(...items.map((c) => c.start));
  const from = rows?.length === items.length ? rows : null;
  const home = !!trackId && !!from?.some((r) => r.track === trackId);
  const top = from ? Math.min(...from.map((r) => r.row)) : 0;
  const ti = trackId ? Math.max(0, movie.tracks.findIndex((t) => t.id === trackId)) : 0;
  const sets = new Map<number, { want: string | null; items: Content[] }>();
  items.forEach((c, i) => {
    const row = from ? from[i].row : 0;
    const set = sets.get(row) ?? { want: !trackId ? null : home && from ? from[i].track : movie.tracks[ti + row - top]?.id ?? null, items: [] };
    set.items.push(cloneContent(c, frame + (c.start - base)));
    sets.set(row, set);
  });
  let m = movie;
  const ids: string[] = [];
  // the active layer's blocks go last, so that layer stays the active one
  const order = [...sets].sort(([a, x], [b, y]) => Number(x.want === trackId) - Number(y.want === trackId) || a - b);
  for (const [row, set] of order) {
    const i = m.tracks.findIndex((t) => t.id === set.want), t = m.tracks[i];
    const at = i >= 0 ? i : !trackId ? 0 : home ? Math.max(0, m.tracks.findIndex((x) => x.id === trackId)) : row > top ? m.tracks.length : ti;
    let tid = t && !t.locked && set.items.every((c) => fits(t, c.start, c.duration)) ? t.id : null;
    for (const c of set.items) {
      const placed = placeContent(m, tid, c, at);
      m = placed.movie;
      tid = placed.trackId;
      ids.push(c.id);
    }
  }
  return { movie: m, ids };
}

export function groupContent(movie: Movie, ids: string[]): { movie: Movie; group: string } {
  if (ids.length < 1) throw new OpError('Select content to group.');
  const idSet = new Set(ids);
  const inner: Track[] = [];
  let topIndex = Number.POSITIVE_INFINITY;
  movie.tracks.forEach((t, ti) => {
    const picked = t.content.filter((c) => idSet.has(c.id));
    if (picked.length) {
      topIndex = Math.min(topIndex, ti);
      inner.push({ ...t, id: uid('t'), content: picked });
    }
  });
  if (!inner.length) throw new OpError('That content no longer exists.');
  const start = Math.min(...inner.flatMap((t) => t.content.map((c) => c.start)));
  const stop = Math.max(...inner.flatMap((t) => t.content.map(end)));
  // a block in a group cannot follow one outside it: where all of them follow the same one, or the same bone, the group does
  const led = inner.flatMap((t) => t.content).filter((c) => !c.parent || !idSet.has(c.parent)), over = led[0]?.parent, bone = led[0]?.parentBone;
  const link = over && led.every((c) => c.parent === over && c.parentBone === bone) ? { parent: over, ...(bone ? { parentBone: bone } : {}) } : null;
  const freed = (c: Content): Content => { const { parent: _p, parentBone: _b, ...rest } = c; return rest; };
  const rebased = inner.map((t) => ({ ...t, content: t.content.map((c) => ({ ...(link && c.parent === over ? freed(c) : c), start: c.start - start })) }));
  const group = makeContent('group', start, stop - start, { tracks: rebased, name: 'Group', ...link });
  const stripped = deleteContent(movie, ids);
  const host = stripped.tracks[topIndex];
  const emptied = new Set(movie.tracks.filter((t, ti) => ti !== topIndex && t.content.length > 0 && t.content.every((c) => idSet.has(c.id))).map((t) => t.id));
  const kept = withTracks(stripped, stripped.tracks.filter((t) => !emptied.has(t.id)));
  const placed = placeContent(kept, host?.id ?? null, group, Math.max(0, kept.tracks.indexOf(host)));
  return { movie: placed.movie, group: group.id };
}

export function ungroupContent(movie: Movie, id: string): { movie: Movie; ids: string[]; lost: boolean } {
  const t = findTrackOf(movie, id);
  const ti = movie.tracks.indexOf(t);
  const g = t.content.find((c) => c.id === id) as Content;
  if (g.kind !== 'group') throw new OpError('That content is not a group.');
  let m = deleteContent(movie, [id]);
  const ids: string[] = [];
  // only a group that plays straight shows a plain window of its blocks that they can be cut to
  const straight = !retime.isRetimed(g) && g.speed !== 0 && !g.symbol;
  const lo = g.start, hi = g.start + g.duration;
  const members = new Set(g.tracks.flatMap((x) => x.content.map((c) => c.id))), leads = new Set(g.tracks.flatMap((x) => x.content.map((c) => c.parent)));
  const unplaced: Content[] = [];
  g.tracks.forEach((inner, i) => {
    const placedTrack = addTrack(m, ti + i, inner.name);
    m = placedTrack.movie;
    for (const c of inner.content) {
      const at = c.start + g.start - g.offset, stop = at + c.duration;
      // a block that would lie wholly before the movie has no place on the Timeline; one that others follow stays for them, out of sight
      if (stop <= 0) {
        if (leads.has(c.id)) unplaced.push(shiftKeys({ ...carryGroup(movie, g, { ...c, start: at }, members), start: 0, duration: 1, hidden: true }, at));
        continue;
      }
      const unseen = straight && (stop <= lo || at >= hi);
      const item = carryGroup(movie, g, { ...c, start: at, ...(unseen ? { hidden: true as const } : {}) }, members);
      m = replaceTrack(m, placedTrack.track.id, (tr) => ({ ...tr, content: sortContent([...tr.content, item]) }));
      const from = straight && !unseen ? lo : 0;
      if (at < from) m = trimContent(m, item.id, 'start', from - at);
      if (straight && !unseen && stop > hi) m = trimContent(m, item.id, 'end', hi - stop);
      ids.push(item.id);
    }
  });
  for (const c of unplaced) m = placeContent(m, null, c, ti + g.tracks.length).movie;
  const hostEmpty = (m.tracks.find((tr) => tr.id === t.id)?.content.length ?? 1) === 0;
  if (hostEmpty) m = withTracks(m, m.tracks.filter((tr) => tr.id !== t.id));
  const followed = movie.tracks.some((tr) => tr.content.some((c) => c.parent === id));
  return { movie: m, ids, lost: followed || ungroupLoses(g) };
}

export interface ContentPatch {
  name?: string;
  opacity?: number;
  blend?: BlendMode;
  mask?: MaskMode;
  maskInvert?: boolean;
  highlight?: Highlight;
  transform?: Partial<Transform>;
  volume?: number;
}

export function patchContent(movie: Movie, ids: string[], patch: ContentPatch): Movie {
  let m = movie;
  for (const id of ids) {
    m = updateContent(m, id, (c) => {
      const next: Content = { ...c };
      if (patch.name !== undefined) next.name = patch.name.trim().slice(0, 80) || c.name;
      if (patch.opacity !== undefined) next.opacity = Math.min(1, Math.max(0, patch.opacity));
      if (patch.blend !== undefined) next.blend = patch.blend;
      if (patch.mask !== undefined) next.mask = patch.mask;
      if (patch.maskInvert !== undefined) next.maskInvert = patch.maskInvert;
      if (patch.highlight !== undefined) next.highlight = patch.highlight;
      if (patch.volume !== undefined) next.volume = Math.min(2, Math.max(0, patch.volume));
      if (patch.transform) next.transform = { ...c.transform, ...patch.transform };
      return next;
    });
  }
  return m;
}

export interface MoviePatch {
  name?: string;
  author?: string;
  width?: number;
  height?: number;
  /** A data URL, or an empty string to remove the picture. */
  authorPicture?: string;
  fps?: number;
  /** With `fps`: keep every frame position (speed changes) instead of retiming to keep lengths in seconds. */
  keepFrames?: boolean;
  duration?: number;
  background?: string;
  transparent?: boolean;
  playback?: PlaybackMode;
  addKeyAtStart?: boolean;
  loopVisible?: boolean;
  backstage?: number;
  timecode?: boolean;
  motionBlur?: { on: boolean; shutter: number; samples: number };
  /** Stage guides; null clears them. */
  guides?: import('./guides').Guides | null;
}

export function patchMovie(movie: Movie, patch: MoviePatch): Movie {
  const next: Movie = { ...movie };
  if (patch.name !== undefined) next.name = patch.name.trim().slice(0, 120) || movie.name;
  if (patch.author !== undefined) { const a = patch.author.trim().slice(0, 120); if (a) next.author = a; else delete next.author; }
  if (patch.authorPicture !== undefined) { if (patch.authorPicture && patch.authorPicture.length < 400000) next.authorPicture = patch.authorPicture; else delete next.authorPicture; }
  if (patch.width !== undefined) next.width = clampSide(patch.width);
  if (patch.height !== undefined) next.height = clampSide(patch.height);
  if (patch.fps !== undefined) {
    const fps = clampFps(patch.fps);
    // keepFrames: frames stay put and the movie plays faster or slower (the reference's behaviour)
    const ratio = patch.keepFrames ? 1 : fps / movie.fps;
    next.fps = fps;
    if (ratio !== 1) Object.assign(next, retimedFields(movie, ratio));
  }
  if (patch.duration !== undefined) next.duration = Math.max(1, Math.round(patch.duration));
  if (patch.background !== undefined) next.background = patch.background;
  if (patch.transparent !== undefined) next.transparent = patch.transparent;
  if (patch.playback !== undefined) next.playback = patch.playback;
  if (patch.addKeyAtStart !== undefined) next.addKeyAtStart = patch.addKeyAtStart;
  if (patch.loopVisible !== undefined) next.loopVisible = patch.loopVisible;
  if (patch.motionBlur !== undefined) {
    const b = patch.motionBlur;
    next.motionBlur = { on: b.on, shutter: Math.min(720, Math.max(0, Math.round(b.shutter))), samples: Math.min(64, Math.max(2, Math.round(b.samples))) };
  }
  if (patch.guides !== undefined) { const g = tidyGuides(patch.guides); if (g) next.guides = g; else delete next.guides; }
  if (patch.backstage !== undefined) next.backstage =Math.min(1, Math.max(0, patch.backstage));
  // the Timecode is on unless turned off, so only "off" is written
  if (patch.timecode !== undefined) { if (patch.timecode) delete next.timecode; else next.timecode = false; }
  return next;
}

export function fitToContent(movie: Movie): Movie {
  const stop = contentEnd(movie);
  return stop > 0 ? { ...movie, duration: stop } : movie;
}
