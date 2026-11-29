import { describe, expect, it } from 'vitest';
import { freeName, libraryKey } from '@src/io/library-name';

describe('a free name in the library', () => {
  it('keeps a name nobody has', () => {
    expect(freeName('Intro', ['Outro'])).toBe('Intro');
  });

  it('numbers a name that is taken', () => {
    expect(freeName('Intro', ['Intro', 'Intro 2'])).toBe('Intro 3');
  });

  it('treats a name that differs only by case as taken', () => {
    expect(freeName('Intro', ['intro'])).toBe('Intro 2');
  });

  it('treats a name that the engine cleans into a taken name as taken', () => {
    expect(freeName('Intro.', ['Intro'])).not.toBe('Intro.');
    expect(freeName('Intro ', ['Intro'])).not.toBe('Intro ');
  });

  it('treats a name in another Unicode form or a wider case as taken', () => {
    expect(freeName('Café', ['Café'])).toBe('Café 2');
    expect(freeName('STRASSE', ['Straße'])).toBe('STRASSE 2');
  });

  it('cleans names the way the engine does', () => {
    expect(libraryKey(' A/B:c. ')).toBe('a-b-c');
    expect(libraryKey('Film.FMO')).toBe('film');
  });
});
