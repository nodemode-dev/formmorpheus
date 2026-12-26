// Loops on keys: from the key that holds one, the stretch before it plays again until the next key, or for as long as the
// block lasts. The value at any frame is the shared library's (evalChannel reads `loop`); here loops are set, read,
// checked on load and, for files that know plain keys only, written out as keys. Pure; no DOM.
import { evalChannel, loopStart, type KeyLoop } from '@formai/vector/motion/keys';
import type { Content, Key, KeyKind, KeyLane } from './types';

export type { KeyLoop };
export type LoopMode = KeyLoop['mode'];
/** A key by its block, lane and frame; with `channel`, that channel's alone. */
export interface LoopRef { id: string; kind: KeyKind; frame: number; channel?: string }

const MODES: readonly string[] = ['repeat', 'add', 'pingpong'];

/** A loop read from a file, or undefined for anything else. */
export function cleanLoop(v: unknown): KeyLoop | undefined {
  const l = v as Partial<KeyLoop> | null;
  if (!l || typeof l !== 'object' || !MODES.includes(String(l.mode))) return undefined;
  const n = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
  return { mode: l.mode as LoopMode, ...(n(l.from) ? { from: Math.round(l.from) } : n(l.back) && l.back >= 1 ? { back: Math.round(l.back) } : {}) };
}

/** A loop that goes with its key when frames are mapped by `f` (a shift, a stretch). */
export function mappedLoop(k: Pick<Key, 'frame' | 'loop'>, f: (frame: number) => number): KeyLoop | undefined {
  const l = k.loop;
  if (!l) return undefined;
  if (l.from !== undefined) return { ...l, from: f(l.from) };
  return l.back === undefined ? l : { ...l, back: Math.max(1, f(k.frame) - f(k.frame - l.back)) };
}

const withLoop = (k: Key, loop: KeyLoop | null): Key => { const { loop: _was, ...rest } = k; return loop ? { ...rest, loop } : rest; };

/**
 * Sets or takes away the loop of every key of the lane at `frame`. A lane loops as one: a moving channel that ended
 * earlier gets a key there, and one that starts later loops from where the lane starts, so all of them stay in step.
 */
export function setLoop(c: Content, kind: KeyKind, frame: number, loop: KeyLoop | null, channel?: string): Content {
  return {
    ...c,
    keys: c.keys.map((lane): KeyLane => {
      if (lane.kind !== kind) return lane;
      const channels: Record<string, Key[]> = {}, lists = Object.values(lane.channels).filter((l) => l.length > 1), first = Math.min(...lists.map((l) => l[0].frame));
      for (const id in lane.channels) {
        const list = lane.channels[id];
        if (channel && id !== channel) { channels[id] = list; continue; }
        const late = !!loop && !channel && list.length > 1 && list[0].frame > first && loop.back === undefined && loop.from === undefined;
        const own = late ? { ...loop, back: frame - first } : loop;
        const short = !!loop && !channel && list.length > 1 && list[list.length - 1].frame < frame;
        channels[id] = short ? [...list, withLoop({ frame, value: evalChannel(list, frame) ?? list[list.length - 1].value, ease: 'linear' }, own)] : list.map((k) => (k.frame === frame ? withLoop(k, own) : k));
      }
      return { ...lane, channels };
    }),
  };
}

/** Whether any key of the block, or of one lane, loops. */
export const loops = (c: Content, kind?: KeyKind): boolean => c.keys.some((l) => (!kind || l.kind === kind) && Object.values(l.channels).some((list) => list.some((k) => k.loop)));

/** The block, or one lane of it, without any loop. */
export function clearLoops(c: Content, kind?: KeyKind): Content {
  if (!loops(c, kind)) return c;
  return { ...c, keys: c.keys.map((lane) => (kind && lane.kind !== kind ? lane : { ...lane, channels: Object.fromEntries(Object.entries(lane.channels).map(([id, list]) => [id, list.some((k) => k.loop) ? list.map((k) => withLoop(k, null)) : list])) })) };
}

/** The loop at a key of the lane, and the frame it begins at. */
export function loopOf(c: Content, kind: KeyKind, frame: number, channel?: string): { loop: KeyLoop; start: number } | null {
  const lane = c.keys.find((l) => l.kind === kind);
  for (const id in lane?.channels ?? {}) {
    if (channel && id !== channel) continue;
    const list = (lane as KeyLane).channels[id], k = list.find((q) => q.frame === frame);
    if (k?.loop) return { loop: k.loop, start: loopStart(list, k) };
  }
  return null;
}

export interface LoopSpan { start: number; from: number; to: number; mode: LoopMode }

/** Where a lane or one of its channels loops: the frame each loop starts at, its key's, and the frame it lasts to (the next key, or `end`). */
export function loopSpans(lane: KeyLane, end: number, channel?: string): LoopSpan[] {
  const out = new Map<number, LoopSpan>();
  for (const id in lane.channels) {
    if (channel && id !== channel) continue;
    const list = lane.channels[id];
    list.forEach((k, i) => {
      if (!k.loop || loopStart(list, k) >= k.frame) return;
      const to = Math.min(end, list[i + 1]?.frame ?? end);
      if (to > k.frame && !out.has(k.frame)) out.set(k.frame, { start: loopStart(list, k), from: k.frame, to, mode: k.loop.mode });
    });
  }
  return [...out.values()];
}

