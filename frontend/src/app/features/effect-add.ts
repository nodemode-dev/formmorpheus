// Add Effect from the Sequencer and Channels (as in Schematic): one command per registered effect, adding its lane to
// the picked block at the Playhead, collapsed, and Warp, Distort, Mesh and Bones, which open their Stage tools. The
// Sequencer's block menu gets them as a submenu here; Channels puts the same commands in its layer and channel menus
// (app/features/interfaces.ts), and the Build panel's Layer FX tab runs them too.
import type { FeatureKit } from '../feature-kit';
import type { MenuItem } from '../../ui/menu';
import { allEffects, fxKind } from '../../engine/fx/registry';
import { innerBase, updateAny } from '../../engine/group-inner-ops';
import { ensureLane } from '../../ui/action-menu';
import { groupCtx } from '../../engine/group-ctx';
import { spanOf } from '../../engine/span';
import { findContent } from '../../engine/transform';
import type { Content, KeyKind } from '../../engine/types';
import type { Engine } from '../../engine/engine';
import { kindSpec, laneOf } from '../../engine/keys';
import { DEFORM, layerFxGroups, type DeformKind } from '../../ui/layer-fx-groups';
import { warpMode } from '../../ui/warp-view';
import { bonesMode } from '../../ui/bones-view';
import { meshMode, openMesh } from '../../ui/mesh-view';

export const effectAddId = (id: string): string => `fx-add-${id}`;

/** Every Add Effect command id in the groups' order, with '-' between groups when `seps`. */
export function effectIds(seps: boolean, idOf: (id: string) => string = effectAddId): string[] {
  return layerFxGroups().flatMap((g, i) => [...(seps && i ? ['-'] : []), ...g.items.map((x) => idOf(x.id))]);
}

export function effectMenu(): MenuItem {
  return { label: 'Add Effect', items: effectIds(true) };
}

/** Opens a kind's card on the Action menu (the Timeline listens) for the one picked block `c`, or the part picked in a
 *  group: `add` keys it at the Playhead first, as the menu's rows do. The card lives in Keyframe mode with the Playhead
 *  on the block, so Compose (and Perform, for a part) switches to Keyframe and the Playhead goes onto the block first.
 *  Bones and Mesh open their own cards on the Stage. */
export function openEffectCard(engine: Engine, c: Content, kind: KeyKind, add: boolean): void {
  if (engine.mode === 'compose' || (engine.mode === 'perform' && groupCtx.picked)) engine.setMode('keyframe');
  const at = engine.movie ? spanOf(engine.movie, c.id) : null;
  if (at && (engine.frame < at.from || engine.frame >= at.to)) engine.seek(Math.max(at.from, Math.min(at.to - 1, engine.frame)));
  if (kind === 'bones') { warpMode.set(null); meshMode.open(null); bonesMode.open(c.id); return; }
  if (kind === 'mesh') { warpMode.set(null); bonesMode.open(null); openMesh(engine); return; }
  document.dispatchEvent(new CustomEvent('fm:effect-card', { detail: { kind, add } }));
}

/** Why the deform kind cannot go on what is picked now, or null when it can (Bones work on one picked block, Warp, Distort and Mesh on a part picked in a group too). */
export function deformBlock(engine: Engine, kind: DeformKind): { c: Content; why: null } | { c: Content | null; why: string } {
  const c = effectTarget(engine)?.c ?? null;
  if (!c || (kind === 'bones' && groupCtx.picked)) return { c, why: kind === 'bones' ? 'Pick one block on the Timeline (not a layer inside a group) for {kind}.' : 'Pick a layer or block on the Timeline or the Stage, then tap an effect to add it at the Playhead.' };
  if (c.kind === 'audio') return { c, why: 'A sound has no picture for {kind}.' };
  if (kind !== 'bones' && c.kind === 'adjust') return { c, why: '{kind} needs a picture, and an adjustment layer has none.' };
  return { c, why: null };
}

/** Warp, Distort, Mesh and Bones open their own Stage tools, as their rows in the Action menu did; the Playhead goes onto the block first. */
export function startDeform(engine: Engine, kind: DeformKind, add: boolean): boolean {
  const { c, why } = deformBlock(engine, kind);
  if (why !== null || !c) return false;
  openEffectCard(engine, c, kind, add);
  return true;
}

/** The picked block (a part picked inside a group first) and the Playhead in its own frames. */
export function effectTarget(engine: Engine): { c: Content; local: number } | null {
  const m = engine.movie;
  if (!m) return null;
  const id = groupCtx.picked ?? (engine.selected.length === 1 ? engine.selected[0].id : null);
  const c = id ? findContent(m, id) : null;
  if (!c) return null;
  const base = groupCtx.picked ? innerBase(m.tracks, c.id) : 0;
  const local = Math.max(0, Math.min(c.duration - 1, engine.frame - base - c.start));
  return { c, local };
}

export function installEffectAdd(kit: FeatureKit): void {
  const { engine, commands } = kit;
  const target = (): { c: Content; local: number } | null => effectTarget(engine);
  commands.add(...allEffects().map((e) => ({
    id: effectAddId(e.id), label: e.label, mutates: true, group: 'Animate',
    enabled: () => { const at = target(); return !!at && !(at.c.keys ?? []).some((l) => l.kind === fxKind(e.id)); },
    run: () => {
      const at = target();
      if (!at) return;
      engine.run('Add effect', (m) => updateAny(m, at.c.id, (cc) => ensureLane(cc, fxKind(e.id), at.local, m.addKeyAtStart, 'linear')));
    },
  })));
  commands.add(...DEFORM.map((kind) => ({
    id: effectAddId(kind), label: kindSpec(kind).label, mutates: true, group: 'Animate',
    enabled: () => { const d = deformBlock(engine, kind); return d.why === null && !laneOf(d.c, kind); },
    run: () => { startDeform(engine, kind, true); },
  })));
  kit.contentSubmenu('sun', 'Add Effect', effectIds(false));
}
