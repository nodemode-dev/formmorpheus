import { isMac } from './dom';

export interface Command {
  id: string;
  label: string | (() => string);
  /** Key combos; the first is the one menus show. */
  keys?: string[];
  icon?: string;
  run: (params?: Record<string, unknown>) => unknown;
  enabled?: () => boolean;
  checked?: () => boolean;
  /** The catalogue's words (DEV_PLAN 28.3); a command may leave them to automation/command-meta.ts. */
  group?: string;
  description?: string;
  /** One "Use when ..." sentence, for an agent choosing between commands. */
  when?: string;
  params?: Record<string, CommandParam>;
  mutates?: boolean;
  /** Undo cannot reverse it: it overwrites or exports over a file, closes without saving, deletes several layers, prints or publishes. */
  risky?: boolean;
  /** Keys that only count inside one mode (e.g. 'paint'): they never clash with the global keys. */
  scope?: string;
}

export interface CommandParam { type: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object'; required?: boolean; enum?: ReadonlyArray<string | number>; min?: number; max?: number; description?: string }

/** Names given to some physical key codes inside a combo. */
const CODE_KEYS: Record<string, string> = {
  BracketLeft: '[', BracketRight: ']', Equal: '=', Minus: '-', NumpadAdd: '=', NumpadSubtract: '-',
  Backspace: 'Backspace', Delete: 'Delete', Enter: 'Enter', Escape: 'Escape', Space: 'Space',
  ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Slash: '/', Tab: 'Tab',
};

/** The combo text a key event stands for, in the form saved bindings use, e.g. 'Alt+Shift+Mod+S'. */
export function comboOf(e: KeyboardEvent): string {
  let key: string;
  if (/^Key[A-Z]$/.test(e.code)) key = e.code.slice(3);
  else if (/^Digit\d$/.test(e.code)) key = e.code.slice(5);
  else if (/^Numpad\d$/.test(e.code)) key = e.code.slice(6);
  else if (e.code in CODE_KEYS) key = CODE_KEYS[e.code];
  else key = e.key;
  const mod = isMac ? e.metaKey : e.ctrlKey;
  return (e.altKey ? 'Alt+' : '') + (e.shiftKey ? 'Shift+' : '') + (mod ? 'Mod+' : '') + key;
}

/** One spelling for a combo, whatever order its parts were written in: Alt, Shift, Mod, then the key ('Mod+Shift+G' and 'Shift+Mod+G' are the same keys). */
export function canonCombo(combo: string): string {
  const plus = combo.endsWith('++');
  const parts = (plus ? combo.slice(0, -2) : combo).split('+').filter((p) => p.length > 0);
  let key = plus ? '+' : (parts.pop() ?? '');
  if (plus && parts.length && parts[parts.length - 1] === '') parts.pop();
  const has = (n: string): boolean => parts.includes(n);
  if (/^[a-z]$/.test(key)) key = key.toUpperCase();
  return (has('Alt') ? 'Alt+' : '') + (has('Shift') ? 'Shift+' : '') + (has('Mod') ? 'Mod+' : '') + key;
}

/** Glyphs for the Apple menu style. */
const GLYPHS: Record<string, string> = {
  Mod: '⌘', Ctrl: '⌃', Shift: '⇧', Alt: '⌥', Backspace: '⌫', Delete: '⌦', Enter: '↩',
  Up: '↑', Down: '↓', Left: '←', Right: '→', Escape: 'Esc',
};

let keyLabel: ((combo: string) => string | null) | null = null;
const shownAs = new Map<string, () => string>(), modsShown = new Map<string, () => string>();

/** The library's shortcut formatter (`keyLabel`), handed over by the Vector Studio's kit host once the kit is installed;
 *  null from it means FormMorpheus's own English form. */
export function setKeyLabel(fn: ((combo: string) => string | null) | null): void { keyLabel = fn; }

function written(combo: string): string {
  const parts = combo.endsWith('++') ? [...combo.slice(0, -2).split('+'), '+'] : combo.split('+');
  const key = parts[parts.length - 1];
  return keyLabel?.([...parts.slice(0, -1), isMac ? GLYPHS[key] ?? key : key].join('+'))
    ?? (isMac ? parts.map((p) => GLYPHS[p] ?? p).join('') : parts.map((p) => (p === 'Mod' ? 'Ctrl' : p)).join('+'));
}

/** Renders a combo for display; a combo ending in '++' means the plus key itself. */
export function formatKeys(combo: string): string {
  const text = written(combo);
  if (combo.length > 1 && combo.includes('+') && !shownAs.has(text)) shownAs.set(text, () => formatKeys(combo));
  return text;
}

/** One modifier as `formatKeys` writes it: Ctrl, Strg or the Command glyph. */
export function modifierLabel(mod: 'Mod' | 'Ctrl' | 'Alt' | 'Shift'): string {
  const s = written(`${mod}+X`), text = s.slice(0, s.endsWith('+X') ? -2 : -1);
  if (!modsShown.has(text)) modsShown.set(text, () => modifierLabel(mod));
  return text;
}

/** A modifier text `modifierLabel` wrote (in any language), written again for now; only for a keycap, since a word such
 *  as Shift is also an ordinary label. */
export const modifierAgain = (text: string): string | undefined => modsShown.get(text)?.();

/** A shortcut text `formatKeys` wrote (in any language), written again for now. */
export const keysAgain = (text: string): string | undefined => shownAs.get(text)?.();

export class Commands {
  /** Called after each command runs, for Actions to record it, with its label as it read before running. */
  onRun: ((cmd: Command, label: string) => void) | null = null;
  private readonly map = new Map<string, Command>();
  private readonly byKey = new Map<string, Command>();
  private readonly byScope = new Map<string, Command>();
  private readonly defaults = new Map<string, string[]>();

