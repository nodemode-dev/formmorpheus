import { memory } from '../platform/ipad-memory';
import type { Movie } from './types';

export interface Step {
  label: string;
  movie: Movie;
}

export interface RecoveryPoint {
  id: string;
  label: string;
  time: number;
  movie: Movie;
}

export const UNDO_DEPTHS = [10, 20, 50, 100, 250, 1000, 0] as const;
export const MAX_RECOVERY = 3;
export const RECOVERY_AFTER_UNDOS = 3;

export class History {
  past: Step[] = [];
  future: Step[] = [];
  recovery: RecoveryPoint[] = [];
  private merge: string | null = null;
  /** Where the movie stands in its steps: up with a step or a redo, down with an undo, unchanged when old steps are dropped. */
  position = 0;

  /** Share of the steps kept one by one; older steps beyond it are thinned so undo reaches further back (100: no thinning). */
  recentPercent = 100;

  constructor(public depth = 250) {
    if (memory.kind !== 'ipad') return;
    memory.watch('undoDepth', (v) => { this.trim(v); });
    memory.onPressure((level) => { if (level !== 'tier') this.shed(memory.get('undoFloor')); });
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  get undoLabel(): string {
    return this.past.length ? this.past[this.past.length - 1].label : '';
  }

  get redoLabel(): string {
    return this.future.length ? this.future[this.future.length - 1].label : '';
  }

  record(before: Movie, label: string, merge: string | null): void {
    if (merge && merge === this.merge && this.past.length) return;
    if (this.future.length >= RECOVERY_AFTER_UNDOS) {
      const tip = this.future[0];
      this.recovery.unshift({ id: `r${Date.now().toString(36)}`, label: tip.label, time: Date.now(), movie: tip.movie });
      this.recovery.length = Math.min(this.recovery.length, MAX_RECOVERY);
    }
    this.future = [];
    this.past.push({ label, movie: before });
    this.position++;
    this.merge = merge;
    this.trim();
  }

  /** A change made before the newest `count` steps that arrives only now, such as a picture that took a while to save: it goes below them, and their movies take it in. */
  recordUnder(count: number, label: string, fn: (m: Movie) => Movie): void {
    const at = this.past.length - count;
    const later = this.past.slice(at);
    this.past.splice(at, 0, { label, movie: later[0].movie });
    for (const s of [...later, ...this.future]) s.movie = fn(s.movie);
    this.position++;
    this.trim();
  }

  endGesture(): void {
    this.merge = null;
  }

  undo(current: Movie): Step | null {
    const step = this.past.pop();
    if (!step) return null;
    this.future.push({ label: step.label, movie: current });
    this.position--;
    this.merge = null;
    return step;
  }

  redo(current: Movie): Step | null {
    const step = this.future.pop();
    if (!step) return null;
    this.past.push({ label: step.label, movie: current });
    this.position++;
    this.merge = null;
    return step;
  }

  setDepth(depth: number): void {
    this.depth = Math.max(0, Math.round(depth));
    this.trim();
  }

  clear(): void {
    // another movie's steps: no position remembered before this can match again
    this.position += 1e9;
    this.past = [];
    this.future = [];
    this.merge = null;
  }

  removeRecovery(id: string): void {
    this.recovery = this.recovery.filter((r) => r.id !== id);
  }

  setRecentPercent(p: number): void {
    this.recentPercent = Math.max(10, Math.min(100, Math.round(p)));
    this.trim();
  }

  /** The depth in force: the person's setting (0 is unlimited), held under the memory tier's cap (none on desktop). */
  private limit(cap = memory.get('undoDepth')): number {
    return this.depth <= 0 ? cap : Math.min(this.depth, cap);
  }

  /** A memory warning: keeps the newest `steps` undo and redo steps (the step that is current is not in either list). */
  shed(steps: number): void {
    if (!(steps >= 1) || !isFinite(steps)) return;
    if (this.past.length > steps) this.past.splice(0, this.past.length - steps);
    if (this.future.length > steps) this.future.splice(0, this.future.length - steps);
    if (this.recovery.length > 1) this.recovery.length = 1;
  }

  private trim(cap?: number): void {
    const depth = this.limit(cap);
    if (!(depth > 0) || !isFinite(depth) || this.past.length <= depth) return;
    const recent = Math.max(1, Math.round((depth * this.recentPercent) / 100));
    if (recent >= depth) { this.past.splice(0, this.past.length - depth); return; }
    // the newest `recent` steps stay as they are; from the older ones a step is dropped at a spread-out place each time
    // (golden-ratio stepping), so what survives is spaced out over the whole past instead of piled at one end
    while (this.past.length > depth) {
      const older = this.past.length - recent;
      this.thinned += 0.6180339887;
      this.past.splice(Math.floor((this.thinned % 1) * older), 1);
    }
  }

  private thinned = 0;
}

type Ref = { r: number };
type Node = ['a', unknown[]] | ['o', string[], unknown[]];

export interface PackedStates {
  nodes: Node[];
  roots: number[];
}

export function packStates(states: unknown[]): PackedStates {
  const ids = new Map<object, number>();
  const nodes: Node[] = [];
  const visit = (value: unknown): unknown => {
    if (value === null || typeof value !== 'object') return value;
    const seen = ids.get(value);
    if (seen !== undefined) return { r: seen } satisfies Ref;
    const index = nodes.length;
    ids.set(value, index);
    if (Array.isArray(value)) {
      const node: Node = ['a', []];
      nodes.push(node);
      node[1] = value.map(visit);
    } else {
      const keys = Object.keys(value as object);
      const node: Node = ['o', keys, []];
      nodes.push(node);
      node[2] = keys.map((k) => visit((value as Record<string, unknown>)[k]));
    }
    return { r: index } satisfies Ref;
  };
  const roots = states.map((s) => (visit(s) as Ref).r);
  return { nodes, roots };
}

export function unpackStates(packed: PackedStates): unknown[] {
  const built: unknown[] = new Array(packed.nodes.length);
  const resolve = (value: unknown): unknown => {
    if (value === null || typeof value !== 'object') return value;
    return build((value as Ref).r);
  };
  const build = (index: number): unknown => {
    if (built[index] !== undefined) return built[index];
    const node = packed.nodes[index];
    if (!node) throw new Error('The saved history is damaged.');
    if (node[0] === 'a') {
      const out: unknown[] = [];
      built[index] = out;
      for (const v of node[1]) out.push(resolve(v));
      return out;
    }
    const out: Record<string, unknown> = {};
    built[index] = out;
    node[1].forEach((k, i) => { out[k] = resolve(node[2][i]); });
    return out;
  };
  return packed.roots.map(build);
}
