// A pick made from a list (the Layers and Objects panels, the Timeline's layer names) brings the Playhead to what was
// picked, by the rule chosen in Settings, so the Stage shows it.
import type { Engine } from '../engine/engine';
import { blockOfLayer, followFrame, spanOf } from '../engine/span';
import { pickPlayhead } from './workflow-prefs';

/** `id`: the picked block (at any depth); with none, `trackId`: the picked layer, meaning its block nearest the Playhead. */
export function followPick(engine: Engine, id: string | null, trackId: string | null = null): void {
  const m = engine.movie;
  if (!m) return;
  const block = id ?? (trackId ? blockOfLayer(m, trackId, engine.frame)?.id ?? null : null);
  const span = block ? spanOf(m, block) : null;
  if (!span) return;
  const f = followFrame(span, engine.frame, pickPlayhead());
  if (f === null) return;
  if (engine.playing) engine.stop();
  engine.seek(f);
}
