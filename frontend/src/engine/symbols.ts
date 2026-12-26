// Symbols: a reusable piece of animation kept once in the movie, shown by any number of instances. An instance is a
// Group that carries its own copy of the symbol's tracks, so drawing, playing and editing it use the group machinery
// unchanged; `syncSymbols`, run on every change, carries an edit made inside one instance to the symbol and to every
// other instance. Ids inside an instance are the symbol's ids behind the instance's own id and a tilde.
import { content as makeContent, end, identity, uid } from './model';
import { OpError, groupContent, placeContent } from './ops';
import { timeKeys } from './retime';
import type { ButtonAction, Content, FrameLabel, Movie, SymbolDef, SymbolPlay, SymbolType, Track } from './types';

const SEP = '~';

export const SYMBOL_TYPES: SymbolType[] = ['graphic', 'clip', 'button'];
export const SYMBOL_TYPE_NAMES: Record<SymbolType, string> = { graphic: 'Graphic', clip: 'Movie Clip', button: 'Button' };
export const BUTTON_LABELS = ['Up', 'Over', 'Down', 'Hit'];

/** The play a new instance of a symbol of this type gets: a Movie Clip runs its frames over and over, a Button shows its Up frame. */
export const playFor = (type: SymbolType): SymbolPlay => (type === 'button' ? 'single' : 'loop');

export const symbolsOf = (m: Movie): SymbolDef[] => m.symbols ?? [];
export const symbolById = (m: Movie, id: string): SymbolDef | null => symbolsOf(m).find((s) => s.id === id) ?? null;

function walk(tracks: Track[], fn: (c: Content, depth: number) => void, depth = 0): void {
  for (const tr of tracks) for (const c of tr.content) { fn(c, depth); if (c.tracks.length) walk(c.tracks, fn, depth + 1); }
}

/** `fn` answers a replacement for a content (its subtree is then not entered) or null to go on inside it. Unchanged
 *  tracks keep their identity, so a change touches only the path to what changed. */
function mapTracks(tracks: Track[], fn: (c: Content) => Content | null): Track[] {
  let changed = false;
  const out = tracks.map((tr) => {
    let touched = false;
    const items = tr.content.map((c) => {
      const r = fn(c);
      if (r) { if (r !== c) touched = true; return r; }
      if (!c.tracks.length) return c;
      const inner = mapTracks(c.tracks, fn);
      if (inner === c.tracks) return c;
      touched = true;
      return { ...c, tracks: inner };
    });
    if (!touched) return tr;
    changed = true;
    return { ...tr, content: items };
  });
  return changed ? out : tracks;
}

/** Every id of the tracks' contents and tracks, and the links between them (a parent, a character's parts), through `map`. */
function remap(tracks: Track[], map: (id: string) => string): Track[] {
  const own = new Set<string>();
  walk(tracks, (c) => own.add(c.id));
  const to = (id: string): string => (own.has(id) ? map(id) : id);
  const one = (c: Content): Content => {
    const out: Content = { ...c, id: map(c.id), tracks: c.tracks.length ? remap(c.tracks, map) : c.tracks };
    if (c.parent) out.parent = to(c.parent);
    if (c.character) {
      const parts: Record<string, string> = {};
      for (const [name, id] of Object.entries(c.character.parts)) parts[name] = to(id);
      out.character = { ...c.character, parts, ...(c.character.mouth ? { mouth: to(c.character.mouth) } : {}) };
    }
    return out;
  };
  return tracks.map((tr) => ({ ...tr, id: map(tr.id), content: tr.content.map(one) }));
}

const prefix = (inst: string): string => inst + SEP;
/** An instance's inner tracks as the symbol keeps them. */
export const toTemplate = (tracks: Track[], inst: string): Track[] => remap(tracks, (id) => (id.startsWith(prefix(inst)) ? id.slice(prefix(inst).length) : id));
/** The symbol's tracks as instance `inst` holds them. */
export const fromTemplate = (tracks: Track[], inst: string): Track[] => remap(tracks, (id) => prefix(inst) + id);

