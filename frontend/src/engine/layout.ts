// Which interface a movie opens in (Movie.layout). Pure; the window applies it (app/features/interfaces.ts).
import type { Movie, UiLayout } from './types';

export const UI_LAYOUTS: readonly UiLayout[] = ['dream', 'frames', 'board'];

export function layoutOf(m: Movie | null): UiLayout {
  return m?.layout ?? 'dream';
}

export function withLayout(m: Movie, layout: UiLayout): Movie {
  if (layoutOf(m) === layout) return m;
  const next: Movie = { ...m };
  if (layout === 'dream') delete next.layout;
  else next.layout = layout;
  return next;
}
