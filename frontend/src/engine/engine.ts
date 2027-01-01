import { playSpan, playStep } from '@formai/vector/motion/clock';
import { strayPixels, usedAssetIds } from './asset-gc';
import { Emitter } from './events';
import { History, type RecoveryPoint } from './history';
import { content as makeContent, contentEnd, defaultName, end, flipTrack, locate, newMovie, type NewMovieOptions } from './model';
import * as ops from './ops';
import * as groupInner from './group-inner-ops';
import { findGroup } from './group-inner-ops';
import { findDeep } from './character-ops';
import { lockedAt } from './lock-ops';
import { localFrame } from './span';
import { firstSpan } from './frame-ops';
import { groupCtx } from './group-ctx';
import type { Asset, Content, ContentKind, Mode, Movie, Selection } from './types';
import { HIGHLIGHTS } from './types';

export interface Notice { text: string; kind: 'info' | 'error'; /** Values for the {name} placeholders in `text`, filled in by the UI after it translates the whole sentence. */ vars?: Record<string, string | number> }
export interface EngineJob { id: number; name: string; done: number; total: number; cancelled?: boolean }

export interface EngineEvents {
  movie: Movie;
  selection: Selection;
  time: number;
  mode: Mode;
  history: void;
  playing: boolean;
  /** Playback jumped (loop back to the start, or a ping pong turn): sound restarts from here. */
  wrap: { frame: number; direction: 1 | -1 };
  projects: void;
  notice: Notice;
  progress: void;
  saved: void;
}

export interface Ticker {
  now(): number;
  request(fn: () => void): number;
  cancel(id: number): void;
}

const defaultTicker: Ticker = {
  now: () => performance.now(),
  request: (fn) => setTimeout(fn, 16) as unknown as number,
  cancel: (id) => clearTimeout(id),
};

type OpResult = Movie | { movie: Movie; select?: string[] };

export class Engine extends Emitter<EngineEvents> {
  movie: Movie | null = null;
  readonly history = new History();
  readonly assets = new Map<string, Blob>();
  selection: Selection = { content: [], track: null };
  frame = 0;
  mode: Mode = 'compose';
  /** New blocks start with a short span (10, 5 or 1 frames) instead of running to the movie's end: the Frames interface. */
  finiteSpans = false;
  /** While set, a new block takes a layer of its own above the active one, even where it would fit on that one. */
  ownLayer = false;
  playing = false;
  libraryName: string | null = null;
  modified = false;
  revision = 0;
  jobs: EngineJob[] = [];
  private clipboard: Content[] = Engine.loadClip();
  /** The layer each copied block came from, beside `clipboard`. */
  private clipRows = Engine.loadClip('fm.clipboard.rows.v1') as unknown as ops.ClipRow[];
  /** The group and layer a part was cut from, for a paste that follows with nothing else picked since. */
  private cutHome: { selection: Selection; group: string; track: string } | null = null;
  private readonly clipAssets = new Map<string, { asset: Asset; blob: Blob }>();
  private static readonly CLIP_KEY = 'fm.clipboard.v1';

  /** The copied blocks of the last session, so a reload keeps the clipboard (blocks only: pictures and sounds come back by their ids when the same movie opens). */
  private static loadClip(key = 'fm.clipboard.v1'): Content[] {
    try {
      const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
      const v = raw ? (JSON.parse(raw) as unknown) : null;
      return Array.isArray(v) ? (v as Content[]) : [];
    } catch { return []; }
  }

  private saveClip(): void {
    try {
      const raw = JSON.stringify(this.clipboard);
      if (raw.length < 2_000_000) localStorage.setItem(Engine.CLIP_KEY, raw); else localStorage.removeItem(Engine.CLIP_KEY);
      localStorage.setItem('fm.clipboard.rows.v1', JSON.stringify(this.clipRows));
    } catch { /* storage blocked or full: the clipboard still works this session */ }
  }
  private ticker: Ticker = defaultTicker;
  private tick = 0;
  private playFrom = 0;
  private playStart = 0;
  private direction: 1 | -1 = 1;
  private nextJob = 1;
  private region: (() => { from: number; to: number } | null) | null = null;

