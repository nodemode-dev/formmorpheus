// What the picker keeps between sessions on this device: its view, the field's strip component, the slider set,
// the recent colours and the saved swatches.

import { AXES, SLIDER_SETS, VIEWS, type Axis, type SliderSet, type View } from './views';

const KEY = 'formmorpheus.colourPicker';
export const RECENT_MAX = 12;
const SAVED_MAX = 64;
const HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/;

/** The first saved swatches: grays, then a bright row and a soft row. */
const DEFAULT_SAVED = [
  '#ffffff', '#d9d9de', '#a3a5ae', '#6b6e79', '#3b3d47', '#000000',
  '#ff4d4d', '#ff8a3d', '#ffc233', '#8ee05a', '#36c5e8', '#4a8bff', '#8d6bff', '#ff4fb4',
  '#ffb3b3', '#ffcfa6', '#ffe9a3', '#cdeeb0', '#a9e2f2', '#b5ccff', '#cfc0ff', '#ffc2e4',
];

export interface PickerState { view: View; axis: Axis; set: SliderSet; recent: string[]; saved: string[] }

const pick = <T extends string>(v: unknown, ok: readonly T[], fallback: T): T => (ok.includes(v as T) ? (v as T) : fallback);
const hexes = (v: unknown, max: number): string[] | null => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && HEX.test(x)))].slice(0, max) : null);

export function loadState(): PickerState {
  let o: Record<string, unknown> = {};
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '{}'); if (v && typeof v === 'object') o = v as Record<string, unknown>; } catch { /* defaults */ }
  return {
    view: pick(o.view, VIEWS.map(([k]) => k), 'wheel'),
    axis: pick(o.axis, AXES, 'h'),
    set: pick(o.set, SLIDER_SETS.map(([k]) => k), 'hsb'),
    recent: hexes(o.recent, RECENT_MAX) ?? [],
    saved: hexes(o.saved, SAVED_MAX) ?? [...DEFAULT_SAVED],
  };
}

export function saveState(s: PickerState): void {
  try { localStorage.setItem(KEY, JSON.stringify({ view: s.view, axis: s.axis, set: s.set, recent: s.recent.slice(0, RECENT_MAX), saved: s.saved.slice(0, SAVED_MAX) })); } catch { /* kept for this session */ }
}

export const savedFull = (s: PickerState): boolean => s.saved.length >= SAVED_MAX;
