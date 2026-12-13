// The layers picked in the Layers panel besides the active one (Ctrl or Cmd-click, Shift-click). They are a working
// choice, not part of the movie: the Channels Timeline shows them with the active and the ticked layers, and they
// clear when a plain click picks one layer again.

type Listener = () => void;

const picked = new Set<string>();
const listeners = new Set<Listener>();

const emit = (): void => { for (const f of listeners) f(); };

export const layerPick = {
  has(id: string): boolean { return picked.has(id); },
  ids(): string[] { return [...picked]; },
  get size(): number { return picked.size; },
  /** Adds or takes out one layer. */
  toggle(id: string): void { if (picked.has(id)) picked.delete(id); else picked.add(id); emit(); },
  /** Replaces the picked layers. */
  set(ids: readonly string[]): void {
    if (ids.length === picked.size && ids.every((x) => picked.has(x))) return;
    picked.clear();
    for (const x of ids) picked.add(x);
    emit();
  },
  clear(): void { if (picked.size) { picked.clear(); emit(); } },
  on(f: Listener): () => void { listeners.add(f); return () => listeners.delete(f); },
};