  get projects(): readonly Movie[] {
    return this.movie ? [this.movie] : [];
  }

  setTicker(t: Ticker): void {
    this.ticker = t;
  }

  newDocument(width: number, height: number, name: string, fps: number, flipbook: boolean): void {
    this.open(newMovie({ width, height, name, fps, flipbook }), null);
  }

  create(opts: NewMovieOptions): void {
    this.open(newMovie(opts), null);
  }

  open(movie: Movie, libraryName: string | null, assets?: Map<string, Blob>, past: { label: string; movie: Movie }[] = [], recovery: RecoveryPoint[] = []): void {
    this.stop();
    this.movie = movie;
    this.libraryName = libraryName;
    this.assets.clear();
    if (assets) for (const [k, v] of assets) this.assets.set(k, v);
    this.history.clear();
    this.history.past = past;
    this.history.recovery = recovery;
    this.selection = { content: [], track: movie.tracks[0]?.id ?? null };
    this.frame = 0;
    this.mode = 'compose';
    this.modified = false;
    this.revision++;
    this.emit('projects', undefined);
    this.emit('movie', movie);
    this.emit('selection', this.selection);
    this.emit('time', this.frame);
    this.emit('mode', this.mode);
    this.emit('history', undefined);
  }

  close(): void {
    this.stop();
    this.movie = null;
    this.libraryName = null;
    this.assets.clear();
    this.history.clear();
    this.selection = { content: [], track: null };
    this.modified = false;
    this.emit('projects', undefined);
  }

  nameMovie(name: string): void {
    const m = this.movie;
    if (!m || m.name === name) return;
    this.movie = { ...m, name };
    this.emit('movie', this.movie);
  }

  markSaved(name: string): void {
    this.libraryName = name;
    this.modified = false;
    this.emit('saved', undefined);
    this.emit('projects', undefined);
  }

  notice(text: string, kind: Notice['kind'] = 'info', vars?: Notice['vars']): void {
    this.emit('notice', vars ? { text, kind, vars } : { text, kind });
  }

  /** Runs after every change made through `run`, inside the same undo step: answers the movie as it should be kept. */
  private readonly commitHooks: Array<(before: Movie, next: Movie) => Movie> = [];

  addCommitHook(fn: (before: Movie, next: Movie) => Movie): void {
    this.commitHooks.push(fn);
  }

  run(label: string, fn: (m: Movie) => OpResult, merge: string | null = null): boolean {
    const before = this.movie;
    if (!before) return false;
    let result: OpResult;
    let next: Movie;
    try {
      result = fn(before);
      next = 'movie' in result && !('tracks' in result) ? result.movie : (result as Movie);
      for (const hook of this.commitHooks) if (next !== before) next = hook(before, next);
    } catch (e) {
      if (e instanceof ops.OpError) { this.notice(e.message, 'error'); return false; }
      throw e;
    }
    const select = 'select' in result ? result.select : undefined;
    if (next === before) return false;
    this.history.record(before, label, merge);
    this.apply(next);
    if (select) this.select(select);
    else this.pruneSelection();
    return true;
  }

  /** Like `run`, for a change made before the newest `count` steps: it goes below them in the history. */
  runUnder(count: number, label: string, fn: (m: Movie) => Movie): boolean {
    const before = this.movie, n = Math.min(count, this.history.past.length);
    if (!before || n < 1) return this.run(label, fn);
    const make = (m: Movie): Movie => { const next = fn(m); return next === m ? m : this.commitHooks.reduce((x, hook) => hook(m, x), next); };
    const next = make(before);
    if (next === before) return false;
    this.history.recordUnder(n, label, make);
    this.apply(next);
    this.pruneSelection();
    return true;
  }

  /** A change of view state only (a lane opened or closed): shown at once, saved with the movie, never an undo step. */
  view(fn: (m: Movie) => Movie): boolean {
    const before = this.movie;
    if (!before) return false;
    let next: Movie;
    try { next = fn(before); } catch (e) {
      if (e instanceof ops.OpError) { this.notice(e.message, 'error'); return false; }
      throw e;
    }
    if (next === before) return false;
    this.apply(next);
    return true;
  }

