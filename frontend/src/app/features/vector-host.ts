// What the Vector studio asks of the movie (ui/vec-studio/studio.ts StudioHost), filled from the formvector adapter:
// where the open block sits on the Stage, keeping the library on its drawing, and the drawing-by-drawing animation
// steps (step, hold, reverse, in-betweens, point keys) that stay FormMorpheus's own.
import type { Engine } from '../../engine/engine';
import { blockLocal, blockMatrix, bindDrawing, docForFrame, type DrawingBinding } from '../../engine/formvector-adapter';
import { findContent } from '../../engine/transform';
import type { Movie } from '../../engine/types';
import { editDrawing, reverseDrawings, setHold, updateItem, vecStarts, withDoc } from '../../engine/vector-doc';
import { insertInbetweens, type TweenEase } from '../../engine/vector-inbetween';
import { isAnimated, poseLayers, removeKey } from '../../engine/vector-keys';
import { docFor, drawingAt } from '../../engine/vector-render';
import { boilKeyAt, setBoilKeys } from '../../engine/vector-boil';
import { updateAny } from '../../engine/group-inner-ops';
import type { StageView } from '../../ui/stage-view';
import type { StudioHost } from '../../ui/vec-studio/studio';

const EASES = new Set<TweenEase>(['linear', 'in', 'out', 'inout']);

export function studioHost(engine: Engine, stage: StageView, drawing: (copy: boolean) => void): StudioHost {
  let binding: DrawingBinding | null = null;
  let anim = false;
  const at = (id: string) => {
    const m = engine.movie, c = m ? findContent(m, id) : null;
    if (!m || !c?.vec) return null;
    const local = blockLocal(m, id, engine.frame);
    if (local < 0 || local >= c.duration) return null;
    const d = drawingAt(c, local);
    return d ? { m, c, local, d } : null;
  };
  return {
    matrix: (id) => { const v = stage.currentView; return v ? blockMatrix(engine, id, v) : null; },
    bind: (lib, id) => {
      binding?.unbind();
      const b = bindDrawing(lib, engine, id, { animatePoints: anim });
      binding = b;
      return () => { b.unbind(); if (binding === b) binding = null; };
    },
    skip: (id, over) => stage.skipContent(id, over),
    blockAt: (e) => stage.blockAt(e),
    drawings: (id) => { const a = at(id); return a ? { index: a.d.index, count: a.d.vec.frames.length, hold: a.d.vec.frames[a.d.index].hold } : null; },
    docAt: (id, offset) => {
      const a = at(id);
      if (!a) return null;
      if (!offset) return docForFrame(a.m, id, engine.frame);
      const f = a.d.vec.frames[a.d.index + offset];
      return f ? docFor(a.d.vec, poseLayers(f.layers, 0), a.m as Movie) : null;
    },
    step: (id, dir) => {
      const a = at(id);
      if (!a) return;
      const j = a.d.index + dir;
      if (j < 0 || j >= a.d.vec.frames.length) return;
      engine.seek(Math.max(0, engine.frame - a.local + vecStarts(a.d.vec)[j] - a.c.offset));
    },
    hold: (id, delta) => { const a = at(id); if (a) engine.run('Hold Drawing', (m) => withDoc(m, id, (d) => setHold(d, a.d.index, d.frames[a.d.index].hold + delta))); },
    reverse: (id) => { if (at(id)) engine.run('Reverse Drawings', (m) => withDoc(m, id, reverseDrawings)); },
    inbetween: (id, count, ease) => {
      const a = at(id);
      if (!a) return;
      const next = insertInbetweens(a.d.vec, a.d.index, Math.max(1, Math.round(count)), EASES.has(ease as TweenEase) ? (ease as TweenEase) : 'linear');
      if (next) engine.run('In-between', (m) => withDoc(m, id, () => next));
    },
    newDrawing: (copy) => drawing(copy),
    get animPoints() { return anim; },
    set animPoints(on: boolean) { anim = on; if (binding) binding.animatePoints = on; },
    unkey: (id, nodeIds) => {
      const a = at(id);
      if (!a || !nodeIds.length) return;
      engine.run('Remove Point Key', (m) => editDrawing(m, id, a.d.index, (f) => nodeIds.reduce((acc, nid) => updateItem(acc, nid, (n) => (isAnimated(n) ? removeKey(n, a.d.t) : n)), f)));
    },
    boilKey: (id, start, nodeIds) => {
      const a = at(id);
      if (!a) return;
      engine.run(start ? 'Line boil Start' : 'Line boil Stop', (m) => updateAny(m, id, (c) => setBoilKeys(c, a.local, start, a.d.index, nodeIds)));
    },
    boilAt: (id, nodeIds) => { const a = at(id); return a ? boilKeyAt(a.c, a.local, a.d.vec.frames[a.d.index].layers, nodeIds) : null; },
    zoomAt: (factor, sx, sy) => stage.nav.zoomAt(factor, sx, sy),
    panBy: (dx, dy) => stage.nav.panBy(dx, dy),
    rotateBy: (rad) => stage.nav.rotateBy(rad),
  };
}