/** Frames of a symbol's timeline: the end of its last block. */
export function spanOf(tracks: Track[]): number {
  let last = 1;
  for (const tr of tracks) for (const c of tr.content) last = Math.max(last, end(c));
  return last;
}

/** Whether `tracks` hold an instance of symbol `sid`, themselves or through the symbols they place. */
function holds(defs: SymbolDef[], sid: string, tracks: Track[], seen = new Set<string>()): boolean {
  let found = false;
  walk(tracks, (c) => {
    if (found || !c.symbol) return;
    if (c.symbol.id === sid) { found = true; return; }
    if (seen.has(c.symbol.id)) return;
    seen.add(c.symbol.id);
    const d = defs.find((x) => x.id === c.symbol?.id);
    if (d && holds(defs, sid, d.tracks, seen)) found = true;
  });
  return found;
}

/** The instances of a symbol placed in the movie, nested ones included. */
export function instancesOf(m: Movie, sid: string): Content[] {
  const out: Content[] = [];
  walk(m.tracks, (c) => { if (c.symbol?.id === sid) out.push(c); });
  return out;
}

/** Symbols no instance uses, in the movie or inside another symbol. */
export function unusedSymbols(m: Movie): string[] {
  const used = new Set<string>();
  walk(m.tracks, (c) => { if (c.symbol) used.add(c.symbol.id); });
  for (const s of symbolsOf(m)) walk(s.tracks, (c) => { if (c.symbol) used.add(c.symbol.id); });
  return symbolsOf(m).filter((s) => !used.has(s.id)).map((s) => s.id);
}

export function freeSymbolName(m: Movie, base: string): string {
  const taken = new Set(symbolsOf(m).map((s) => s.name.toLowerCase()));
  const clean = base.trim().slice(0, 80) || 'Symbol';
  if (!taken.has(clean.toLowerCase())) return clean;
  for (let n = 2; ; n++) if (!taken.has(`${clean} ${n}`.toLowerCase())) return `${clean} ${n}`;
}

/** The symbol `def` written into the movie: every instance of it shows its tracks again, `keep` (the instance it came from) excepted. */
function writeDef(m: Movie, def: SymbolDef, keep: string | null): Movie {
  const fn = (x: Content): Content | null => {
    if (x.symbol?.id !== def.id) return null;
    const symbol = x.symbol.len === def.duration ? x.symbol : { ...x.symbol, len: def.duration };
    if (x.id === keep) return symbol === x.symbol ? x : { ...x, symbol };
    return { ...x, symbol, tracks: fromTemplate(def.tracks, x.id) };
  };
  const symbols = symbolsOf(m).map((s) => {
    if (s.id === def.id) return def;
    const tracks = mapTracks(s.tracks, fn);
    return tracks === s.tracks ? s : { ...s, tracks };
  });
  return { ...m, tracks: mapTracks(m.tracks, fn), symbols };
}

function findIn(tracks: Track[], id: string): Content | null {
  let hit: Content | null = null;
  walk(tracks, (c) => { if (!hit && c.id === id) hit = c; });
  return hit;
}

/** Same fields, `skip` aside, by identity: an edit inside a group copies every group around it without changing them. */
function sameExcept(x: object, y: object, skip: string): boolean {
  const kx = Object.keys(x), ky = Object.keys(y);
  if (kx.length !== ky.length) return false;
  for (const k of kx) if (k !== skip && (x as Record<string, unknown>)[k] !== (y as Record<string, unknown>)[k]) return false;
  return true;
}

function sameTracks(a: Track[], b: Track[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i], y = b[i];
    if (x === y) continue;
    if (!sameExcept(x, y, 'content') || x.content.length !== y.content.length) return false;
    for (let j = 0; j < x.content.length; j++) {
      const p = x.content[j], q = y.content[j];
      if (p !== q && !(sameExcept(p, q, 'tracks') && sameTracks(p.tracks, q.tracks))) return false;
    }
  }
  return true;
}

