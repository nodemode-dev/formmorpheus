// Generated fills: linear and radial gradients (a VecGradient in fractions of each item's box) and repeating tiles
// (checker, stripes, dots, noise) laid over the movie. Each registers as a palette style kind. Pure, no DOM.
import type { VecGradient, VecStyle } from './vector-types';
import { gradOf, hash01, pcolor, pnum, registerStyleKind, type TilePrim } from './vector-style-kinds';

const second = (s: VecStyle): string => pcolor(s, 'color2', '#ffffff');

/** A gradient for a style that has none yet: its color to the second color, across or out from the middle. */
export function defaultGrad(type: 'linear' | 'radial', from: string, to: string): VecGradient {
  return type === 'radial'
    ? { type, x1: 0.5, y1: 0.5, x2: 1, y2: 0.5, stops: [{ at: 0, color: from }, { at: 1, color: to }] }
    : { type, x1: 0, y1: 0.5, x2: 1, y2: 0.5, stops: [{ at: 0, color: from }, { at: 1, color: to }] };
}

for (const type of ['linear', 'radial'] as const) {
  registerStyleKind({
    id: type,
    group: 'generated',
    label: type === 'linear' ? 'Linear gradient' : 'Radial gradient',
    params: [],
    paint: (s) => ({ type: 'grad', grad: gradOf(s, s.grad && s.grad.type === type ? s.grad : defaultGrad(type, s.color, '#ffffff')) }),
    init: (s) => {
      const was = s.grad;
      const stops = was && was.stops.length >= 2 ? was.stops : [{ at: 0, color: s.color }, { at: 1, color: second(s) }];
      return { ...s, grad: was ? { ...was, type, stops } : { ...defaultGrad(type, s.color, second(s)), stops } };
    },
  });
}

const color2 = { id: 'color2', label: 'Second color', type: 'color' as const, def: '#ffffff' };
const size = (def: number) => ({ id: 'size', label: 'Scale', type: 'num' as const, def, min: 2, max: 400, step: 1 });
const angle = (def: number) => ({ id: 'angle', label: 'Angle', type: 'num' as const, def, min: -180, max: 180, step: 1 });

registerStyleKind({
  id: 'checker',
  group: 'generated',
  label: 'Checker',
  params: [color2, size(16), angle(0)],
  paint: (s) => {
    const k = pnum(s, 'size', 16);
    return { type: 'tile', color2: second(s), tile: { w: k * 2, h: k * 2, angle: pnum(s, 'angle', 0), bg: 1, prims: [{ kind: 'rect', x: k, y: 0, w: k, h: k, c: 2 }, { kind: 'rect', x: 0, y: k, w: k, h: k, c: 2 }] } };
  },
});

registerStyleKind({
  id: 'stripes',
  group: 'generated',
  label: 'Stripes',
  params: [color2, size(12), { id: 'ratio', label: 'Thickness', type: 'num', def: 50, min: 5, max: 95, step: 1 }, angle(45)],
  paint: (s) => {
    const k = pnum(s, 'size', 12) * 2, w = (k * pnum(s, 'ratio', 50)) / 100;
    return { type: 'tile', color2: second(s), tile: { w: k, h: k, angle: pnum(s, 'angle', 45), bg: 1, prims: [{ kind: 'rect', x: 0, y: 0, w, h: k, c: 2 }] } };
  },
});

registerStyleKind({
  id: 'dots',
  group: 'generated',
  label: 'Dots',
  params: [color2, size(14), { id: 'dot', label: 'Dot size', type: 'num', def: 45, min: 5, max: 100, step: 1 }, angle(45)],
  paint: (s) => {
    const k = pnum(s, 'size', 14), r = (k * pnum(s, 'dot', 45)) / 200;
    return { type: 'tile', color2: second(s), tile: { w: k, h: k, angle: pnum(s, 'angle', 45), bg: 1, prims: [{ kind: 'circle', x: k / 2, y: k / 2, r, c: 2 }] } };
  },
});

/** Noise: an 8 by 8 block of cells, each the second color at one of four strengths, repeated. */
registerStyleKind({
  id: 'noise',
  group: 'generated',
  label: 'Noise',
  params: [color2, size(4), { id: 'amount', label: 'Amount', type: 'num', def: 70, min: 0, max: 100, step: 1 }, { id: 'seed', label: 'Seed', type: 'num', def: 1, min: 1, max: 999, step: 1 }],
  paint: (s) => {
    const k = pnum(s, 'size', 4), amt = pnum(s, 'amount', 70) / 100, seed = Math.round(pnum(s, 'seed', 1));
    const prims: TilePrim[] = [];
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const lvl = Math.floor(hash01(y * 8 + x, seed) * 4);
        if (lvl) prims.push({ kind: 'rect', x: x * k, y: y * k, w: k, h: k, c: 2, a: Math.round((lvl / 3) * amt * 100) / 100 });
      }
    }
    return { type: 'tile', color2: second(s), tile: { w: k * 8, h: k * 8, angle: 0, bg: 1, prims } };
  },
});
