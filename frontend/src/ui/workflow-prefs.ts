// Ways of working the person picks in Settings: where the Playhead goes on a pick from a list. Kept in localStorage;
// a change is announced.

export type PickPlayhead = 'outside' | 'middle' | 'off';

export const PICK_PLAYHEAD_CHOICES: ReadonlyArray<readonly [PickPlayhead, string]> = [
  ['outside', 'Moves to it when it is not on the Stage'],
  ['middle', 'Always moves to its middle'],
  ['off', 'Stays where it is'],
];
const KEY = { pick: 'formmorpheus.pickPlayhead' } as const;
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

export function onWorkflowPrefs(fn: () => void): void { window.addEventListener(WORKFLOW_EVENT, () => fn()); }
