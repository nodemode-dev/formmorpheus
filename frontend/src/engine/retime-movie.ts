// A new frame rate with "Keep timing": every frame number in the movie is scaled so it stays on its second.
import type { VNode } from '@formai/vector/engine/types';
import { scaleKeyTimes } from './key-ops';
import { content } from './model';
import type { TextAnimSide, TextType } from './text-rich';
import type { Content, FlipbookFrame, KeyLane, Movie, TextStyle, Track } from './types';
import { isAnimated, stretchKeys } from './vector-keys';

type Held = { hold: number };

/** Frames held one after another: the running start is rounded, not each hold, so the row keeps its length. */
function scaleHolds<T extends Held>(frames: T[], ratio: number): T[] {
  let was = 0, at = 0;
  return frames.map((f) => {
    was += Math.max(1, f.hold);
    const hold = Math.max(1, Math.round(was * ratio) - at);
    at += hold;
    return { ...f, hold };
  });
}

function scalePointKeys<N extends VNode>(node: N, ratio: number): N {
  const out: VNode = isAnimated(node) ? stretchKeys(node, (f) => Math.round(f * ratio)) : node;
  return ('children' in out && Array.isArray(out.children) ? { ...out, children: out.children.map((c) => scalePointKeys(c, ratio)) } : out) as N;
}

function scaleText(text: TextStyle, ratio: number): TextStyle {
  const a = text.anim;
  if (!a) return text;
  const at = (f: number): number => Math.round(f * ratio);
  const side = (s: TextAnimSide): TextAnimSide => ({ ...s, dur: Math.max(1, at(s.dur)), stagger: at(s.stagger), offset: at(s.offset) });
  const type = (s: TextType): TextType => ({ ...s, offset: at(s.offset), ...(s.eraseOffset !== undefined ? { eraseOffset: at(s.eraseOffset) } : {}) });
  return { ...text, anim: { ...a, ...(a.in ? { in: side(a.in) } : {}), ...(a.out ? { out: side(a.out) } : {}), ...(a.type ? { type: type(a.type) } : {}) } };
}

/** The movie's fields that count frames, scaled by `ratio`. Library items and character actions are left as they are. */
export function retimedFields(movie: Movie, ratio: number): Partial<Movie> {
  const at = (f: number): number => Math.round(f * ratio);
  // round the end, not the length, so neighbours that touched still touch and never overlap
  const len = (start: number, frames: number): number => Math.max(1, at(start + frames) - at(start));
  const duration = Math.max(1, at(movie.duration));
  const scale = (c: Content): Content => {
    const next = scaleKeyTimes({
      ...c,
      start: at(c.start),
      duration: len(c.start, c.duration),
      offset: at(c.offset),
      tracks: tracks(c.tracks),
      flip: c.flip.map((t) => ({ ...t, frames: scaleHolds<FlipbookFrame>(t.frames, ratio) })),
    }, ratio);
    // a Time Remap key's value is a source frame
    next.keys = next.keys.map((l) => (l.kind === 'time' && l.channels.src ? { ...l, channels: { ...l.channels, src: l.channels.src.map((k) => ({ ...k, value: k.value * ratio })) } } : l));
    // springs move by steps, not by seconds: they keep the steps they had, at another distance
    if (c.rig?.bones.some((b) => b.spring)) next.sway = { ...next.sway, step: (next.sway?.step ?? 1) * ratio };
    if (c.fadeIn) next.fadeIn = at(c.fadeIn);
    if (c.fadeOut) next.fadeOut = at(c.fadeOut);
    if (c.transition) next.transition = { ...c.transition, duration: Math.max(2, at(c.transition.duration)) };
    if (c.symbol) next.symbol = { ...c.symbol, len: Math.max(1, at(c.symbol.len)) };
    if (c.underlay) next.underlay = { ...c.underlay, offset: at(c.underlay.offset) };
    if (c.text) next.text = scaleText(c.text, ratio);
    if (c.vec) next.vec = { ...c.vec, frames: scaleHolds(c.vec.frames, ratio).map((f) => ({ ...f, layers: f.layers.map((l) => scalePointKeys(l, ratio)) })) };
    if (c.character?.acts) {
      next.character = { ...c.character, acts: c.character.acts.map((a) => ({
        ...a,
        from: at(a.from),
        to: Math.max(at(a.from), at(a.to + 1) - 1),
        ...(a.start !== undefined ? { start: at(a.start) } : {}),
        ...(a.said ? { said: a.said.map(([from, to]): [number, number] => [at(from), at(to)]) } : {}),
      })) };
    }
    return next;
  };
  const tracks = (list: Track[]): Track[] => list.map((t) => ({ ...t, content: t.content.map(scale) }));
  const lanes = (keys: KeyLane[]): KeyLane[] => scaleKeyTimes(content('group', 0, duration, { keys }), ratio).keys;
  // two marks that now share a frame: the first stays
  const onePerFrame = <T>(list: T[], frame: (x: T) => number): T[] => list.filter((x, i) => list.findIndex((y) => frame(y) === frame(x)) === i);
  const inside = (f: number): number => Math.min(duration - 1, at(f));
  const out: Partial<Movie> = { tracks: tracks(movie.tracks), duration };
  if (movie.camera) out.camera = { ...movie.camera, keys: lanes(movie.camera.keys), ...(movie.camera.unknownLanes ? { unknownLanes: lanes(movie.camera.unknownLanes) } : {}) };
  if (movie.markers) out.markers = onePerFrame(movie.markers.map((m) => ({ ...m, frame: inside(m.frame) })), (m) => m.frame);
  if (movie.scenes) out.scenes = onePerFrame(movie.scenes.map((s) => ({ ...s, start: inside(s.start) })), (s) => s.start);
  if (movie.loopFrom !== undefined) out.loopFrom = inside(movie.loopFrom);
  if (movie.loopTo !== undefined) out.loopTo = Math.max(inside(movie.loopFrom ?? 0), inside(movie.loopTo + 1) - 1);
  const span = <T extends { start: number; end: number }>(x: T): T => ({ ...x, start: at(x.start), end: Math.max(at(x.start) + 1, at(x.end)) });
  if (movie.sceneFx) out.sceneFx = movie.sceneFx.map(span);
  if (movie.subtitles) out.subtitles = { ...movie.subtitles, cues: movie.subtitles.cues.map(span) };
  if (movie.symbols) {
    out.symbols = movie.symbols.map((s) => ({ ...s, tracks: tracks(s.tracks), duration: Math.max(1, at(s.duration)), ...(s.labels ? { labels: s.labels.map((l) => ({ ...l, frame: at(l.frame) })) } : {}) }));
  }
  if (movie.board) out.board = { ...movie.board, panels: movie.board.panels.map((p) => ({ ...p, frames: Math.max(1, at(p.frames)) })) };
  return out;
}
