// The story board (#44 part 4): panels kept in the movie, each a sketch, a note, dialogue and a length. Make Scenes
// lays them out on the timeline as scenes, with each sketch as a Vector drawing on one Board track, so the board
// plays and exports as an animatic. Pure; the Board interface (ui/board-view.ts) draws and edits it.
import { content as makeContent, identity, track as makeTrack, uid } from './model';
import { OpError } from './ops';
import type { Board, BoardCam, BoardCut, BoardPanel, BoardSound, Content, Movie, SceneMark, Track, Transition } from './types';
import type { LayerNode, VNode } from '@formai/vector/engine/types';
import { ellipsePath, linePath, nearestOnPath, polygonPath, rectPath, rotateAbout, starPath, transformPath } from '@formai/vector/engine/geometry';
import type { PathData } from '@formai/vector/engine/types';
import { vstrokeOf } from '@formai/vector/extras/vbrush/node';
import { emptyDrawing, freshIds, newVectorDoc, type VecDrawing } from './vector-doc';

export const BOARD_CUTS: readonly (BoardCut | 'cut')[] = ['cut', 'dissolve', 'wipe'];
export const BOARD_CAMS = ['pan', 'zoomIn', 'zoomOut', 'truck', 'shake', 'frame'] as const;

export const boardOf = (m: Movie): Board => m.board ?? { panels: [] };

export function newPanel(fps: number): BoardPanel {
  return { id: uid('bp'), sketch: emptyDrawing(1), note: '', dialogue: '', frames: Math.max(1, Math.round(fps * 2)) };
}

function withPanels(m: Movie, panels: BoardPanel[]): Movie {
  return { ...m, board: { ...boardOf(m), panels } };
}

/** A new panel after `after` (null: at the end). */
export function addPanel(m: Movie, after: string | null): { movie: Movie; id: string } {
  const list = boardOf(m).panels;
  const p = newPanel(m.fps);
  const at = after ? list.findIndex((x) => x.id === after) + 1 : list.length;
  const panels = list.slice();
  panels.splice(at <= 0 ? list.length : at, 0, p);
  return { movie: withPanels(m, panels), id: p.id };
}

export function removePanel(m: Movie, id: string): Movie {
  return withPanels(m, boardOf(m).panels.filter((p) => p.id !== id));
}

/** One place earlier (-1) or later (+1). */
export function movePanel(m: Movie, id: string, by: -1 | 1): Movie {
  const panels = boardOf(m).panels.slice();
  const i = panels.findIndex((p) => p.id === id), j = i + by;
  if (i < 0 || j < 0 || j >= panels.length) return m;
  [panels[i], panels[j]] = [panels[j], panels[i]];
  return withPanels(m, panels);
}

export function patchPanel(m: Movie, id: string, fn: (p: BoardPanel) => BoardPanel): Movie {
  let hit = false;
  const panels = boardOf(m).panels.map((p) => { if (p.id !== id) return p; hit = true; return fn(p); });
  if (!hit) throw new OpError('That panel is no longer on the board.');
  return withPanels(m, panels);
}

/** A sketch's items: everything on its first layer, in drawing order. */
export const sketchItems = (sk: VecDrawing): VNode[] => (sk.layers[0]?.children ?? []).filter((n) => n.kind !== 'layer');

function withItems(sk: VecDrawing, items: VNode[]): VecDrawing {
  const [first, ...rest] = sk.layers;
  const keep = (first?.children ?? []).filter((n): n is LayerNode => n.kind === 'layer');
  return { ...sk, layers: [{ ...(first ?? emptyDrawing(1).layers[0]), children: [...items, ...keep] }, ...rest] };
}

/** A brush stroke, or a shape (line, rectangle, ellipse, polygon or star) as an editable path, on top of a panel's sketch. */
export const addSketchItem = (m: Movie, id: string, n: VNode): Movie => patchPanel(m, id, (p) => ({ ...p, sketch: withItems(p.sketch, [...sketchItems(p.sketch), n]) }));