  endGesture(): void {
    this.history.endGesture();
  }

  private apply(next: Movie): void {
    this.movie = next;
    this.modified = true;
    this.revision++;
    if (this.frame >= next.duration) this.seek(next.duration - 1);
    this.emit('movie', next);
    this.emit('history', undefined);
    this.emit('projects', undefined);
  }

  undo(quiet = false): void {
    if (!this.movie) return;
    const step = this.history.undo(this.movie);
    if (!step) return;
    this.restoreBlobs(step.movie);
    this.apply(step.movie);
    this.pruneSelection();
    if (!quiet) this.notice(`Undo ${step.label}`);
  }

  redo(quiet = false): void {
    if (!this.movie) return;
    const step = this.history.redo(this.movie);
    if (!step) return;
    this.restoreBlobs(step.movie);
    this.apply(step.movie);
    this.pruneSelection();
    if (!quiet) this.notice(`Redo ${step.label}`);
  }

  restoreRecovery(id: string): void {
    const point = this.history.recovery.find((r) => r.id === id);
    if (!point || !this.movie) return;
    this.history.record(this.movie, 'Restore Recovery Point', null);
    this.apply(point.movie);
    this.pruneSelection();
  }

  private strays = new Set<string>();

  /**
   * Lets go of picture blobs no state (movie, undo, redo, recovery points, clipboard) uses. A blob must be unused on two
   * calls in a row, so one a paint save has just written and not yet linked into the movie is never taken.
   */
  collectAssets(): number {
    const m = this.movie;
    if (!m) { this.strays.clear(); return 0; }
    const all = [...this.history.past, ...this.history.future, ...this.history.recovery].map((s) => s.movie);
    const now = strayPixels(m, all, this.clipboard);
    const drop = now.filter((id) => this.strays.has(id));
    this.strays = new Set(now);
    for (const id of drop) this.assets.delete(id);
    let n = drop.length;
    if (this.pasteBlobs.size) {
      const recorded = new Set<string>();
      for (const s of [m, ...all]) for (const id of Object.keys(s.assets)) recorded.add(id);
      for (const id of [...this.pasteBlobs]) {
        if (recorded.has(id)) continue;
        this.pasteBlobs.delete(id);
        if (this.assets.delete(id)) n++;
      }
    }
    return n;
  }

  setUndoDepth(depth: number, recentPercent = this.history.recentPercent): void {
    this.history.recentPercent = Math.max(10, Math.min(100, Math.round(recentPercent)));
    this.history.setDepth(depth);
    this.emit('history', undefined);
  }

  select(ids: string[], track: string | null = null): void {
    const m = this.movie;
    // one content inside a group: its outermost group is selected and the content picked in it (groupCtx.picked)
    const outer = m && ids.length === 1 && !locate(m, ids[0]) ? groupInner.outerGroup(m.tracks, ids[0]) : null;
    const was = groupCtx.picked;
    if (outer) { groupCtx.picked = ids[0]; ids = [outer.id]; }
    else if (was && !(m && ids.length === 1 && groupInner.outerGroup(m.tracks, was)?.id === ids[0])) groupCtx.picked = null;
    // many ids (select all) are checked against one pass over the movie, not one search per id
    let valid: string[] = [];
    if (m && ids.length > 8) {
      const have = new Set<string>();
      const walk = (ts: typeof m.tracks): void => { for (const t of ts) for (const c of t.content) have.add(c.id); };
      walk(m.tracks);
      valid = ids.filter((id) => have.has(id));
    } else if (m) valid = ids.filter((id) => !!locate(m, id));
    const t = track ?? (valid.length && m ? locate(m, valid[valid.length - 1])?.track.id ?? null : this.selection.track);
    const same = valid.length === this.selection.content.length && valid.every((id, i) => id === this.selection.content[i]) && t === this.selection.track && groupCtx.picked === was;
    if (same) return;
    this.selection = { content: valid, track: t };
    this.emit('selection', this.selection);
  }

