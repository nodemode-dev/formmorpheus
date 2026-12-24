// Toonz palettes: numbered styles, from a .tpl file or from the palette inside a .pli. A style's first values say its name
// and kind; the kinds this app can draw (flat color, the two gradients) come over as they are, and every other kind as
// its main color. Pure; no DOM.
import { child, children, parseTags, words, type TagNode } from './stream';

export type Rgba = [number, number, number, number];

export interface ToonzStyle {
  name: string;
  color: Rgba;
  /** A two-color gradient fill: `to` is the second color, the numbers as Toonz keeps them. */
  grad?: { kind: 'linear' | 'radial'; to: Rgba; v: number[] };
  /** True when the style draws more than its color (a texture, a brush) and only the color was kept. */
  plain?: true;
}

/** `styles[0]` is always the empty style: a region or line with it is not painted. */
export interface ToonzPalette { styles: ToonzStyle[] }

const byte = (s: string | undefined): number | null => (s !== undefined && /^\d{1,3}$/.test(s) && Number(s) <= 255 ? Number(s) : null);

function rgbaAt(v: string[], i: number): Rgba | null {
  const c = [byte(v[i]), byte(v[i + 1]), byte(v[i + 2]), byte(v[i + 3])];
  return c.some((x) => x === null) ? null : (c as Rgba);
}

const LINEAR = 1138, RADIAL = 1139;

/** One style from its values in file order. */
export function readStyle(v: string[]): ToonzStyle {
  let i = 0;
  let name = v[i++] ?? '';
  if (/^_\d$/.test(name)) name = v[i++] ?? '';
  if (name.startsWith('|')) {
    name = v[i++] ?? '';
    if (name.startsWith('@')) name = v[i++] ?? '';
  }
  let id: number;
  if (/^\d/.test(name)) { id = parseInt(name, 10); name = 'color'; }
  else { if (name.startsWith('_')) name = name.slice(1); id = Number(v[i++]); }
  const first = rgbaAt(v, i);
  if (id === LINEAR || id === RADIAL) {
    const to = rgbaAt(v, i + 8);
    if (first && to) return { name, color: first, grad: { kind: id === LINEAR ? 'linear' : 'radial', to, v: v.slice(i + 4, i + 8).map(Number) } };
  }
  if (id === 3 || id === 2) return { name, color: first ?? [0, 0, 0, 255] };
  // any other kind: its color is the first run of four color values
  for (let k = i; k + 3 < v.length; k++) { const c = rgbaAt(v, k); if (c) return { name, color: c, plain: true }; }
  return { name, color: [0, 0, 0, 255], plain: true };
}

export const emptyPalette = (): ToonzPalette => ({ styles: [{ name: 'color_0', color: [255, 255, 255, 0] }] });

function fromTag(p: TagNode): ToonzPalette {
  const styles = children(child(p, 'styles'), 'style').map((s) => readStyle(words(s)));
  if (!styles.length) return emptyPalette();
  styles[0] = { ...styles[0], color: [styles[0].color[0], styles[0].color[1], styles[0].color[2], 0] };
  return { styles };
}

export function readTpl(text: string): ToonzPalette {
  const root = parseTags(text);
  const p = child(root, 'palette');
  if (!p) throw new Error('This is not a Toonz palette.');
  return fromTag(p);
}