/** The last stroke or shape drawn on a panel taken out. */
export const undoSketchStroke = (m: Movie, id: string): Movie => patchPanel(m, id, (p) => ({ ...p, sketch: withItems(p.sketch, sketchItems(p.sketch).slice(0, -1)) }));
export const clearSketch = (m: Movie, id: string): Movie => patchPanel(m, id, (p) => ({ ...p, sketch: withItems(p.sketch, []) }));

export type SketchShape = 'rect' | 'ellipse' | 'polygon' | 'star' | 'line';

/**
 * The shape for a drag from `a` to `b` on a sketch: a box for the rectangle and ellipse (Shift: square or circle, Alt:
 * from the centre), a centre and radius for the polygon and star (Shift: upright, else its first point toward the
 * pointer), two ends for the line (Shift: 45 degree steps).
 */
export function sketchShape(kind: SketchShape, a: [number, number], b: [number, number], shift: boolean, alt: boolean, o: { sides?: number; points?: number; inner?: number } = {}): PathData {
  let dx = b[0] - a[0], dy = b[1] - a[1];
  if (kind === 'line') {
    if (shift) { const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4), len = Math.hypot(dx, dy); dx = Math.cos(ang) * len; dy = Math.sin(ang) * len; }
    return linePath(a[0], a[1], a[0] + dx, a[1] + dy);
  }
  if (kind === 'polygon' || kind === 'star') {
    const r = Math.hypot(dx, dy);
    const d = kind === 'polygon' ? polygonPath(a[0], a[1], r, o.sides ?? 6) : starPath(a[0], a[1], r, r * (o.inner ?? 0.5), o.points ?? 5);
    return !shift && r > 1e-6 ? transformPath(d, rotateAbout(((Math.atan2(dy, dx) + Math.PI / 2) * 180) / Math.PI, a[0], a[1])) : d;
  }
  if (shift) { const m = Math.max(Math.abs(dx), Math.abs(dy)); dx = Math.sign(dx || 1) * m; dy = Math.sign(dy || 1) * m; }
  const x = alt ? a[0] - dx : a[0], y = alt ? a[1] - dy : a[1], w = alt ? dx * 2 : dx, h = alt ? dy * 2 : dy;
  return kind === 'rect' ? rectPath(Math.min(x, x + w), Math.min(y, y + h), Math.abs(w), Math.abs(h)) : ellipsePath(Math.min(x, x + w), Math.min(y, y + h), Math.abs(w), Math.abs(h));
}

/** Copies of panels `ids`, each right after its own: the sketch, picture, sound, note, dialogue, length, way in and camera
 *  directions, with new ids throughout. A copy is not linked to a scene; Make Scenes gives it one. */
export function duplicatePanels(m: Movie, ids: readonly string[]): { movie: Movie; ids: string[] } {
  const want = new Set(ids);
  const out: BoardPanel[] = [];
  const made: string[] = [];
  for (const p of boardOf(m).panels) {
    out.push(p);
    if (!want.has(p.id)) continue;
    const { scene: _s, ...rest } = p;
    const sk = p.sketch;
    const copy: BoardPanel = {
      ...rest,
      id: uid('bp'),
      sketch: freshIds({ ...newVectorDoc(), frames: [sk] }).frames[0],
      ...(p.sound ? { sound: { ...p.sound } } : {}),
      ...(p.camera ? { camera: p.camera.map((c) => ({ ...c, id: uid('bc') })) } : {}),
    };
    out.push(copy);
    made.push(copy.id);
  }
  if (!made.length) throw new OpError('That panel is no longer on the board.');
  return { movie: withPanels(m, out), ids: made };
}

/** Panels `ids` taken off the board. */
export function removePanels(m: Movie, ids: readonly string[]): Movie {
  const gone = new Set(ids);
  return withPanels(m, boardOf(m).panels.filter((p) => !gone.has(p.id)));
}

/** Where each panel starts, in movie frames, and the board's whole length. */
export function panelStarts(b: Board): { starts: number[]; total: number } {
  const starts: number[] = [];
  let at = 0;
  for (const p of b.panels) { starts.push(at); at += Math.max(1, p.frames); }
  return { starts, total: at };
}