/** Instances whose inner tracks a change really changed, innermost first; only the subtrees the change touched are visited. */
function editedInstances(a: Track[], b: Track[], depth: number, out: { c: Content; depth: number }[]): void {
  if (a === b) return;
  const prev = new Map<string, Content>();
  for (const tr of a) for (const c of tr.content) prev.set(c.id, c);
  for (const tr of b) for (const c of tr.content) {
    const p = prev.get(c.id);
    if (!p || p === c || sameTracks(p.tracks, c.tracks)) continue;
    if (c.symbol && p.symbol?.id === c.symbol.id) out.push({ c, depth });
    editedInstances(p.tracks, c.tracks, depth + 1, out);
  }
}

/** Run on every change of the movie: an edit made inside an instance becomes the symbol's, and reaches every other
 *  instance in the same undo step. A symbol that would hold itself is refused. */
export function syncSymbols(before: Movie, next: Movie): Movie {
  if (!next.symbols?.length) return next;
  const edited: { c: Content; depth: number }[] = [];
  editedInstances(before.tracks, next.tracks, 0, edited);
  if (!edited.length) return next;
  edited.sort((x, y) => y.depth - x.depth);
  let m = next;
  const done = new Set<string>();
  for (const { c } of edited) {
    const sid = c.symbol?.id;
    if (!sid || done.has(sid)) continue;
    done.add(sid);
    const def = symbolById(m, sid);
    if (!def) continue;
    const cur = findIn(m.tracks, c.id) ?? c;
    const tracks = toTemplate(cur.tracks, cur.id);
    if (holds(symbolsOf(m), sid, tracks)) throw new OpError('A symbol cannot hold an instance of itself.');
    m = writeDef(m, { ...def, tracks, duration: spanOf(tracks) }, cur.id);
  }
  return m;
}

/** Changes one content wherever it sits, nested ones included. */
function updateDeep(m: Movie, id: string, fn: (c: Content) => Content): Movie {
  let hit = false;
  const tracks = mapTracks(m.tracks, (c) => { if (c.id !== id) return null; hit = true; return fn(c); });
  if (!hit) throw new OpError('That content no longer exists.');
  return { ...m, tracks };
}

/** The picked blocks as a new symbol, and they become its first instance. A single plain group is converted as it is;
 *  anything else is grouped first. */
export function convertToSymbol(m: Movie, ids: string[], name: string, type: SymbolType): { movie: Movie; id: string; symbol: string } {
  if (!ids.length) throw new OpError('Select content to make a symbol of.');
  let movie = m;
  let gid = ids[0];
  const one = ids.length === 1 ? findIn(m.tracks, ids[0]) : null;
  if (!(one && one.kind === 'group' && !one.symbol && !one.character)) {
    if (one?.symbol) throw new OpError('This is already an instance of a symbol.');
    if (one?.character) throw new OpError('A character cannot become a symbol.');
    const r = groupContent(m, ids);
    movie = r.movie;
    gid = r.group;
  }
  const g = findIn(movie.tracks, gid);
  if (!g) throw new OpError('That content no longer exists.');
  const sid = uid('s');
  // a group grown to the left waits before its first frame; a symbol loops, so the wait goes into its own timeline
  const wait = type === 'button' || timeKeys(g) ? 0 : Math.max(0, Math.ceil(-g.offset));
  const inner = wait ? g.tracks.map((tr) => ({ ...tr, content: tr.content.map((c) => ({ ...c, start: c.start + wait })) })) : g.tracks;
  const tracks = toTemplate(inner, g.id);
  const span = spanOf(tracks);
  const duration = type === 'button' ? Math.max(4, span) : span;
  const labels: FrameLabel[] | undefined = type === 'button' ? BUTTON_LABELS.map((n, i) => ({ frame: i, name: n })) : undefined;
  const title = freeSymbolName(movie, name);
  const def: SymbolDef = { id: sid, name: title, type, tracks, duration, ...(labels ? { labels } : {}) };
  movie = { ...movie, symbols: [...symbolsOf(movie), def] };
  movie = updateDeep(movie, gid, (c) => ({ ...c, name: title, offset: type === 'button' ? 0 : c.offset + wait, tracks: inner, symbol: { id: sid, play: playFor(type), len: duration } }));
  return { movie, id: gid, symbol: sid };
}

