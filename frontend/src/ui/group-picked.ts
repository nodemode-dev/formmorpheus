// Group and Ungroup on what is picked, at any depth: blocks on the movie's own layers, or layers inside a group
// (the active one and the ones Ctrl- or Shift-picked beside it). Only the picked ones move into the new group, which
// stays inside the group they were in, with its own keys. Every menu, Mod+G and Shift+Mod+G come through here.
import type { Engine } from '../engine/engine';
import { groupCtx } from '../engine/group-ctx';
import * as groupInner from '../engine/group-inner-ops';
import { layerBase, listOf } from '../engine/layer-ops';
import * as ops from '../engine/ops';
import { findContent } from '../engine/transform';
import type { Content, Movie, Track } from '../engine/types';
import { layerPick } from './layer-pick';

/** The block of a layer at the Playhead, else its first. */
function blockOn(m: Movie, tr: Track, frame: number): Content | undefined {
  const f = frame - layerBase(m, tr.id);
  return tr.content.find((c) => f >= c.start && f < c.start + c.duration) ?? tr.content[0];
}

/** The ids Group takes, or why it cannot: picks from different groups have no one place for the new group. */
export function groupTargets(engine: Engine): { ids: string[]; mixed: boolean } {
  const m = engine.movie, part = groupCtx.picked;
  if (!m) return { ids: [], mixed: false };
  const more = layerPick.ids();
  if (!part) {
    const ids = engine.selection.content.slice();
    return { ids, mixed: more.some((id) => !m.tracks.some((t) => t.id === id) && !!listOf(m.tracks, id)) };
  }
  const home = groupInner.ownerGroup(m.tracks, part);
  if (!home) return { ids: [], mixed: false };
  const ids = [part];
  let mixed = false;
  for (const id of more) {
    const at = listOf(m.tracks, id), tr = at?.list.find((x) => x.id === id);
    if (!tr) continue;
    if (at?.group?.id !== home.id) { mixed = true; continue; }
    const c = blockOn(m, tr, engine.frame);
    if (c && !ids.includes(c.id)) ids.push(c.id);
  }
  return { ids, mixed };
}

export function groupPicked(engine: Engine): void {
  const { ids, mixed } = groupTargets(engine);
  if (mixed) { engine.notice('The picked layers are in different groups. Pick layers of one group to group them.', 'error'); return; }
  if (!ids.length) return;
  const done = engine.run('Group', (m) => {
    let made = '';
    const movie = groupInner.withinOwner(m, ids[0], (mv) => { const r = ops.groupContent(mv, ids); made = r.group; return r.movie; });
    return { movie, select: [made] };
  });
  if (done) layerPick.clear();
}

/** The group Ungroup takes apart: the part picked inside a group when it is one, else the one selected block. */
export function ungroupTarget(engine: Engine): Content | null {
  const m = engine.movie;
  if (!m) return null;
  const c = groupCtx.picked ? findContent(m, groupCtx.picked) : engine.selected.length === 1 ? engine.selected[0] : null;
  return c?.kind === 'group' ? c : null;
}

export function ungroupPicked(engine: Engine): void {
  const g = ungroupTarget(engine);
  if (!g) return;
  let lost = false;
  const done = engine.run('Ungroup', (m) => {
    let ids: string[] = [];
    const inside = !m.tracks.some((t) => t.content.some((c) => c.id === g.id));
    const movie = groupInner.withinOwner(m, g.id, (mv) => { const r = ops.ungroupContent(mv, g.id); ids = r.ids; lost = r.lost; return r.movie; });
    // inside a group one part is picked at a time
    return { movie, select: inside ? ids.slice(0, 1) : ids };
  });
  if (done && lost) engine.notice('Some of the group\'s own settings, keys or effects did not carry over to its blocks. Undo brings the group back.');
  layerPick.clear();
}