/** A panel's name for its scene and block: the first line of its note, else "Panel n". */
export function panelTitle(p: BoardPanel, n: number, fallback: (n: number) => string): string {
  const line = p.note.split('\n')[0].trim().slice(0, 60);
  return line || fallback(n);
}

/** Frames a dissolve or wipe into `next` takes: half a second, never longer than either panel, at least 2. */
export function cutFrames(prev: BoardPanel, next: BoardPanel, fps: number): number {
  return Math.max(2, Math.min(Math.round(fps / 2), Math.max(1, prev.frames), Math.max(1, next.frames)));
}

/** What the animatic shows at board frame `f`: panel `a`, or `a` going into `b` by `mix` (0 to 1) through `kind`.
 *  A dissolve or wipe is centred on the cut, as transitions on the timeline are. Null past the end. */
export function animaticAt(b: Board, f: number, fps: number): { a: number; b: number; mix: number; kind: BoardCut | null } | null {
  const { starts, total } = panelStarts(b);
  if (f < 0 || f >= total) return null;
  let i = starts.length - 1;
  while (i > 0 && starts[i] > f) i--;
  const ps = b.panels;
  const into = (k: number): { a: number; b: number; mix: number; kind: BoardCut | null } | null => {
    const kind = ps[k]?.cut;
    if (k <= 0 || k >= ps.length || !kind) return null;
    const d = cutFrames(ps[k - 1], ps[k], fps), from = starts[k] - d / 2;
    return f >= from && f < from + d ? { a: k - 1, b: k, mix: (f - from) / d, kind } : null;
  };
  return into(i) ?? into(i + 1) ?? { a: i, b: i, mix: 0, kind: null };
}

/** The frames of the scene linked to a panel: from its start to the next scene's, or the movie's end. */
export function sceneSpan(m: Movie, p: BoardPanel): [number, number] | null {
  const list = (m.scenes ?? []).slice().sort((a, c) => a.start - c.start);
  const i = list.findIndex((s) => s.id === p.scene);
  if (i < 0) return null;
  return [list[i].start, i + 1 < list.length ? list[i + 1].start : m.duration];
}

/** One place in the list for a panel (a drag on the board timeline). */
export function placePanel(m: Movie, id: string, to: number): Movie {
  const panels = boardOf(m).panels.slice();
  const i = panels.findIndex((p) => p.id === id);
  if (i < 0) throw new OpError('That panel is no longer on the board.');
  const [p] = panels.splice(i, 1);
  panels.splice(Math.max(0, Math.min(panels.length, to)), 0, p);
  return withPanels(m, panels);
}

export const setPanelFrames = (m: Movie, id: string, frames: number): Movie => patchPanel(m, id, (p) => ({ ...p, frames: Math.max(1, Math.round(frames)) }));

export function setPanelImage(m: Movie, id: string, asset: string | null): Movie {
  return patchPanel(m, id, (p) => { const { image: _i, ...rest } = p; return asset ? { ...rest, image: asset } : rest; });
}

export function setPanelSound(m: Movie, id: string, sound: BoardSound | null): Movie {
  return patchPanel(m, id, (p) => { const { sound: _s, ...rest } = p; return sound ? { ...rest, sound: cleanSound(sound) } : rest; });
}

export function setPanelCut(m: Movie, id: string, cut: BoardCut | null): Movie {
  return patchPanel(m, id, (p) => { const { cut: _c, ...rest } = p; return cut ? { ...rest, cut } : rest; });
}

export function setBoardSound(m: Movie, sound: BoardSound | null): Movie {
  const { sound: _s, ...rest } = boardOf(m);
  return { ...m, board: sound ? { ...rest, sound: cleanSound(sound) } : rest };
}

/** Shows a panel under the Stage while drawing (never in an export), or none. */
export function setBoardRef(m: Movie, panel: string | null, opacity = 0.4): Movie {
  const { ref: _r, ...rest } = boardOf(m);
  if (panel && !rest.panels.some((p) => p.id === panel)) throw new OpError('That panel is no longer on the board.');
  return { ...m, board: panel ? { ...rest, ref: { panel, opacity: Math.max(0.05, Math.min(1, opacity)) } } : rest };
}

