// The window's side of the MCP tool transform_content: find a content of the open movie by id (or a name only one
// content has), then set its Move and Scale values (place, scale of each axis, skew, turn) at a movie frame: as Move keys,
// or as its unkeyed transform, with the same rules the Stage's handles and the Properties fields follow.
import type { Engine } from '../engine/engine';
import type { Content } from '../engine/types';
import { allContents, findContent, levelFrameOf } from '../engine/transform';
import { animate, laneOf } from '../engine/keys';
import * as keyOps from '../engine/key-ops';
import * as tops from '../engine/transform-ops';
import { updateAny } from '../engine/group-inner-ops';
import { t } from '../ui/i18n';

type Args = Record<string, unknown>;

export type FoundContent = { c: Content } | { error: string };

export type TransformResult =
  | { ok: true; content: string; id: string; frame: number; mode: 'key' | 'base'; keyed: boolean; values: Record<string, number> }
  | { ok: false; error: string };

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const r1 = (v: number): number => Math.round(v * 10) / 10;
const r2 = (v: number): number => Math.round(v * 100) / 100;
const SKEW_MAX = 85;

/** The content an agent named in the open movie: its id, else a name only one content has (a group's parts included). */
export function findNamed(engine: Engine, key: string): FoundContent {
  const m = engine.movie;
  if (!m) return { error: t('No movie is open in FormMorpheus.') };
  const all = allContents(m).map((x) => x.c);
  const byId = all.find((c) => c.id === key);
  if (byId) return { c: byId };
  const named = all.filter((c) => c.name === key);
  if (named.length === 1) return { c: named[0] };
  if (named.length > 1) return { error: t('More than one content is named {name}. Use its id: {ids}.').replace('{name}', key).replace('{ids}', named.map((c) => c.id).join(', ')) };
  return { error: t('No content in this movie has the id or name {name}. get_movie lists them.').replace('{name}', key) };
}

/** What a content shows at its own local frame, in the units the tool takes: movie pixels, percent and degrees. */
export function shownValues(c: Content, local: number): Record<string, number> {
  const a = animate(c, Math.max(0, Math.min(c.duration - 1, local)));
  return { x: r2(a.x), y: r2(a.y), scale_x: r1(a.scaleX * 100), scale_y: r1(a.scaleY * 100), skew_x: r1(a.skewX ?? 0), skew_y: r1(a.skewY ?? 0), rotation: r1(a.rotation) };
}

/**
 * Sets the values given in `a` (x, y, scale_x and scale_y in percent, skew_x and skew_y and rotation in degrees) on the
 * content `a.content` at movie frame `a.frame` (default the Playhead). mode key writes Move keys there (creating the lane),
 * base sets the unkeyed transform, auto (the default) keys a content that has a Move lane and sets the transform of one
 * that has none. One undo step.
 */
export function transformContent(engine: Engine, a: Args): TransformResult {
  const m = engine.movie;
  if (!m) return { ok: false, error: t('No movie is open in FormMorpheus.') };
  const found = findNamed(engine, typeof a.content === 'string' ? a.content.trim() : '');
  if ('error' in found) return { ok: false, error: found.error };
  const c = found.c;
  const frame = num(a.frame) !== undefined ? Math.max(0, Math.round(num(a.frame) as number)) : engine.frame;
  const local = Math.round(levelFrameOf(m, c, frame)) - c.start;
  const keyed = !!laneOf(c, 'move');
  const mode: 'key' | 'base' = a.mode === 'key' || a.mode === 'base' ? a.mode : keyed ? 'key' : 'base';
  if (mode === 'key' && (local < 0 || local >= c.duration)) {
    return { ok: false, error: t('Frame {f} is outside {name}, which shows from frame {a} to {b}.').replace('{f}', String(frame)).replace('{name}', c.name).replace('{a}', String(frame - local)).replace('{b}', String(frame - local + c.duration)) };
  }
  const skew = (v: unknown): number | undefined => { const n = num(v); return n === undefined ? undefined : Math.max(-SKEW_MAX, Math.min(SKEW_MAX, n)); };
  const x = num(a.x), y = num(a.y), rotation = num(a.rotation), sx = num(a.scale_x), sy = num(a.scale_y), kx = skew(a.skew_x), ky = skew(a.skew_y);
  if ([x, y, rotation, sx, sy, kx, ky].every((v) => v === undefined)) return { ok: false, error: t('Give at least one of x, y, scale_x, scale_y, skew_x, skew_y or rotation.') };
  if (sx === 0 || sy === 0) return { ok: false, error: t('A scale of 0 would hide the content. Use a value above or below 0.') };
  engine.run(t('Transform'), (mv) => updateAny(mv, c.id, (cc) => {
    const stX = cc.transform.stretchX ?? 1, stY = cc.transform.stretchY ?? 1;
    if (mode === 'key') {
      // the keys hold the scale without the stretch, which multiplies them
      const vals: Record<string, number> = {};
      if (x !== undefined) vals.x = x;
      if (y !== undefined) vals.y = y;
      if (rotation !== undefined) vals.rotation = rotation;
      if (sx !== undefined) vals.scaleX = sx / 100 / stX;
      if (sy !== undefined) vals.scaleY = sy / 100 / stY;
      if (kx !== undefined) vals.skewX = kx;
      if (ky !== undefined) vals.skewY = ky;
      return keyOps.setKeys(cc, 'move', local, vals);
    }
    let tr = { ...cc.transform };
    if (x !== undefined) tr.x = x;
    if (y !== undefined) tr.y = y;
    if (rotation !== undefined) tr.rotation = rotation;
    if (kx !== undefined) tr.skewX = kx;
    if (ky !== undefined) tr.skewY = ky;
    if (sx !== undefined || sy !== undefined) {
      // unkeyed: Scale follows X and the stretch carries what Y has of its own, as the Properties fields set it
      const now = animate(cc, Math.max(0, Math.min(cc.duration - 1, local)));
      const nx = sx !== undefined ? sx / 100 : now.scaleX, ny = sy !== undefined ? sy / 100 : now.scaleY;
      tr = tops.withStretch({ ...tr, scale: nx }, 1, ny / nx);
    }
    return { ...cc, transform: tr };
  }));
  const after = engine.movie ? findContent(engine.movie, c.id) : null;
  return { ok: true, content: c.name, id: c.id, frame, mode, keyed: keyed || mode === 'key', values: shownValues(after ?? c, local) };
}