/** The keys a loop goes on: of each lane among `refs` the last one picked. Where several are picked, the loop is their stretch. */
export function loopTargets(refs: readonly LoopRef[]): Array<LoopRef & { back?: number }> {
  const by = new Map<string, LoopRef[]>();
  for (const r of refs) { const k = `${r.id}|${r.kind}|${r.channel ?? ''}`; by.set(k, [...(by.get(k) ?? []), r]); }
  return [...by.values()].map((list) => {
    const frames = list.map((r) => r.frame), hi = Math.max(...frames), lo = Math.min(...frames);
    return { ...list[0], frame: hi, ...(hi > lo ? { back: hi - lo } : {}) };
  });
}

/** Lanes that can loop: all but Line boil's, whose keys start and stop it. */
export const canLoop = (kind: KeyKind): boolean => !kind.startsWith('lineboil');

/** The last key of every lane of a block, for a loop on a block none of whose keys is picked. */
export function lastKeys(c: Content): LoopRef[] {
  return c.keys.filter((lane) => canLoop(lane.kind)).flatMap((lane) => {
    const n = Math.max(...Object.values(lane.channels).map((l) => l[l.length - 1]?.frame ?? -Infinity));
    return Number.isFinite(n) ? [{ id: c.id, kind: lane.kind, frame: n }] : [];
  });
}

/** The block, or one lane of it, with every loop written out as plain keys up to frame `until`. */
export function bakeLoops(c: Content, until = c.duration, kind?: KeyKind): Content {
  if (!loops(c, kind)) return c;
  return { ...c, keys: c.keys.map((lane) => (kind && lane.kind !== kind ? lane : { ...lane, channels: Object.fromEntries(Object.entries(lane.channels).map(([id, list]) => [id, bakeKeys(list, until)])) })) };
}

type Leave = Pick<Key, 'ease' | 'out' | 'in'>;
const leaveOf = (k: Key): Leave => ({ ease: k.ease, ...(k.out ? { out: k.out } : {}), ...(k.in ? { in: k.in } : {}) });

/** The ease of a span played backward. */
function turned(e: Leave): Leave {
  if (e.ease !== 'custom') return { ease: e.ease === 'in' ? 'out' : e.ease === 'out' ? 'in' : e.ease };
  const o = e.out ?? [1 / 3, 1 / 3], i = e.in ?? [2 / 3, 2 / 3];
  return { ease: 'custom', out: [1 - i[0], 1 - i[1]], in: [1 - o[0], 1 - o[1]] };
}

/** One channel with its loops written out: every pass keyed where the stretch is, with its eases and path handles. */
export function bakeKeys(list: Key[], until: number): Key[] {
  if (!list.some((k) => k.loop)) return list;
  const out: Key[] = [], v = (f: number): number => Math.round((evalChannel(list, f) ?? 0) * 1e4) / 1e4;
  list.forEach((k, i) => {
    const plain = withLoop(k, null), start = loopStart(list, k), next = list[i + 1];
    if (!k.loop || start >= k.frame) { out.push(plain); return; }
    const inside = list.filter((q) => q.frame > start && q.frame <= k.frame), first = list.filter((q) => q.frame <= start).pop();
    const stops: Key[] = [first?.frame === start ? first : { frame: start, value: v(start), ease: !first || first.ease === 'hold' ? 'hold' : 'linear' }, ...inside];
    // an eased span the stretch starts in the middle of has no ease of its own: it is written frame by frame
    const inSpan = !!first && first.frame < start && first.ease !== 'hold' && first.ease !== 'linear';
    const ahead = stops.slice(1).map((to, j) => ({ len: to.frame - stops[j].frame, leave: leaveOf(stops[j]), from: stops[j].sp, to: to.sp, part: inSpan && j === 0 }));
    const behind = [...ahead].reverse().map((p) => ({ len: p.len, leave: turned(p.leave), from: flipped(p.to), to: flipped(p.from), part: p.part }));
    const jumps = k.loop.mode === 'repeat' && Math.abs(v(start) - k.value) > 1e-4;
    let at = k.frame, arrive = k.sp;
    const end = next?.frame ?? until;
    for (let pass = 0; at < end; pass++) {
      const back = k.loop.mode === 'pingpong' && pass % 2 === 0;
      for (const [j, p] of (back ? behind : ahead).entries()) {
        if (at >= end) break;
        const sp = p.from || arrive ? { sp: { ...(p.from ?? arrive), in: arrive?.in ?? [0, 0], out: p.from?.out ?? [0, 0] } as Key['sp'] } : {};
        const { ease: _e, out: _o, in: _i, sp: _s, ...rest } = at === k.frame ? plain : { frame: at, value: v(at), ease: 'linear' as const };
        // the pass starts elsewhere than the last one ended, or a hold runs backward: the value steps on the next frame
        const steps = (jumps && j === 0) || (back && p.leave.ease === 'hold'), cut = !!next && at + p.len >= end;
        const each = cut || p.part || (steps && p.leave.ease !== 'hold' && p.leave.ease !== 'linear'), to = cut ? end : at + p.len;
        out.push({ ...rest, ...sp, ...(steps ? { ease: 'hold' as const } : each ? { ease: 'linear' as const } : p.leave) });
        // frame by frame, also where the next key cuts the span short: then the last frame holds until that key
        if (each) for (let f = at + 1; f < to; f++) out.push({ frame: f, value: v(f), ease: cut && f === end - 1 ? 'hold' : 'linear' });
        else if (steps && p.len > 1) out.push({ frame: at + 1, value: v(at + 1), ...p.leave });
        arrive = p.to;
        at += p.len;
      }
    }
    if (!next) out.push({ frame: at, value: v(at), ease: 'linear', ...(arrive ? { sp: arrive } : {}) });
  });
  return out;
}

const flipped = (sp: Key['sp']): Key['sp'] => (sp ? { ...sp, in: [sp.out[0], sp.out[1]], out: [sp.in[0], sp.in[1]] } : undefined);