  /**
   * Selects exactly what was clicked: a click on a group means the group itself, so a part picked inside it is let go
   * (select keeps that part when the group is selected on its behalf).
   */
  selectOwn(ids: string[], track: string | null = null): void {
    const m = this.movie;
    const top = !!m && ids.length === 1 && !!locate(m, ids[0]);
    if (top && groupCtx.picked) {
      groupCtx.picked = null;
      this.selection = { content: ids, track: track ?? locate(m, ids[0])?.track.id ?? this.selection.track };
      this.emit('selection', this.selection);
      return;
    }
    this.select(ids, track);
  }

  /** Picks a content inside the selected group (null: none), or leaves it; tells the views like a selection change. */
  pick(id: string | null): void {
    if (groupCtx.picked === id) return;
    groupCtx.picked = id;
    this.emit('selection', this.selection);
  }

  toggleSelect(id: string): void {
    const has = this.selection.content.includes(id);
    this.select(has ? this.selection.content.filter((x) => x !== id) : [...this.selection.content, id]);
  }

  private pruneSelection(): void {
    const m = this.movie;
    if (!m) return;
    let keep = this.selection.content;
    if (keep.length > 8) {
      const have = new Set<string>();
      for (const t of m.tracks) for (const c of t.content) have.add(c.id);
      keep = keep.filter((id) => have.has(id));
    } else keep = keep.filter((id) => !!locate(m, id));
    if (groupCtx.picked && !groupInner.outerGroup(m.tracks, groupCtx.picked)) groupCtx.picked = null;
    const track = this.selection.track && m.tracks.some((t) => t.id === this.selection.track) ? this.selection.track : m.tracks[0]?.id ?? null;
    if (keep.length !== this.selection.content.length || track !== this.selection.track) {
      this.selection = { content: keep, track };
      this.emit('selection', this.selection);
    }
  }

  get selected(): Content[] {
    const m = this.movie;
    if (!m) return [];
    return this.selection.content.map((id) => locate(m, id)?.content).filter((c): c is Content => !!c);
  }

  seek(frame: number): void {
    const m = this.movie;
    if (!m) return;
    const f = Math.max(0, Math.min(Math.max(0, m.duration - 1), Math.round(frame)));
    if (f === this.frame) return;
    this.frame = f;
    this.emit('time', f);
  }

  setMode(mode: Mode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.emit('mode', mode);
  }

  /** The Timeline lends its visible frames; playback loops inside them while the movie asks for it. */
  setRegion(fn: (() => { from: number; to: number } | null) | null): void {
    this.region = fn;
  }

  /** First and last frame playback runs between: the visible region when the movie loops it, else the whole movie. */
  playSpan(): { lo: number; last: number } {
    const m = this.movie;
    const loop = m && m.loopFrom !== undefined && m.loopTo !== undefined ? { from: m.loopFrom, to: m.loopTo } : null;
    return playSpan(m?.duration ?? 1, loop, m?.loopVisible ? this.region?.() ?? null : null);
  }

  play(): void {
    const m = this.movie;
    if (!m || this.playing) return;
    const span = this.playSpan();
    if ((m.loopVisible || m.loopFrom !== undefined) && (this.frame < span.lo || this.frame > span.last)) this.seek(span.lo);
    else if (m.playback === 'oneshot' && this.frame >= span.last) this.seek(span.lo);
    this.playing = true;
    this.direction = 1;
    this.playFrom = this.frame;
    this.playStart = this.ticker.now();
    this.emit('playing', true);
    this.loop();
  }

  stop(): void {
    if (!this.playing) return;
    this.playing = false;
    this.ticker.cancel(this.tick);
    this.tick = 0;
    this.reportDrops();
    this.emit('playing', false);
  }

  togglePlay(): void {
    if (this.playing) this.stop();
    else this.play();
  }

  private loop(): void {
    const m = this.movie;
    if (!m || !this.playing) return;
    const elapsed = ((this.ticker.now() - this.playStart) / 1000) * m.fps;
    const step = playStep({ from: this.playFrom, direction: this.direction }, elapsed, this.playSpan(), m.playback), f = step.frame;
    if (step.done) { this.seek(f); this.stop(); return; }
    if (step.restart) {
      this.playFrom = step.restart.from;
      this.direction = step.restart.direction;
      this.playStart = this.ticker.now();
      this.lastLoopFrame = -1;
      this.emit('wrap', { frame: f, direction: this.direction });
    }
    const jump = Math.abs(f - this.lastLoopFrame) - 1;
    if (this.lastLoopFrame >= 0 && jump > 0 && jump < 30) this.skipped += jump;
    this.shown++;
    this.lastLoopFrame = f;
    this.seek(f);
    this.tick = this.ticker.request(() => this.loop());
  }