const cleanSound = (s: BoardSound): BoardSound => ({ asset: s.asset, trim: Math.max(0, Number.isFinite(s.trim) ? s.trim : 0), volume: Math.max(0, Math.min(1, Number.isFinite(s.volume) ? s.volume : 1)) });

export const addCam = (m: Movie, id: string, cam: Omit<BoardCam, 'id'>): Movie => patchPanel(m, id, (p) => ({ ...p, camera: [...(p.camera ?? []), { ...cam, id: uid('bc') }] }));
export const undoCam = (m: Movie, id: string): Movie => patchPanel(m, id, (p) => { const list = (p.camera ?? []).slice(0, -1); const { camera: _c, ...rest } = p; return list.length ? { ...rest, camera: list } : rest; });
export const clearCams = (m: Movie, id: string): Movie => patchPanel(m, id, (p) => { const { camera: _c, ...rest } = p; return rest; });

/** Strokes of a panel's sketch that pass within `r` movie pixels of (x, y) are taken out; null when none is near. */
export function eraseSketch(m: Movie, id: string, x: number, y: number, r: number): Movie | null {
  const p = boardOf(m).panels.find((q) => q.id === id);
  if (!p) return null;
  const near = (n: VNode): boolean => {
    const s = vstrokeOf(n);
    if (s) {
      const rr = (r + s.size / 2) ** 2;
      for (let i = 0; i + 2 < s.pts.length; i += 3) if ((s.pts[i] - x) ** 2 + (s.pts[i + 1] - y) ** 2 <= rr) return true;
      return false;
    }
    // a shape goes when the eraser touches its outline
    if (n.kind !== 'path') return false;
    const w = n.ap.items.find((i) => i.kind === 'stroke');
    return (nearestOnPath(n.d, { x, y })?.d ?? Infinity) <= r + (w && w.kind === 'stroke' ? w.width : 4) / 2;
  };
  const items = sketchItems(p.sketch), kept = items.filter((n) => !near(n));
  if (kept.length === items.length) return null;
  return patchPanel(m, id, (q) => ({ ...q, sketch: withItems(q.sketch, kept) }));
}

/** One new panel per picture, after `after`, each with the picture under an empty sketch. */
export function panelsFromImages(m: Movie, after: string | null, assets: string[]): { movie: Movie; ids: string[] } {
  const list = boardOf(m).panels.slice();
  let at = after ? list.findIndex((x) => x.id === after) + 1 : list.length;
  if (at <= 0) at = list.length;
  const made = assets.map((a) => ({ ...newPanel(m.fps), image: a }));
  list.splice(at, 0, ...made);
  return { movie: withPanels(m, list), ids: made.map((p) => p.id) };
}

/** Assets the board points at, so a picture or a sound it holds is never let go. */
export function boardAssets(m: Movie): string[] {
  const b = boardOf(m);
  const out: string[] = [];
  for (const p of b.panels) { if (p.image) out.push(p.image); if (p.sound) out.push(p.sound.asset); }
  if (b.sound) out.push(b.sound.asset);
  return out;
}

function transitionFor(p: BoardPanel, prev: BoardPanel | undefined, fps: number): Transition | undefined {
  if (!prev || !p.cut) return undefined;
  const duration = cutFrames(prev, p, fps);
  return { kind: p.cut === 'wipe' ? 'wipe' : 'crossfade', duration };
}

export interface BoardTrackNames { sketch: string; pictures: string; sound: string; music: string }

/** The board as scenes on the timeline: each panel a scene, its sketch a Vector drawing on the Board track, its picture
 *  under it on a picture track, its sound and the board's sound on sound tracks, with the panels' dissolves and wipes. The
 *  tracks written last time are replaced; the scenes linked to panels are updated in place, the ones made for panels since
 *  deleted are removed, and every other scene is kept. The movie is made long enough to hold the board. */
