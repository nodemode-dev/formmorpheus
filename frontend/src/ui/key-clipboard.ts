// The clipboard of keys, apart from the one of blocks: Channels, the Sequencer, its lane menus and the Graph all copy to
// it and paste from it. It holds the keys of any number of blocks, on their lanes and on the paths of drawings.
import type { Engine } from '../engine/engine';
import { groupCtx } from '../engine/group-ctx';
import { aimKeys, copyKeyParts, homeOf, landKey, pasteKeyPart, type KeyHome, type KeyPart } from '../engine/key-clip-ops';
import type { KeyClip } from '../engine/key-ops';
import type { KeyRef } from '../engine/key-select-ops';
import { laneFrames } from '../engine/keys';
import type { Content, Movie } from '../engine/types';
import { copyPathParts, pastePointKeys, pathFor, pointMovieFrame, pointRows, type PathPart, type PointKeyRef } from './frames-points';
import { t, tn } from './i18n';
import { tf } from './i18n-fill';
import { toast } from './toast';

/** Keys on lanes and on the paths of drawings. */
export interface Keys { keys: KeyRef[]; points: PointKeyRef[] }

/** Every key of a block, a group's parts included; retiming keys stay, for they would change how long it plays. */
export function keysOf(c: Content): Keys {
  const out: Keys = {
    keys: c.keys.flatMap((l) => (l.kind === 'time' ? [] : laneFrames(l).map((frame) => ({ id: c.id, kind: l.kind, frame })))),
    points: pointRows(c).flatMap((r) => r.keys.map((k) => ({ block: c.id, drawing: r.drawing, path: r.path, frame: k.frame }))),
  };
  if (c.kind === 'group') for (const t of c.tracks) for (const x of t.content) { const inside = keysOf(x); out.keys.push(...inside.keys); out.points.push(...inside.points); }
  return out;
}

const pickOf = (engine: Engine): string => `${engine.selection.content.join()}|${groupCtx.picked ?? ''}`;

interface Plan extends Keys { movie: Movie; on: Set<string>; left: string[]; unfit: boolean }

export class KeyClipboard {
  private parts: KeyPart[] = [];
  private paths: PathPart[] = [];
  /** The blocks on the clipboard of blocks when the keys were copied, and what was picked then. */
  private blocks: unknown = null;
  private pick = '';

  get size(): number { return this.parts.length + this.paths.length; }
  /** Whether the keys came from more than one block. */
  get several(): boolean { return this.homes().length > 1; }

  /** Whether no other block was picked since the copy: a lasso takes keys of blocks that are not picked, and those go back to them. */
  samePick(engine: Engine): boolean { return this.pick === pickOf(engine); }

  /** Whether the keys were copied after the blocks on the other clipboard, so that Ctrl+V means them. */
  latest(engine: Engine): boolean { return this.size > 0 && this.blocks === engine.clipStamp; }

  /** Copies the picked keys of every block and path; false when none of them is there. */
  copy(engine: Engine, refs: readonly KeyRef[], points: readonly PointKeyRef[] = []): boolean {
    const m = engine.movie;
    if (!m) return false;
    const parts = copyKeyParts(m, refs), paths = copyPathParts(m, points);
    if (!parts.length && !paths.length) return false;
    this.keep(engine, parts, paths);
    return true;
  }

  /** Copies keys of one block that a view has gathered itself: a lane, or channels of one. */
  copyClip(engine: Engine, id: string, clip: KeyClip): void {
    const home = engine.movie ? homeOf(engine.movie, id) : null;
    const count = new Set(Object.values(clip.channels).flatMap((list) => list.map((k) => k.frame))).size;
    if (home && count) this.keep(engine, [{ home, at: 0, count, clips: [clip] }], []);
  }