  private lastLoopFrame = -1;
  private skipped = 0;
  private shown = 0;

  /** Playback is clock-driven, so a heavy movie drops frames; say so once a run, after it stops. */
  private reportDrops(): void {
    const total = this.skipped + this.shown;
    if (total >= 24 && this.skipped / total > 0.2) {
      this.notice(`Playback skipped ${Math.round((this.skipped / total) * 100)} percent of the frames: this movie is heavy for the Stage. Hide tracks, shrink the movie size, or turn on the GPU in Preferences.`);
    }
    this.skipped = 0;
    this.shown = 0;
    this.lastLoopFrame = -1;
  }

  step(delta: number): void {
    this.stop();
    this.seek(this.frame + delta);
  }

  addAsset(asset: Asset, blob: Blob): void {
    this.assets.set(asset.id, blob);
    this.run(`Add ${asset.name}`, (m) => ({ ...m, assets: { ...m.assets, [asset.id]: asset } }));
  }

  insert(kind: ContentKind, extra: Partial<Content> = {}, at: number = this.frame): string | null {
    const m = this.movie;
    if (!m) return null;
    const start = Math.max(0, Math.min(at, m.duration - 1));
    const trackAt = this.selection.track ? Math.max(0, m.tracks.findIndex((t) => t.id === this.selection.track)) : 0;
    // a new Flipbook runs two seconds (less where the movie ends) and takes the next of the seven highlight colors, so lanes read at a glance;
    // with finite spans (the Frames interface) a new block runs 10, 5 or 1 frames, as the room on its layer allows
    const finite = this.finiteSpans && kind !== 'audio' && kind !== 'video';
    const length = finite ? firstSpan(m, this.ownLayer ? undefined : m.tracks[trackAt], start)
      : kind === 'flipbook' ? Math.max(1, Math.min(m.duration - start, Math.round(m.fps) * 2)) : Math.max(1, m.duration - start);
    const flip = kind === 'flipbook' && !extra.flip ? [flipTrack('Track 1', length)] : undefined;
    const palette = HIGHLIGHTS.filter((h) => h !== 'none');
    const tint = kind === 'flipbook' ? { highlight: palette[m.tracks.reduce((n, t) => n + t.content.filter((c) => c.kind === 'flipbook').length, 0) % palette.length] } : {};
    const item = makeContent(kind, start, extra.duration ?? length, { name: extra.name ?? defaultName(kind), ...(flip ? { flip } : {}), ...tint, ...extra });
    // an open group being worked in takes the new block on its own tracks, in the group's frames
    const gid = groupCtx.target();
    const grp = gid ? findGroup(m.tracks, gid) : null;
    if (grp) {
      const local = Math.max(grp.offset, Math.min(grp.offset + grp.duration - 1, at - grp.start + grp.offset));
      const inGroup: Content = { ...item, start: local, duration: Math.max(1, Math.min(item.duration, grp.offset + grp.duration - local)) };
      const ok2 = this.run(`Add ${item.name}`, (mv) => ({ movie: groupInner.placeInGroup(mv, grp.id, inGroup, 0), select: [grp.id] }));
      if (ok2) groupCtx.picked = inGroup.id;
      return ok2 ? inGroup.id : null;
    }
    const ok = this.run(`Add ${item.name}`, (mv) => {
      // an empty picked layer takes the new block; in the Frames interface any picked layer does when it fits there
      const onto = !this.ownLayer && (finite || !mv.tracks[trackAt]?.content.length && !mv.tracks[trackAt]?.locked) ? this.selection.track ?? null : null;
      const placed = ops.placeContent(mv, onto, item, trackAt);
      return { movie: placed.movie, select: [item.id] };
    });
    return ok ? item.id : null;
  }

