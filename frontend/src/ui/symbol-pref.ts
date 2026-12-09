// Whether Button is offered as a symbol type (Up, Over, Down and Hit frames that the HTML export makes clickable).
// A choice of this window, off by default, beside the prefs like the interface new movies open in.
const KEY = 'formmorpheus.buttonSymbols';

const read = (): boolean => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };

let on = read();

export function buttonSymbols(): boolean { return on; }

export function setButtonSymbols(v: boolean): void {
  on = v;
  try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* this session only */ }
}
