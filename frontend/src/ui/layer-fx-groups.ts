// The layer effects and how Add Effect files them: Deform (Warp, Distort, Mesh, Bones, which were under Move & Scale) and
// the registry effects by what they do. The Sequencer, Channels and Schematic menus, the Action menu's Filter list and
// the Build panel's Layer FX tab all read this order. Pure data, no DOM.
import { allEffects, fxKind } from '../engine/fx/registry';
import { kindSpec } from '../engine/keys';
import type { KeyKind } from '../engine/types';
import '../engine/fx';

export type DeformKind = 'warp' | 'distort' | 'mesh' | 'bones';
export const DEFORM: readonly DeformKind[] = ['warp', 'distort', 'mesh', 'bones'];
export const isDeform = (id: string): id is DeformKind => (DEFORM as readonly string[]).includes(id);

/** `rest`: registry effects no group names land here. */
interface GroupDef { title: string; ids: string[]; rest?: boolean }

const GROUPS: GroupDef[] = [
  { title: 'Deform', ids: [...DEFORM] },
  { title: 'Color', ids: ['colorcorrect', 'colorfilter', 'hueshift', 'gradmap'] },
  { title: 'Blur and Sharpen', ids: ['gblur', 'dirblur', 'radblur', 'motionblur', 'unsharp'] },
  { title: 'Light and Shadow', ids: ['glow', 'shadow', 'vignette'] },
  { title: 'Stylize', rest: true, ids: ['outline', 'pixelate', 'halftone', 'chromatic', 'glitch', 'ripple', 'mirror', 'kaleido'] },
  { title: 'Keying', ids: ['chromakey', 'lumakey'] },
];

/** One layer effect: `id` is the registry id or the deform kind; `kind` is its lane. */
export interface LayerFx { id: string; kind: KeyKind; label: string; icon: string }
export interface LayerFxGroup { title: string; items: LayerFx[] }

let cached: LayerFxGroup[] | null = null;

export function layerFxGroups(): LayerFxGroup[] {
  if (cached) return cached;
  const known = new Set(allEffects().map((e) => e.id));
  const named = new Set(GROUPS.flatMap((g) => g.ids));
  const item = (id: string): LayerFx => {
    const kind = isDeform(id) ? id : fxKind(id);
    const spec = kindSpec(kind);
    return { id, kind, label: spec.label, icon: spec.icon };
  };
  cached = GROUPS.map((g) => {
    const ids = g.ids.filter((id) => isDeform(id) || known.has(id));
    if (g.rest) for (const id of known) if (!named.has(id)) ids.push(id);
    return { title: g.title, items: ids.map(item) };
  }).filter((g) => g.items.length > 0);
  return cached;
}

export const layerFxAll = (): LayerFx[] => layerFxGroups().flatMap((g) => g.items);
