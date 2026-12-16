import type { VecRef } from '../engine/vector-types';

type Fn = () => void;

const listeners = new Set<Fn>();
const active = new Map<string, string>();
const chosen = new Map<string, string[]>();
let picked: { content: string; refs: VecRef[] } | null = null;

const emit = (): void => { for (const fn of Array.from(listeners)) fn(); };

/** What the Objects panel and the vector editor share: the object layer new drawing goes on, and the editor's pick. */
export const vecObjects = {
  active(content: string): string { return active.get(content) ?? ''; },
  setActive(content: string, obj: string): void {
    if ((active.get(content) ?? '') === obj) return;
    active.set(content, obj);
    emit();
  },
  picked(content: string): VecRef[] { return picked && picked.content === content ? picked.refs : []; },
  setPicked(content: string | null, refs: VecRef[]): void {
    const was = picked ? `${picked.content}|${picked.refs.map((r) => r.id).join(',')}` : '';
    const now = content && refs.length ? `${content}|${refs.map((r) => r.id).join(',')}` : '';
    if (was === now) return;
    picked = content && refs.length ? { content, refs: refs.slice() } : null;
    emit();
  },
  /** Opens the editor on a Vector block with Select Strokes, picking `refs` when given (set by app/features/vector.ts). */
  open: null as ((content: string, refs?: VecRef[]) => void) | null,
  /** The layer or group a row menu was opened on, for the object commands. */
  target: null as { content: string; obj: string } | null,
  /** The layers and groups picked in the Objects panel (Ctrl or Shift adds), for Group Object Layers. */
  chosen(content: string): string[] { return chosen.get(content) ?? []; },
  setChosen(content: string, ids: string[]): void {
    if ((chosen.get(content) ?? []).join(',') === ids.join(',')) return;
    chosen.set(content, ids.slice());
    emit();
  },
  on(fn: Fn): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; },
};
