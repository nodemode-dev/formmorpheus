import { setNewMovieLayout } from '../engine/model';
import type { UiLayout } from '../engine/types';

/** The interface new movies open in. A choice of this window, like the Theater layout, so it lives beside the prefs. */
export const NEW_MOVIE_LAYOUTS: ReadonlyArray<readonly [UiLayout, string]> = [['dream', 'Dream'], ['frames', 'Frames']];

const KEY = 'formmorpheus.newMovieLayout';

const read = (): string | null => { try { return localStorage.getItem(KEY); } catch { return null; } };

let current: UiLayout = read() === 'frames' ? 'frames' : 'dream';
setNewMovieLayout(current);

export function newMovieLayout(): UiLayout { return current; }

export function chooseNewMovieLayout(v: UiLayout): void {
  current = v === 'frames' ? 'frames' : 'dream';
  setNewMovieLayout(current);
  try { localStorage.setItem(KEY, current); } catch { /* this session only */ }
}