  private keep(engine: Engine, parts: KeyPart[], paths: PathPart[]): void {
    this.parts = parts;
    this.paths = paths;
    this.blocks = engine.clipStamp;
    this.pick = pickOf(engine);
    const n = parts.reduce((sum, p) => sum + p.count, 0) + paths.reduce((sum, p) => sum + p.clips.length, 0), on = this.homes().length;
    toast(on > 1 ? tf('Copied {n} keys from {count} blocks.', { n, count: on }) : tn(n, 'Copied {n} key.', 'Copied {n} keys.'), 'info', { ms: 1600 });
  }

  /** The blocks the keys came from, each once. */
  private homes(): KeyHome[] {
    const out = new Map<string, KeyHome>();
    for (const p of [...this.parts, ...this.paths]) out.set(p.home.id, p.home);
    return [...out.values()];
  }

  /** The movie with the keys in it, the first of them at movie frame `frame`. */
  private plan(m: Movie, to: readonly string[], frame: number, point: PointKeyRef | null): Plan {
    const homes = this.homes(), aim = aimKeys(m, homes, to);
    const first = Math.min(...this.parts.map((p) => p.at), ...this.paths.map((p) => p.at));
    const out: Plan = { movie: m, keys: [], points: [], on: new Set(), left: [], unfit: false };
    const miss = (h: KeyHome): void => { const n = h.path[h.path.length - 1].name; if (!out.left.includes(n)) out.left.push(n); };
    const land = (h: KeyHome, at: number): { id: string; at: number } | null => { const id = aim.get(h.id); return id ? landKey(out.movie, id, frame + at - first) : null; };
    for (const p of this.parts) {
      const at = land(p.home, p.at);
      if (!at) { miss(p.home); continue; }
      const r = pasteKeyPart(out.movie, p, at.id, at.at);
      out.movie = r.movie;
      out.keys.push(...r.refs);
      out.on.add(at.id);
    }
    for (const p of this.paths) {
      // one path's keys go on the path of the picked point key, as one block's go on the picked block
      const at = land(p.home, p.at), chosen = point && this.paths.length === 1 && !this.parts.length ? point : null;
      const path = chosen ?? (at ? pathFor(out.movie, p, at.id) : null);
      if (!path) { if (at) out.unfit = true; else miss(p.home); continue; }
      const ref = { ...path, frame: Math.max(0, frame + p.at - first - (pointMovieFrame(out.movie, { ...path, frame: 0 }) ?? 0)) };
      const next = pastePointKeys(out.movie, ref, p.clips);
      if (!next) { out.unfit = true; continue; }
      out.movie = next;
      out.points.push(...p.clips.map((c) => ({ ...ref, frame: ref.frame + c.at })));
      out.on.add(path.block);
    }
    return out;
  }

  /**
   * Pastes the keys with the first of them at movie frame `frame`, in one undo step. `to` is the picked block or blocks
   * (engine/key-clip-ops.ts says which keys go where), `point` the picked point key. Returns the keys where they are now,
   * for a view to pick them, or null when there was no place for any.
   */
  paste(engine: Engine, to: readonly string[], point: PointKeyRef | null = null, frame = engine.frame): Keys | null {
    const m = engine.movie;
    if (!m || !this.size) return null;
    const plan = this.plan(m, to, frame, point);
    const note = plan.unfit ? t('Copied path keys fit only a path with as many points; copied brush stroke keys fit any brush stroke.')
      : plan.left.length ? tf('The keys of {names} were left out: no block of theirs plays here, or the layer is locked.', { names: plan.left.join(', ') }) : '';
    if (note) toast(note, 'info', { ms: 3200 });
    if (!plan.on.size || !engine.run('Paste Keys', () => plan.movie)) return null;
    if (engine.mode === 'compose' && plan.keys.length) engine.setMode('keyframe');
    if (!note && plan.on.size > 1) toast(tf('Pasted keys on {n} blocks.', { n: plan.on.size }), 'info', { ms: 1600 });
    return { keys: plan.keys, points: plan.points };
  }
}

export const keyClips = new KeyClipboard();