  /** What Cut, Copy, Duplicate and Delete act on: the part picked inside a group, else every picked block. */
  editIds(): string[] {
    const m = this.movie, part = groupCtx.picked;
    return m && part && findDeep(m, part)?.groups.length ? [part] : this.selection.content.slice();
  }

  /** Whether any of what Cut and Delete would take away is locked. */
  get editLocked(): boolean {
    const m = this.movie;
    return !!m && this.editIds().some((id) => lockedAt(m, id));
  }

  /** Runs `fn` where the picked part lives (its group's own layers), or on the movie; refuses what is locked. */
  private editPicked(label: string, ids: string[], fn: (m: Movie) => OpResult): boolean {
    return this.run(label, (m) => {
      if (ids.some((id) => lockedAt(m, id))) throw new ops.OpError('Track is locked');
      return ids.length === 1 && !locate(m, ids[0]) ? groupInner.withinOwner(m, ids[0], (mm) => { const r = fn(mm); return 'tracks' in r ? r : r.movie; }) : fn(m);
    });
  }

  deletePicked(ids = this.editIds(), label = 'Delete Content'): boolean {
    return !!ids.length && this.editPicked(label, ids, (m) => ops.deleteContent(m, ids));
  }

  /** Copies of what is picked, at the same times on new layers above theirs; the copies are picked. */
  duplicatePicked(ids = this.editIds()): boolean {
    if (!ids.length) return false;
    let made: string[] = [];
    const part = !!this.movie && ids.length === 1 && !locate(this.movie, ids[0]);
    return this.run('Duplicate', (m) => {
      // a locked layer is not touched by a duplicate above it; a part's copy goes inside the group, which is
      if (part && lockedAt(m, ids[0])) throw new ops.OpError('Track is locked');
      const movie = groupInner.withinOwner(m, ids[0], (mm) => { const r = ops.duplicateContents(mm, ids); made = r.copies; return r.movie; });
      return { movie, select: made };
    });
  }

  copy(cut = false, ids = this.editIds()): void {
    const at = this.movie, found = at ? ids.map((id) => findDeep(at, id)).filter((f) => f !== null) : [];
    const items = found.map((f) => f.content);
    if (!items.length) return;
    this.clipboard = JSON.parse(JSON.stringify(items)) as Content[];
    this.clipRows = found.map((f) => ({ track: f.track.id, row: (f.groups[f.groups.length - 1] ?? at)?.tracks.indexOf(f.track) ?? 0 }));
    this.cutHome = null;
    // the blocks' pictures and sounds ride along in memory, so a paste into another movie of this session brings them over
    this.clipAssets.clear();
    const m = this.movie;
    if (m) for (const id of usedAssetIds([], this.clipboard)) {
      const a = m.assets[id];
      const blob = this.assets.get(id);
      if (a && blob) this.clipAssets.set(id, { asset: a, blob });
    }
    this.saveClip();
    const owner = found[0].groups[found[0].groups.length - 1];
    if (cut && this.deletePicked(items.map((c) => c.id), 'Cut') && owner) this.cutHome = { selection: this.selection, group: owner.id, track: found[0].track.id };
  }

  /** Where a paste goes: the layer of the part picked (or just cut) inside a group, else the active layer. */
  private pasteSpot(inside: boolean): { group: Content | null; track: string | null; locked: boolean } {
    const m = this.movie, track = this.selection.track;
    if (m && inside) {
      const part = groupCtx.picked ? findDeep(m, groupCtx.picked) : null, cut = this.cutHome;
      const group = part?.groups.length ? part.groups[part.groups.length - 1] : cut && cut.selection === this.selection ? findGroup(m.tracks, cut.group) : null;
      const tid = part?.groups.length ? part.track.id : cut?.track ?? null;
      if (group) return { group, track: tid, locked: lockedAt(m, group.id) || !!group.tracks.find((t) => t.id === tid)?.locked };
    }
    return { group: null, track, locked: !!m?.tracks.find((t) => t.id === track)?.locked };
  }

  get pasteLocked(): boolean { return this.pasteSpot(true).locked; }

