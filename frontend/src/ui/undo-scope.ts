// What Undo and Redo do while a studio with a history of its own is open (the Raster Studio): strokes and movie steps in
// the order they were made. The menus, the status bar and the keys pressed in the Timeline ask here before the movie.

import type { Engine } from '../engine/engine';

export interface UndoScope {
  undo(): void;
  redo(): void;
  /** The label of the step that goes next, or null when there is none. */
  undoName(): string | null;
  redoName(): string | null;
  /** How far down in the window the banner that names a step goes: below the studio's bar. */
  top(): number;
}

let open: UndoScope | null = null;
const watchers = new Set<() => void>();

export const undoScope = {
  get now(): UndoScope | null { return open; },
  set(s: UndoScope | null): void {
    if (open === s) return;
    open = s;
    this.changed();
  },
  /** Its next step is another one now. */
  changed(): void { for (const fn of watchers) fn(); },
  watch(fn: () => void): void { watchers.add(fn); },
};

/** The label of what Undo takes now, or null when there is nothing: in the open studio, else in the movie. */
export const undoName = (e: Engine): string | null => (open ? open.undoName() : e.history.canUndo ? e.history.undoLabel : null);
export const redoName = (e: Engine): string | null => (open ? open.redoName() : e.history.canRedo ? e.history.redoLabel : null);
