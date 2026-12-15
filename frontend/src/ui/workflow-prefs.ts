// Ways of working the person picks in Settings: where the Playhead goes on a pick from a list, how the vector tools
// are laid out and whether Direct Selection and Edit Points are one tool. Kept in localStorage; a change is announced.

export type PickPlayhead = 'outside' | 'middle' | 'off';
export type VecLayout = 'columns' | 'grouped' | 'bar';

export const PICK_PLAYHEAD_CHOICES: ReadonlyArray<readonly [PickPlayhead, string]> = [
  ['outside', 'Moves to it when it is not on the Stage'],
  ['middle', 'Always moves to its middle'],
  ['off', 'Stays where it is'],
];
export const VEC_LAYOUT_CHOICES: ReadonlyArray<readonly [VecLayout, string]> = [
  ['columns', 'Two columns with every tool'],
  ['grouped', 'One column with grouped tools'],
  ['bar', 'A bar across the top'],
];

const KEY = { pick: 'formmorpheus.pickPlayhead', layout: 'formmorpheus.vecToolLayout', merged: 'formmorpheus.vecDirectMerged' } as const;
export const WORKFLOW_EVENT = 'fm:workflow-prefs';

const read = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string): void => {
  try { localStorage.setItem(k, v); } catch { return; }
  window.dispatchEvent(new CustomEvent(WORKFLOW_EVENT, { detail: { key: k } }));
};

export function pickPlayhead(): PickPlayhead {
  const v = read(KEY.pick);
  return v === 'middle' || v === 'off' ? v : 'outside';
}
export function setPickPlayhead(v: PickPlayhead): void { write(KEY.pick, v); }

export function vecLayout(): VecLayout {
  const v = read(KEY.layout);
  return v === 'grouped' || v === 'bar' ? v : 'columns';
}
export function setVecLayout(v: VecLayout): void { write(KEY.layout, v); }

export function directMerged(): boolean { return read(KEY.merged) === '1'; }
export function setDirectMerged(on: boolean): void { write(KEY.merged, on ? '1' : '0'); }

export function onWorkflowPrefs(fn: () => void): void { window.addEventListener(WORKFLOW_EVENT, () => fn()); }