  add(...cmds: Command[]): void {
    for (const cmd of cmds) {
      if (this.map.has(cmd.id)) throw new Error(`duplicate command: ${cmd.id}`);
      if (cmd.keys) cmd.keys = Array.from(new Set(cmd.keys.map(canonCombo)));
      this.map.set(cmd.id, cmd);
      this.defaults.set(cmd.id, [...(cmd.keys ?? [])]);
      for (const k of cmd.keys ?? []) {
        if (cmd.scope) { this.byScope.set(`${cmd.scope}|${k}`, cmd); continue; }
        const had = this.byKey.get(k);
        if (had && had !== cmd) console.warn(`shortcut ${k} is the default of both ${had.id} and ${cmd.id}`);
        this.byKey.set(k, cmd);
      }
    }
    this.onChange?.();
  }

  /** Called after commands are added or removed, for the catalogue to mirror itself to the engine. */
  onChange: (() => void) | null = null;

  /** Rebinds a command (1.53.4, Edit > Keyboard Shortcuts): its keys replaced, each taken from whichever command had it. */
  setKeys(id: string, keys: string[]): void {
    const cmd = this.map.get(id);
    if (!cmd) return;
    keys = Array.from(new Set(keys.map(canonCombo)));
    if (cmd.scope) {
      for (const k of cmd.keys ?? []) if (this.byScope.get(`${cmd.scope}|${k}`) === cmd) this.byScope.delete(`${cmd.scope}|${k}`);
      for (const k of keys) {
        const had = this.byScope.get(`${cmd.scope}|${k}`);
        if (had && had !== cmd) had.keys = (had.keys ?? []).filter((x) => x !== k);
        this.byScope.set(`${cmd.scope}|${k}`, cmd);
      }
      cmd.keys = [...keys];
      return;
    }
    for (const k of cmd.keys ?? []) if (this.byKey.get(k) === cmd) this.byKey.delete(k);
    for (const k of keys) {
      const had = this.byKey.get(k);
      if (had && had !== cmd) had.keys = (had.keys ?? []).filter((x) => x !== k);
      this.byKey.set(k, cmd);
    }
    cmd.keys = [...keys];
  }

  /** The command that has `combo`, if any. */
  forCombo(combo: string): Command | undefined { return this.byKey.get(canonCombo(combo)); }
  /** The command that has `combo` inside a mode's own keys. */
  forScoped(scope: string, combo: string): Command | undefined { return this.byScope.get(`${scope}|${canonCombo(combo)}`); }

  /** A command's keys as defined, before any rebinding. */
  defaultKeys(id: string): string[] { return [...(this.defaults.get(id) ?? [])]; }

  /** Every command's keys that differ from its defaults: what Preferences keeps. */
  overrides(): Record<string, string[]> {
    const out: Record<string, string[]> = {};
    for (const [id, cmd] of this.map) { const d = this.defaults.get(id) ?? [], k = cmd.keys ?? []; if (d.length !== k.length || d.some((x, i) => x !== k[i])) out[id] = [...k]; }
    return out;
  }

  /** Back to every command's defined keys. */
  resetKeys(): void { this.byKey.clear(); this.byScope.clear(); for (const [id, cmd] of this.map) { cmd.keys = [...(this.defaults.get(id) ?? [])]; for (const k of cmd.keys) { if (cmd.scope) this.byScope.set(`${cmd.scope}|${k}`, cmd); else this.byKey.set(k, cmd); } } }

  /** Takes a command away (1.52.6: a plugin turned off or removed). */
  remove(id: string): void { const c = this.map.get(id); if (!c) return; this.map.delete(id); for (const k of c.keys ?? []) { if (this.byKey.get(k) === c) this.byKey.delete(k); if (c.scope && this.byScope.get(`${c.scope}|${k}`) === c) this.byScope.delete(`${c.scope}|${k}`); } this.onChange?.(); }

  get(id: string): Command | undefined { return this.map.get(id); }
  all(): Command[] { return [...this.map.values()]; }
  label(cmd: Command): string { return typeof cmd.label === 'function' ? cmd.label() : cmd.label; }
  /** What the document allows before a command's own test (1.53.6: a 16-bit document allows its 16-bit commands). */
  gate: ((cmd: Command) => boolean) | null = null;
  enabled(cmd: Command): boolean { return !this.why(cmd) && (!this.gate || this.gate(cmd)) && (cmd.enabled ? cmd.enabled() : true); }
  /** Why a command is off for a reason outside the document (DEV_PLAN 36.19: it needs the engine service, which is
   *  not running), as the title menus and the palette show; '' when nothing outside stops it. */
  blocked: ((cmd: Command) => string) | null = null;
  why(cmd: Command): string { return this.blocked ? this.blocked(cmd) : ''; }
  keyLabel(cmd: Command): string { return cmd.keys && cmd.keys.length ? formatKeys(cmd.keys[0]) : ''; }
  forEvent(e: KeyboardEvent): Command | undefined { return this.byKey.get(comboOf(e)); }

  run(id: string, params?: Record<string, unknown>): boolean {
    const cmd = this.map.get(id);
    if (!cmd || !this.enabled(cmd)) return false;
    const label = this.label(cmd);
    cmd.run(params);
    this.onRun?.(cmd, label);
    return true;
  }

  /** Like run, but waits for a command that works in the background and hands back what it returned. */
  async call(id: string, params?: Record<string, unknown>): Promise<{ ran: boolean; result?: unknown }> {
    const cmd = this.map.get(id);
    if (!cmd || !this.enabled(cmd)) return { ran: false };
    const label = this.label(cmd);
    const result = await cmd.run(params);
    this.onRun?.(cmd, label);
    return { ran: true, result };
  }
}
