import { el, q } from './dom';

/**
 * Every color field of the Palette, Style and gradient panels comes from here: one place to swap the color input for
 * the app's own picker. `input` fires while the color moves, `change` once it is set.
 */
export function colorField(value: string, label: string, cls = ''): { root: HTMLElement; input: HTMLInputElement } {
  const root = el(`<label class="fm-vec-color ${cls}"><input type="color"></label>`);
  const input = q<HTMLInputElement>(root, 'input');
  input.value = value;
  root.title = label;
  input.setAttribute('aria-label', label);
  return { root, input };
}
