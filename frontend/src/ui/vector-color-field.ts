import { el } from './dom';
import { colourSwatch } from './colour';

/**
 * Every color field of the Palette, Style and gradient panels comes from here, opening the app's own picker. `input`
 * fires on the returned input while the color moves, `change` once it is set.
 */
export function colorField(value: string, label: string, cls = ''): { root: HTMLElement; input: HTMLInputElement } {
  const root = el(`<span class="fm-vec-color ${cls}"></span>`);
  const sw = colourSwatch({ value, label, className: 'fm-vec-sw' });
  root.title = label;
  root.appendChild(sw.el);
  return { root, input: sw.input };
}
