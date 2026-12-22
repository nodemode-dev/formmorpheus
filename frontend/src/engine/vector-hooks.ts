// How the renderer, the ink bounds and Stage picking reach Vector drawings without importing formvector themselves:
// engine/vector-render.ts fills these when it loads (the app loads it at boot), so the engine's core modules stay
// free of the library's curve kernel, whose paper.js needs a real canvas the moment it is imported. Pure; no DOM.
import type { Content, KeyKind, Movie } from './types';

/** x0, y0, x1, y1 in movie pixels. */
export type Box4 = [number, number, number, number];

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export const vectorHooks: {
  draw: ((ctx: Ctx, c: Content, local: number, movie?: Movie) => void) | null;
  box: ((c: Content, local: number) => Box4 | null) | null;
  paints: ((c: Content, local: number, x: number, y: number, slop: number) => boolean) | null;
  /** The name of the object a Line boil lane is for, or '' (engine/vector-boil.ts boilName). */
  whose: ((c: Content, kind: KeyKind) => string) | null;
} = { draw: null, box: null, paints: null, whose: null };