/** A new instance of the symbol at movie frame `frame` on a new top track, centred at `at` (an offset from the movie's centre). */
export function placeSymbol(m: Movie, sid: string, frame: number, at: { x: number; y: number } | null): { movie: Movie; id: string } {
  const def = symbolById(m, sid);
  if (!def) throw new OpError('That symbol is no longer in this movie.');
  const start = Math.max(0, Math.min(m.duration - 1, Math.round(frame)));
  const id = uid('c');
  const base = makeContent('group', start, Math.max(1, Math.min(def.duration, m.duration - start)), { name: def.name });
  const c: Content = {
    ...base, id, tracks: fromTemplate(def.tracks, id),
    symbol: { id: sid, play: playFor(def.type), len: def.duration },
    transform: { ...identity(), ...(at ? { x: Math.round(at.x), y: Math.round(at.y) } : {}) },
  };
  return { movie: placeContent(m, null, c, 0).movie, id };
}

/** The instance becomes a plain group: its blocks stay, the link to the symbol goes. */
export function breakApart(m: Movie, id: string): Movie {
  return updateDeep(m, id, (c) => {
    if (!c.symbol) throw new OpError('This is not an instance of a symbol.');
    const { symbol: _s, ...rest } = c;
    return rest;
  });
}

export function setInstancePlay(m: Movie, id: string, play: SymbolPlay, first?: number): Movie {
  return updateDeep(m, id, (c) => {
    if (!c.symbol) return c;
    const offset = first === undefined ? c.offset : Math.max(0, Math.min(c.symbol.len - 1, Math.round(first)));
    return { ...c, offset, symbol: { ...c.symbol, play } };
  });
}

/** What a click on a Button instance does in the HTML export; null goes back to play or pause. */
export function setButtonAction(m: Movie, id: string, action: ButtonAction | null): Movie {
  return updateDeep(m, id, (c) => {
    const { onClick: _o, ...rest } = c;
    return action && action.kind !== 'play' ? { ...rest, onClick: action } : rest;
  });
}

function patchDef(m: Movie, sid: string, fn: (s: SymbolDef) => SymbolDef): Movie {
  const s = symbolById(m, sid);
  if (!s) throw new OpError('That symbol is no longer in this movie.');
  return { ...m, symbols: symbolsOf(m).map((x) => (x.id === sid ? fn(x) : x)) };
}

/** A new type for the symbol; its instances take that type's play. A Button gains the Up, Over, Down and Hit labels it lacks. */
export function setSymbolType(m: Movie, sid: string, type: SymbolType): Movie {
  let out = patchDef(m, sid, (s) => {
    if (type !== 'button') return { ...s, type };
    const have = new Set((s.labels ?? []).map((l) => l.frame));
    const labels = [...(s.labels ?? []), ...BUTTON_LABELS.map((n, i) => ({ frame: i, name: n })).filter((l) => !have.has(l.frame))].sort((a, b) => a.frame - b.frame);
    return { ...s, type, labels, duration: Math.max(4, s.duration) };
  });
  const def = symbolById(out, sid) as SymbolDef;
  const fn = (x: Content): Content | null => (x.symbol?.id === sid ? { ...x, symbol: { ...x.symbol, play: playFor(type), len: def.duration }, ...(type === 'button' ? { offset: 0 } : {}) } : null);
  out = { ...out, tracks: mapTracks(out.tracks, fn), symbols: symbolsOf(out).map((s) => (s.id === sid ? s : { ...s, tracks: mapTracks(s.tracks, fn) })) };
  return out;
}

