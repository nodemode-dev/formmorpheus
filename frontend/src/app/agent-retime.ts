// The window's side of the MCP tool retime_keys: spread or squeeze one content's keys in time about its first or last
// key, as an Alt-drag of picked keys does in Channels and the Sequencer (stretchKeys in engine/key-select-ops).
import type { Engine } from '../engine/engine';
import { updateAny } from '../engine/group-inner-ops';
import { keyBounds, keyZero, stretchKeys, type KeyRef } from '../engine/key-select-ops';
import { laneFrames } from '../engine/keys';
import { findContent } from '../engine/transform';
import { t } from '../ui/i18n';
import { findNamed } from './agent-transform';

type Args = Record<string, unknown>;

export type RetimeResult =
  | { ok: true; content: string; id: string; keys: number; was: [number, number]; now: [number, number] }
  | { ok: false; error: string };

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/**
 * Retimes the keys of `a.content` (one lane with `a.lane`, else every lane but time; only those from `a.from` to `a.to`,
 * frames counted from the content's start) to `a.percent` of their span or to `a.length` frames, holding the first key
 * (`a.keep` start) or the last (end). Spans are reported in frames counted from the content's start. One undo step.
 */
export function retimeKeys(engine: Engine, a: Args): RetimeResult {
  const m = engine.movie;
  if (!m) return { ok: false, error: t('No movie is open in FormMorpheus.') };
  const found = findNamed(engine, typeof a.content === 'string' ? a.content.trim() : '');
  if ('error' in found) return { ok: false, error: found.error };
  const c = found.c;
  const lane = typeof a.lane === 'string' && a.lane ? a.lane : null;
  const lo = num(a.from) ?? -Infinity, hi = num(a.to) ?? Infinity;
  const refs: KeyRef[] = [];
  for (const l of c.keys) {
    if (lane ? l.kind !== lane : l.kind === 'time') continue;
    for (const f of laneFrames(l)) if (f >= lo && f <= hi) refs.push({ id: c.id, kind: l.kind, frame: f });
  }
  const b = keyBounds(m, refs);
  if (!b || b.hi === b.lo) return { ok: false, error: t('{name} has no two keys on different frames there to retime.').replace('{name}', c.name) };
  const z = keyZero(m, c);
  const pct = num(a.percent), len = num(a.length);
  const ratio = len !== undefined ? (Math.round(len) - 1) / (b.hi - b.lo) : pct !== undefined ? pct / 100 : 0;
  if (!(ratio > 0)) return { ok: false, error: t('Give percent above 0, or length of 2 frames or more.') };
  const res = stretchKeys(m, refs, a.keep === 'end' ? b.hi : b.lo, ratio);
  if (!res) return { ok: false, error: t('That would put two keys on one frame or a key outside {name}. Use a smaller change.').replace('{name}', c.name) };
  const out = res;
  engine.run('Stretch Keys', (mv) => { const cc = findContent(out.movie, c.id); return cc ? updateAny(mv, c.id, () => cc) : mv; });
  const nb = keyBounds(out.movie, out.refs) ?? b;
  return { ok: true, content: c.name, id: c.id, keys: refs.length, was: [b.lo - z, b.hi - z], now: [nb.lo - z, nb.hi - z] };
}