  /** Pastes at the Playhead; with `inside` false always on the movie's own layers, whatever part is picked. */
  paste(inside = true): void {
    if (!this.clipboard.length) return;
    const spot = this.pasteSpot(inside);
    // blocks from another movie bring their pictures and sounds from the in-memory clipboard; after a reload those are gone, so such blocks are left out and the count is said
    const have = this.movie?.assets ?? {};
    const here = (c: Content): boolean => [...usedAssetIds([], [c])].every((id) => have[id] || this.clipAssets.has(id));
    const items = this.clipboard.filter(here);
    const rows = this.clipRows.length === this.clipboard.length ? this.clipRows.filter((_, i) => here(this.clipboard[i])) : undefined;
    const left = this.clipboard.length - items.length;
    if (left > 0) this.notice(left === 1 ? 'One block was left out: its picture or sound is not in this movie.' : '{count} blocks were left out: their pictures or sounds are not in this movie.', 'error', { count: left });
    if (!items.length) return;
    const need = [...usedAssetIds([], items)].filter((id) => !have[id]);
    // blobs go in before the run (the views read them as the movie changes) and come out again if the paste is refused
    const added: string[] = [];
    for (const id of need) { const e = this.clipAssets.get(id); if (e && !this.assets.has(id)) { this.assets.set(id, e.blob); added.push(id); } }
    const ok = this.run('Paste', (m) => {
      const add: Record<string, Asset> = {};
      for (const id of need) { const e = this.clipAssets.get(id); if (e) add[id] = e.asset; }
      const base = need.length ? { ...m, assets: { ...m.assets, ...add } } : m;
      const g = spot.group;
      if (g) {
        if (spot.locked) throw new ops.OpError('Track is locked');
        // the Playhead in the group's own frames, inside the part of them that shows
        const f = localFrame(m, g.id, this.frame) - g.start + g.offset;
        let ids: string[] = [];
        const movie = groupInner.viaGroupId(base, g.id, (mm) => { const r = ops.pasteContent(mm, items, Math.max(g.offset, Math.min(g.offset + g.duration - 1, f)), spot.track, rows); ids = r.ids; return r.movie; });
        // one part is picked at a time inside a group
        return { movie, select: ids.slice(-1) };
      }
      const r = ops.pasteContent(base, items, this.frame, spot.track, rows);
      return { movie: r.movie, select: r.ids };
    });
    if (ok) for (const id of added) this.pasteBlobs.add(id);
    else for (const id of added) this.assets.delete(id);
  }

  /** Blobs a paste brought over from the clipboard; let go of once no state (movie, undo, redo, recovery) records them. */
  private readonly pasteBlobs = new Set<string>();

  /** Undo or redo across a paste: a blob let go of earlier comes back from the clipboard so the state shows its picture or sound. */
  private restoreBlobs(m: Movie): void {
    for (const id of Object.keys(m.assets)) {
      if (this.assets.has(id)) continue;
      const e = this.clipAssets.get(id);
      if (e) { this.assets.set(id, e.blob); this.pasteBlobs.add(id); }
    }
  }

  get hasClipboard(): boolean {
    return this.clipboard.length > 0;
  }
  /** Another value after every copy of blocks, to tell whether something else was copied later. */
  get clipStamp(): unknown { return this.clipboard; }

  contentEnd(): number {
    return this.movie ? contentEnd(this.movie) : 0;
  }

  startJob(name: string, total: number): EngineJob {
    const job: EngineJob = { id: this.nextJob++, name, done: 0, total };
    this.jobs = [...this.jobs, job];
    this.emit('progress', undefined);
    return job;
  }

  stepJob(job: EngineJob, done: number): void {
    job.done = done;
    this.emit('progress', undefined);
  }

  endJob(job: EngineJob): void {
    this.jobs = this.jobs.filter((j) => j !== job);
    this.emit('progress', undefined);
  }

  cancelJob(id: number): boolean {
    const job = this.jobs.find((j) => j.id === id);
    if (!job) return false;
    job.cancelled = true;
    this.emit('progress', undefined);
    return true;
  }

  isOver(c: Content): boolean {
    return this.frame >= c.start && this.frame < end(c);
  }
}
