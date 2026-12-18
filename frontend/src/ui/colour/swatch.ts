// A swatch button that shows a colour and opens the shared picker. It carries a hidden input (data-colour) that holds
// the value and gets the same input and change events a colour input fires, so dialogs remember it and step it with undo.

import { el, q, setClass, setStyleVar, setTitle } from '../dom';
import { cssOf, hexaOf, parseHex } from './maths';
import { colourPickerOpen, closeColourPicker, openColourPicker } from './picker';

export interface ColourSwatchOptions {
  /** '#rrggbb', or '#rrggbbaa' with `alpha`. */
  value?: string;
  /** The field's name: the button's aria-label, its tooltip unless `title` is given, and the picker's heading. */
  label: string;
  title?: string;
  /** Classes for the button, so a host keeps its own size and place. */
  className?: string;
  alpha?: boolean;
  /** Every change while it is made: a live preview. */
  onInput?: (value: string) => void;
  /** A settled change: one undo step. */
  onChange?: (value: string) => void;
}

export interface ColourSwatch {
  readonly el: HTMLButtonElement;
  /** The hidden input that holds the value. */
  readonly input: HTMLInputElement;
  /** The value; setting it is silent. */
  value: string;
  /** Sets the value; unless `silent`, onInput and onChange run as they would for a pick. */
  set(value: string, silent?: boolean): void;
  disabled: boolean;
  /** Opens the picker as a press on the swatch does. */
  open(): void;
}

export function colourSwatch(o: ColourSwatchOptions): ColourSwatch {
  const alpha = o.alpha === true;
  const btn = el<HTMLButtonElement>(`<button type="button" class="fm-cs${o.className ? ` ${o.className}` : ''}" aria-haspopup="dialog" aria-expanded="false"><i class="fm-cs-chip"></i><input type="hidden" class="fm-cs-val" data-colour></button>`);
  const input = q<HTMLInputElement>(btn, 'input');
  btn.setAttribute('aria-label', o.label);
  input.setAttribute('aria-label', o.label);
  setTitle(btn, o.title ?? o.label);
  const norm = (v: string): string | null => { const p = parseHex(v); return p ? hexaOf(p.c, alpha ? p.a : 1, alpha) : null; };
  let value = norm(o.value ?? '') ?? '#000000';
  let own = false;
  const paint = (): void => { const p = parseHex(value); setStyleVar(btn, '--c', p ? cssOf(p.c, p.a) : 'transparent'); };
  const native = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value') as PropertyDescriptor;
  Object.defineProperty(input, 'value', {
    configurable: true,
    get: () => native.get?.call(input) as string,
    set: (v: string) => { native.set?.call(input, v); const n = norm(v); if (n && n !== value) { value = n; paint(); } },
  });
  const write = (v: string): void => { value = v; if (input.value !== v) input.value = v; paint(); };
  const fire = (type: 'input' | 'change'): void => { own = true; try { input.dispatchEvent(new Event(type, { bubbles: true })); } finally { own = false; } };
  write(value);

  // a value put in from outside (a dialog's undo, a remembered value) is taken as a pick
  for (const type of ['input', 'change'] as const) {
    input.addEventListener(type, () => {
      if (own) return;
      const v = norm(input.value);
      if (!v) { input.value = value; return; }
      write(v);
      if (type === 'input') o.onInput?.(v); else o.onChange?.(v);
    });
  }

  const open = (): void => {
    if (btn.disabled) return;
    if (colourPickerOpen(btn)) { closeColourPicker(); return; }
    setClass(btn, 'is-open', true);
    btn.setAttribute('aria-expanded', 'true');
    openColourPicker(btn, value, {
      alpha,
      label: btn.getAttribute('aria-label') || o.label,
      onInput: (v) => { write(v); fire('input'); o.onInput?.(v); },
      onChange: (v) => { write(v); fire('change'); o.onChange?.(v); },
      onClose: () => { setClass(btn, 'is-open', false); btn.setAttribute('aria-expanded', 'false'); },
    });
  };
  btn.addEventListener('click', open);

  return {
    el: btn,
    input,
    get value() { return value; },
    set value(v: string) { const n = norm(v); if (n) write(n); },
    set(v, silent = false) {
      const n = norm(v);
      if (!n) return;
      write(n);
      if (silent) return;
      o.onInput?.(n);
      o.onChange?.(n);
    },
    get disabled() { return btn.disabled; },
    set disabled(on: boolean) { if (btn.disabled !== on) btn.disabled = on; if (on && colourPickerOpen(btn)) closeColourPicker(); },
    open,
  };
}

/** Puts a swatch in place of a placeholder input (`<input data-swatch value="#rrggbb">`); its data and aria attributes move to the swatch's hidden input, so lookups and listeners added afterwards find it there. */
export function swatchInPlace(slot: HTMLInputElement, className = ''): ColourSwatch {
  const label = slot.getAttribute('aria-label') || slot.closest('[title]')?.getAttribute('title') || '';
  const sw = colourSwatch({ value: slot.value || slot.getAttribute('value') || '#000000', label, className });
  for (const a of Array.from(slot.attributes)) if (a.name.startsWith('data-') && a.name !== 'data-swatch') sw.input.setAttribute(a.name, a.value);
  slot.replaceWith(sw.el);
  return sw;
}
