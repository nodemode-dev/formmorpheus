// Add Effect from the Sequencer and Channels (as in Schematic): one command per registered effect, adding its lane to
// the picked block at the Playhead, collapsed. The Sequencer's block menu gets them as a submenu here; Channels puts
// the same commands in its layer and channel menus (app/features/interfaces.ts, EFFECT_MENU).
import type { FeatureKit } from '../feature-kit';
import type { MenuItem } from '../../ui/menu';
import { allEffects, fxKind } from '../../engine/fx/registry';
import { innerBase, updateAny } from '../../engine/group-inner-ops';
import { ensureLane } from '../../ui/action-menu';
import { groupCtx } from '../../engine/group-ctx';
import { findContent } from '../../engine/transform';
import type { Content } from '../../engine/types';

export const effectAddId = (id: string): string => `fx-add-${id}`;

export function effectMenu(): MenuItem {
  return { label: 'Add Effect', items: allEffects().map((e) => effectAddId(e.id)) };
}

export function installEffectAdd(kit: FeatureKit): void {
  const { engine, commands } = kit;
  /** The picked block (a part picked inside a group first) and the Playhead in its own frames. */
  const target = (): { c: Content; local: number } | null => {
    const m = engine.movie;
    if (!m) return null;
    const id = groupCtx.picked ?? (engine.selected.length === 1 ? engine.selected[0].id : null);
    const c = id ? findContent(m, id) : null;
    if (!c) return null;
    const base = groupCtx.picked ? innerBase(m.tracks, c.id) : 0;
    const local = Math.max(0, Math.min(c.duration - 1, engine.frame - base - c.start));
    return { c, local };
  };
  commands.add(...allEffects().map((e) => ({
    id: effectAddId(e.id), label: e.label, mutates: true, group: 'Animate',
    enabled: () => { const at = target(); return !!at && !(at.c.keys ?? []).some((l) => l.kind === fxKind(e.id)); },
    run: () => {
      const at = target();
      if (!at) return;
      engine.run('Add effect', (m) => updateAny(m, at.c.id, (cc) => ensureLane(cc, fxKind(e.id), at.local, m.addKeyAtStart, 'linear')));
    },
  })));
  kit.contentSubmenu('sun', 'Add Effect', allEffects().map((e) => effectAddId(e.id)));
}
