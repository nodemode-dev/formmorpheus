// Layer folders as the timelines show them (#103 part 4): which folders are folded, one set shared by the Layers panel,
// Channels and the Sequencer (a view state, not saved in the movie), the opener of a folder's right-click menu, and the
// folder's color for the canvases.
import type { LayerFolder } from '../engine/types';

const shut = new Set<string>();
const subs = new Set<() => void>();

export const folderFold = {
  /** The folded folders' ids; read only, change through `set` or `toggle`. */
  shut: shut as ReadonlySet<string>,
  isShut: (id: string): boolean => shut.has(id),
  set(id: string, folded: boolean): void {
    if (shut.has(id) === folded) return;
    if (folded) shut.add(id); else shut.delete(id);
    for (const f of subs) f();
  },
  toggle(id: string): void { this.set(id, !shut.has(id)); },
  /** Runs `fn` whenever a folder folds or opens, wherever that happened. */
  on(fn: () => void): void { subs.add(fn); },
  /** Opens a folder's right-click menu; set by the folder feature (app/features/folders.ts). */
  menu: null as ((id: string, x: number, y: number) => void) | null,
};

/** A folder's color as a canvas can draw it: its highlight token, or the muted text color when it has none. */
export function folderInk(f: LayerFolder, cs: CSSStyleDeclaration): string {
  const own = f.color ? cs.getPropertyValue(`--fm-hl-${f.color}`).trim() : '';
  return own || cs.getPropertyValue('--text-muted').trim() || '#888888';
}
