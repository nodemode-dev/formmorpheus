// Copy Keys, Cut Keys and Paste Keys, one set for Channels, the Sequencer and the Graph, and what Ctrl+C, Ctrl+X and
// Ctrl+V mean beside the clipboard of blocks: the keys while some are picked, and on a paste whatever was copied last.
import type { FeatureKit } from '../feature-kit';
import { deleteKeys, type KeyRef } from '../../engine/key-select-ops';
import { groupCtx } from '../../engine/group-ctx';
import { trackById } from '../../engine/layer-ops';
import { findContent } from '../../engine/transform';
import type { Content } from '../../engine/types';
import type { FrameGrid } from '../../ui/frames-grid';
import { deletePointKeys } from '../../ui/frames-points';
import { keyClips, keysOf, type Keys } from '../../ui/key-clipboard';
import { blockMenu, keyChosen } from '../../ui/key-state';

export interface KeyViews {
  grid: FrameGrid;
  /** Whether Channels is the key view on show (the Sequencer is otherwise). */
  channels: () => boolean;
  /** The block Channels and the Sequencer work on: the picked one under the Playhead, else the active layer's there. */
  target: () => Content | null;
  /** The keys of the channel whose menu is open, when none of them is picked. */
  channelKeys: () => KeyRef[] | null;
  /** The layer whose menu is open. */
  layer: () => string | null;
}

export function installKeyClip(kit: FeatureKit, v: KeyViews): void {
  const { engine, commands, graph } = kit, { grid } = v;

  /** The keys picked in the view on show. */
  const picked = (): Keys => (v.channels() ? { keys: grid.pickedKeys, points: grid.pickedPoints } : { keys: engine.mode === 'compose' ? [] : keyChosen.all(), points: [] });
  const any = (k: Keys): boolean => k.keys.length + k.points.length > 0;
  /** What Copy Keys takes: the picked keys, or with none picked all keys of the picked blocks; on a channel's own menu, that channel's. */
  const held = (): Keys => {
    const chan = v.channelKeys();
    if (chan) return { keys: chan, points: [] };
    const now = picked(), m = engine.movie;
    if (any(now) || !m) return now;
    const part = groupCtx.picked ? findContent(m, groupCtx.picked) : null;
    const all = (part ? [part] : engine.selected).map(keysOf);
    return { keys: all.flatMap((k) => k.keys), points: all.flatMap((k) => k.points) };
  };
  const has = (): boolean => (graph.isShown ? !!graph.picked : any(held()));
  const some = (): boolean => (graph.isShown ? !!graph.picked : any(picked()));

  const copy = (): boolean => {
    const id = graph.shownId, clip = graph.isShown ? graph.copyPicked() : null;
    if (graph.isShown) { if (id && clip) keyClips.copyClip(engine, id, clip); return !!clip; }
    const k = held();
    return keyClips.copy(engine, k.keys, k.points);
  };
  const cut = (): void => {
    if (graph.isShown) { if (copy()) graph.deletePicked(); return; }
    const k = picked();
    if (!copy() || !engine.run('Cut Keys', (m) => deletePointKeys(deleteKeys(m, k.keys), k.points))) return;
    if (v.channels()) { grid.clearKey(); grid.clearPoint(); } else keyChosen.clear();
  };
  /** The blocks a paste is meant for: the part picked in a group, else the block picked at the Playhead (every picked one for the keys of several). */
  const aims = (): string[] => {
    if (graph.isShown) return graph.shownId ? [graph.shownId] : [];
    const m = engine.movie, sel = engine.selection.content, layer = v.layer(), on = m && layer ? trackById(m, layer)?.content : null;
    // the menu of a layer with nothing picked on it means that layer, also where it has no block
    if (on && !on.some((c) => c.id === groupCtx.picked || sel.includes(c.id))) return [on[0]?.id ?? ''];
    // nothing else was picked since the copy: the keys belong where they came from
    if (!on && keyClips.samePick(engine)) return [];
    if (groupCtx.picked) return [groupCtx.picked];
    if (sel.length > 1 && keyClips.several) return [...sel];
    const c = v.target() ?? engine.selected[0];
    return c ? [c.id] : [];
  };
  const paste = (): void => {
    const chan = v.channels(), got = keyClips.paste(engine, aims(), chan && !graph.isShown ? grid.pickedPoint : null);
    if (!got || graph.isShown) return;
    // the pasted keys are the pick, to move or ease them at once
    if (chan) { grid.setPickedKeys(got.keys); grid.setPickedPoints(got.points); } else keyChosen.pick(got.keys);
  };

  commands.add(
    {
      id: 'frames-copy-keys', label: 'Copy Keys', icon: 'copyKey', enabled: has, group: 'Animate',
      description: 'Copies every picked key, on any number of blocks, layers and groups. With no key picked, all keys of the picked block, and of what is inside it when it is a group.',
      run: () => { copy(); },
    },
    {
      id: 'frames-cut-keys', label: 'Cut Keys', icon: 'cutKey', enabled: some, mutates: true, group: 'Animate',
      description: 'Copies every picked key and takes it off its block.',
      run: cut,
    },
    {
      id: 'frames-paste-keys', label: 'Paste Keys', icon: 'pasteKey', enabled: () => keyClips.size > 0 && !!engine.movie, mutates: true, group: 'Animate',
      description: 'Puts the copied keys at the Playhead. The keys of one block go on the picked block. The keys of several go back on their own blocks, or on the parts of a picked group that have the same names.',
      run: paste,
    },
  );

  // the element last pressed is in the Timeline, whatever block was picked by that press
  const inTimeline = (at: Element | null): boolean => !!at?.closest('.fm-tl-host, .fm-fr-grid');
  kit.editTarget((act, _at, last) => {
    if (blockMenu.open) return undefined;
    if (act === 'paste') return keyClips.latest(engine) ? 'frames-paste-keys' : undefined;
    if (!inTimeline(last) || !some()) return undefined;
    if (act === 'copy') return 'frames-copy-keys';
    if (act === 'cut') return 'frames-cut-keys';
    // the Sequencer's own Delete Chosen Keys comes after every view (app.ts)
    if (act === 'delete') return graph.isShown || v.channels() ? 'frames-delete-key' : undefined;
    return graph.isShown ? null : undefined;
  });
}
