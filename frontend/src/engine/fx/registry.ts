// The effects are the shared library's (@formai/vector/fx): the same registry, effects, CPU maths and GPU passes every
// Form app can use. Here each one becomes a lane kind, `fx:<id>`, so it can be keyed on the Timeline. An effect of
// FormMorpheus's own (motion-blur.ts) registers the same way. Pure, no DOM.
import { channelsOf, onEffect, type Effect } from '@formai/vector/fx/registry';
import { registerKind, type KindSpec } from '../keys';
import type { KeyKind } from '../types';

export * from '@formai/vector/fx/registry';

export const FX_PREFIX = 'fx:';

export function fxKind(id: string): KeyKind { return (FX_PREFIX + id) as KeyKind; }

function specOf(e: Effect): KindSpec {
  return {
    kind: fxKind(e.id),
    label: e.label,
    group: 'filter',
    icon: e.icon,
    fx: true,
    custom: e.custom,
    channels: channelsOf(e),
    options: e.options?.map((q) => ({ id: q.id, label: q.label, ...(q.choices ? { choices: q.choices } : {}), def: q.def, ...(q.hidden ? { hidden: true } : {}) })),
  };
}

onEffect((e) => registerKind(specOf(e)));
