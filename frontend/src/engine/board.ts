// The story board (#44 part 4): panels kept in the movie, each a sketch, a note, dialogue and a length. Make Scenes
// lays them out on the timeline as scenes, with each sketch as a Vector drawing on one Board track, so the board
// plays and exports as an animatic. Pure; the Board interface (ui/board-view.ts) draws and edits it.
import { content as makeContent, track as makeTrack, uid } from './model';
import { OpError } from './ops';
import type { Board, BoardPanel, Content, Movie, SceneMark } from './types';
import type { VecStroke } from './vector-types';

export const boardOf = (m: Movie): Board => m.board ?? { panels: [] };

export function newPanel(fps: number): BoardPanel {
  return { id: uid('bp'), sketch: { id: uid('vf'), hold: 1, fills: [], strokes: [] }, note: '', dialogue: '', frames: Math.max(1, Math.round(fps * 2)) };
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

export const addSketchStroke = (m: Movie, id: string, s: VecStroke): Movie => patchPanel(m, id, (p) => ({ ...p, sketch: { ...p.sketch, strokes: [...p.sketch.strokes, s] } }));
export const undoSketchStroke = (m: Movie, id: string): Movie => patchPanel(m, id, (p) => ({ ...p, sketch: { ...p.sketch, strokes: p.sketch.strokes.slice(0, -1) } }));
export const clearSketch = (m: Movie, id: string): Movie => patchPanel(m, id, (p) => ({ ...p, sketch: { ...p.sketch, strokes: [], fills: [] } }));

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

/** The board as scenes on the timeline: each panel a scene, its sketch a Vector drawing on the Board track (the one
 *  written last time is replaced), the movie made long enough to hold them. */
export function makeScenes(m: Movie, fallback: (n: number) => string, trackName: string): { movie: Movie; count: number } {
  const b = boardOf(m);
  if (!b.panels.length) throw new OpError('Add panels to the board first.');
  const { starts, total } = panelStarts(b);
  const scenes: SceneMark[] = b.panels.map((p, i) => ({ id: uid('sc'), name: panelTitle(p, i + 1, fallback), start: starts[i] }));
  const blocks: Content[] = b.panels.map((p, i) => makeContent('vector', starts[i], Math.max(1, p.frames), {
    name: panelTitle(p, i + 1, fallback),
    vec: { frames: [{ ...p.sketch, id: uid('vf'), hold: Math.max(1, p.frames) }] },
  }));
  const kept = m.tracks.filter((t) => t.id !== b.track);
  const tr = makeTrack(trackName, blocks);
  const movie: Movie = { ...m, duration: Math.max(m.duration, total), tracks: [...kept, tr], scenes, board: { ...b, track: tr.id } };
  return { movie, count: b.panels.length };
}