export function renameSymbol(m: Movie, sid: string, name: string): Movie {
  const clean = name.trim().slice(0, 80);
  if (!clean) return m;
  return patchDef(m, sid, (s) => ({ ...s, name: clean }));
}

export function setLabels(m: Movie, sid: string, labels: FrameLabel[]): Movie {
  const tidy = labels.filter((l) => l.name.trim()).map((l) => ({ frame: Math.max(0, Math.round(l.frame)), name: l.name.trim().slice(0, 40) })).sort((a, b) => a.frame - b.frame);
  return patchDef(m, sid, (s) => {
    const { labels: _l, ...rest } = s;
    return tidy.length ? { ...rest, labels: tidy } : rest;
  });
}

/** A second symbol with the same tracks, named after the first. */
export function duplicateSymbol(m: Movie, sid: string, copyName: (name: string) => string): { movie: Movie; symbol: string } {
  const s = symbolById(m, sid);
  if (!s) throw new OpError('That symbol is no longer in this movie.');
  const id = uid('s');
  const copy: SymbolDef = { ...s, id, name: freeSymbolName(m, copyName(s.name)) };
  return { movie: { ...m, symbols: [...symbolsOf(m), copy] }, symbol: id };
}

/** Removes symbols no instance uses; a symbol still in use is refused. */
export function deleteSymbols(m: Movie, sids: string[]): Movie {
  const free = new Set(unusedSymbols(m));
  if (sids.some((id) => !free.has(id))) throw new OpError('A symbol in use cannot be deleted. Break apart or delete its instances first.');
  const kept = symbolsOf(m).filter((s) => !sids.includes(s.id));
  const { symbols: _s, ...rest } = m;
  return kept.length ? { ...rest, symbols: kept } : rest;
}

/** Symbols brought in from a file: one that clashes with a symbol of the movie gets a new id (its instances inside the
 *  others follow) and a free name. Answers the ids they have in the movie. */
export function addSymbols(m: Movie, defs: SymbolDef[]): { movie: Movie; ids: string[] } {
  const taken = new Set(symbolsOf(m).map((s) => s.id));
  const ids = new Map<string, string>();
  for (const d of defs) ids.set(d.id, taken.has(d.id) ? uid('s') : d.id);
  const relink = (tracks: Track[]): Track[] => mapTracks(tracks, (c) => {
    if (!c.symbol || ids.get(c.symbol.id) === c.symbol.id || !ids.has(c.symbol.id)) return null;
    return { ...c, symbol: { ...c.symbol, id: ids.get(c.symbol.id) as string }, tracks: relink(c.tracks) };
  });
  let movie = m;
  const out: string[] = [];
  for (const d of defs) {
    const id = ids.get(d.id) as string;
    movie = { ...movie, symbols: [...symbolsOf(movie), { ...d, id, name: freeSymbolName(movie, d.name), tracks: relink(d.tracks) }] };
    out.push(id);
  }
  return { movie, ids: out };
}

/** The symbol and every symbol it places, nested ones included, for a file of its own. */
export function symbolClosure(m: Movie, sid: string): SymbolDef[] {
  const out: SymbolDef[] = [];
  const seen = new Set<string>();
  const add = (id: string): void => {
    if (seen.has(id)) return;
    seen.add(id);
    const d = symbolById(m, id);
    if (!d) return;
    out.push(d);
    walk(d.tracks, (c) => { if (c.symbol) add(c.symbol.id); });
  };
  add(sid);
  return out;
}

/** The label at or before a symbol frame, for showing where an instance is. */
export function labelAt(def: SymbolDef, frame: number): string | null {
  let hit: string | null = null;
  for (const l of def.labels ?? []) if (l.frame <= frame) hit = l.name;
  return hit;
}
