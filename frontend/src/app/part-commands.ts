// What can be done to a part picked inside a group (groupCtx.picked), as commands, so the Channels, Layers and
// Sequencer menus offer the same items and Mod+B splits a part as it splits a top-level block.
import type { Engine } from '../engine/engine';
import { groupCtx } from '../engine/group-ctx';
import * as groupInner from '../engine/group-inner-ops';
import { end, locate } from '../engine/model';
import * as ops from '../engine/ops';
import { localFrame } from '../engine/span';
import { findContent } from '../engine/transform';
import type { Content } from '../engine/types';
import type { Command } from '../ui/commands';

/** The picked part, with the frame of its own tracks the Playhead is on. */
function partAt(engine: Engine): { c: Content; local: number } | null {
  const m = engine.movie, id = groupCtx.picked;
  const c = m && id ? findContent(m, id) : null;
  return m && c ? { c, local: localFrame(m, c.id, engine.frame) } : null;
}

/** Whether the Playhead is inside the picked part, or else inside a picked top-level block. */
export function canSplit(engine: Engine): boolean {
  if (engine.editLocked) return false;
  const p = partAt(engine);
  if (p) return p.local > p.c.start && p.local < end(p.c);
  return engine.selected.some((c) => engine.isOver(c) && engine.frame > c.start);
}

/** Splits the picked part at the Playhead, at any depth of groups; else the picked top-level block under it. */
export function splitAtPlayhead(engine: Engine): void {
  const p = partAt(engine);
  if (p) {
    if (p.local <= p.c.start || p.local >= end(p.c)) return;
    engine.run('Split at Playhead', (m) => groupInner.splitInner(m, p.c.id, p.local));
    return;
  }
  const c = engine.selected.find((x) => engine.isOver(x) && engine.frame > x.start);
  if (c) engine.run('Split at Playhead', (m) => { const r = ops.splitContent(m, c.id, engine.frame); return { movie: r.movie, select: [r.right] }; });
}

/** `askDelete` deletes blocks by id, asking first when the preference says so. */
export function partCommands(engine: Engine, askDelete: (ids: string[]) => Promise<void>): Command[] {
  const picked = (): boolean => !!partAt(engine) && !engine.editLocked;
  return [
    {
      id: 'part-hide', label: () => (partAt(engine)?.c.hidden ? 'Show Part' : 'Hide Part'), group: 'Edit', enabled: picked,
      run: () => {
        const p = partAt(engine);
        if (!p) return;
        engine.run(p.c.hidden ? 'Show Content' : 'Hide Content', (m) => groupInner.updateInner(m, p.c.id, (x) => { const n: Content = { ...x }; if (x.hidden) delete n.hidden; else n.hidden = true; return n; }));
      },
    },
    {
      id: 'part-move-out', label: 'Move out of group', group: 'Edit', enabled: picked,
      run: () => {
        const p = partAt(engine), m = engine.movie;
        const outer = m && p ? groupInner.outerGroup(m.tracks, p.c.id) : null;
        const at = m && outer ? locate(m, outer.id) : null;
        if (!m || !p || !at) return;
        // it keeps its place in time: the movie frame of its start, through every group around it
        const frame = Math.max(0, p.c.start + (engine.frame - p.local));
        engine.run('Move out of group', (mv) => groupInner.moveOutOfGroup(mv, p.c.id, at.trackIndex, true, frame));
        groupCtx.picked = null;
      },
    },
    {
      id: 'part-delete', label: 'Delete Part', group: 'Edit', enabled: picked,
      run: () => {
        const p = partAt(engine);
        if (p) void askDelete([p.c.id]);
      },
    },
  ];
}