export function makeScenes(m: Movie, fallback: (n: number) => string, trackName: string | BoardTrackNames): { movie: Movie; count: number } {
  const b = boardOf(m);
  if (!b.panels.length) throw new OpError('Add panels to the board first.');
  const names: BoardTrackNames = typeof trackName === 'string' ? { sketch: trackName, pictures: `${trackName} Pictures`, sound: `${trackName} Sound`, music: `${trackName} Music` } : trackName;
  const { starts, total } = panelStarts(b);
  const scenesNow = m.scenes ?? [];
  const linked = new Set(b.panels.map((p) => p.scene).filter((s): s is string => !!s && scenesNow.some((x) => x.id === s)));
  const made = new Set(b.made ?? (b.track ? scenesNow.map((s) => s.id) : []));
  const panels: BoardPanel[] = b.panels.map((p) => (p.scene && linked.has(p.scene) ? p : { ...p, scene: uid('sc') }));
  const ours: SceneMark[] = panels.map((p, i) => ({ id: p.scene as string, name: panelTitle(p, i + 1, fallback), start: starts[i] }));
  const ownIds = new Set(ours.map((s) => s.id));
  const others = scenesNow.filter((s) => !ownIds.has(s.id) && !made.has(s.id));
  const scenes = [...others, ...ours].sort((a, c) => a.start - c.start);
  const len = (p: BoardPanel): number => Math.max(1, p.frames);
  const sketches: Content[] = panels.map((p, i) => {
    const tr = transitionFor(p, panels[i - 1], m.fps);
    return makeContent('vector', starts[i], len(p), {
      name: panelTitle(p, i + 1, fallback),
      vec: { ...newVectorDoc(), frames: [{ ...p.sketch, id: uid('vf'), hold: len(p) }] },
      ...(tr ? { transition: tr } : {}),
    });
  });
  const tracks: Track[] = [makeTrack(names.sketch, sketches)];
  const fit = (asset: string): Content['transform'] => {
    const a = m.assets[asset];
    return { ...identity(), scale: a && a.width && a.height ? Math.min(m.width / a.width, m.height / a.height) : 1 };
  };
  const pictures: Content[] = [];
  panels.forEach((p, i) => {
    if (!p.image || !m.assets[p.image]) return;
    const prev = panels[i - 1];
    const tr = prev?.image && m.assets[prev.image] ? transitionFor(p, prev, m.fps) : undefined;
    pictures.push(makeContent('image', starts[i], len(p), { name: m.assets[p.image].name, asset: p.image, transform: fit(p.image), ...(tr ? { transition: tr } : {}) }));
  });
  if (pictures.length) tracks.push(makeTrack(names.pictures, pictures));
  const soundBlock = (s: BoardSound, start: number, room: number): Content | null => {
    const a = m.assets[s.asset];
    if (!a || a.kind !== 'audio') return null;
    const offset = Math.round(s.trim * m.fps);
    const left = Math.max(0, Math.round((a.seconds ?? a.frames / Math.max(1, m.fps)) * m.fps) - offset);
    const duration = Math.min(room, left);
    return duration >= 1 ? makeContent('audio', start, duration, { name: a.name, asset: s.asset, offset, volume: s.volume }) : null;
  };
  const sounds = panels.map((p, i) => (p.sound ? soundBlock(p.sound, starts[i], len(p)) : null)).filter((c): c is Content => !!c);
  if (sounds.length) tracks.push(makeTrack(names.sound, sounds));
  const music = b.sound ? soundBlock(b.sound, 0, total) : null;
  if (music) tracks.push(makeTrack(names.music, [music]));
  const old = new Set([b.track, ...(b.tracks ?? [])].filter((x): x is string => !!x));
  const kept = m.tracks.filter((t) => !old.has(t.id));
  const board: Board = { ...b, panels, track: tracks[0].id, made: ours.map((s) => s.id) };
  if (tracks.length > 1) board.tracks = tracks.slice(1).map((t) => t.id);
  else delete board.tracks;
  const movie: Movie = { ...m, duration: Math.max(m.duration, total), tracks: [...kept, ...tracks], scenes, board };
  return { movie, count: panels.length };
}
