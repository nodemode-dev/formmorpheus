// The loop commands of the Keyframe tools menu, the key menus and the search: a loop on the picked keys, or with none
// picked on the last key of every lane of the selected blocks.
import type { Engine } from '../engine/engine';
import { lastKeys } from '../engine/key-loops';
import type { Command } from '../ui/commands';
import { canWrite, isLooping, LOOP_KINDS, loopingOf, loopOptions, loopPick, unloopPick, writePick, type LoopPick } from '../ui/key-loop';
import { keyChosen } from '../ui/key-state';

let source: (() => LoopPick | null) | null = null;
/** Another place keys are picked in (the frame grid, the Graph); null from it leaves the pick to the Timeline. */
export function setLoopSource(fn: () => LoopPick | null): void { source = fn; }

/** The keys a loop command goes to now. */
export function pickedLoops(engine: Engine): LoopPick {
  const there = source?.();
  if (there) return there;
  if (keyChosen.size) return { refs: keyChosen.ids().flatMap((id) => keyChosen.refs(id).map((r) => ({ id, ...r }))) };
  return { refs: engine.selected.flatMap(lastKeys) };
}

const IDS = { repeat: 'keys-loop', add: 'keys-cycle', pingpong: 'keys-pingpong' } as const;

/** What a Loop menu lists. */
export const LOOP_ITEMS = ['keys-loop', 'keys-cycle', 'keys-pingpong', '-', 'keys-loop-options', 'keys-loop-write', 'keys-loop-off'];

export function keyLoopCommands(engine: Engine): Command[] {
  const pick = (): LoopPick => pickedLoops(engine), at = (): ReturnType<typeof loopingOf> => loopingOf(engine.movie, pick());
  return [
    ...LOOP_KINDS.map((k): Command => ({
      id: IDS[k.mode], label: k.label, description: k.about, enabled: () => !!at(), checked: () => at()?.loop?.mode === k.mode, mutates: true, group: 'Animate',
      run: () => loopPick(engine, pick(), k.mode),
    })),
    {
      id: 'keys-loop-options', label: 'Loop Options', enabled: () => !!at(), mutates: true, group: 'Animate',
      description: 'The kind of loop and where it starts: at the first key, a number of frames before the key (relative, so it goes along when the key is moved) or on a fixed frame (absolute).',
      run: () => { void loopOptions(engine, pick()); },
    },
    {
      id: 'keys-loop-write', label: 'Write Loop as Keys', enabled: () => canWrite(engine.movie, pick()), mutates: true, group: 'Animate',
      description: 'Puts the keys of every pass on the Timeline to the end of the block, to change them one by one.',
      run: () => writePick(engine, pick()),
    },
    {
      id: 'keys-loop-off', label: 'Remove Loop', enabled: () => isLooping(engine.movie, pick()), mutates: true, group: 'Animate',
      description: 'The value holds after the last key again.',
      run: () => unloopPick(engine, pick()),
    },
  ];
}
