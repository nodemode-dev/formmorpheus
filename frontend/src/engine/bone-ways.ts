// Every bone holds what it moves in a way of its own (Bone.how), and what it moves can be picked by hand (Bind.bones).
// Here the bones that hold one thing together, a drawing, a layer, a shape or a whole picture, are made into the one
// binding it is bent by. Pure; what a rig without either does is left exactly as it was.
import type { Bind, Bone } from './types';

export type Way = NonNullable<Bind['how']>;

export const POLYS_DEFAULT = 400;
export const POLYS_MIN = 2;
export const POLYS_MAX = 8000;
export const polysOf = (b: Pick<Bind, 'polys'> | undefined): number => { const n = b?.polys; return n !== undefined && Number.isFinite(n) ? Math.min(POLYS_MAX, Math.max(POLYS_MIN, Math.round(n))) : POLYS_DEFAULT; };

/** In place of a bone: none holds it, so it stays as it is while the bones move. */
export const STILL = -2;

/** Whether any bone has a way of its own. */
export const ownWays = (bones: readonly Bone[]): boolean => bones.some((b) => b.how !== undefined);

/** The bones that were picked by hand: 1 for each that holds it. `grip`: the bones that can hold anything. */
export const listed = (bones: readonly Bone[], list: Readonly<Record<string, boolean>>, grip: ArrayLike<unknown> | null = null): Uint8Array => Uint8Array.from(bones, (b, i) => +(list[b.id] === true && (!grip || !!grip[i])));

/** The bones that were taken away by hand: what was painted for them counts no more. */
export const letGo = (list: Readonly<Record<string, boolean>> | undefined): ReadonlySet<string> => new Set(Object.entries(list ?? {}).filter(([, on]) => !on).map(([id]) => id));

/** What the bones that hold one thing make of it together. */
export interface Together {
  /** The bone all of it goes with, never bent; -1 when they share it, STILL when none holds it. */
  sole: number;
  /** Their ways as one binding, with what was painted and given by hand on the thing itself. */
  bind: Bind | undefined;
  /** 1 for each bone that keeps the part nearest to it in one piece beside others that blend; null when none does. */
  solid: Uint8Array | null;
}

/**
 * One binding of the ways of several bones. One Rigid bone has all of it. Several that do not blend (Rigid, By Point) share
 * it out point by point. Where some blend, the thing is blended, on a mesh of its own when one of them has Mesh, and the
 * others keep what lies nearest to them. `bind`: how the thing itself is bound, for bones with no way of their own.
 */
export function together(bones: readonly Bone[], bind: Bind | undefined, on: ArrayLike<number | boolean>): Together {
  const solid = new Uint8Array(bones.length), { how: _h, bone: _b, polys: _p, bones: _l, ...rest } = bind ?? {};
  let n = 0, last = -1, whole = false, blends = 0, meshes = 0, sum = 0, set = false;
  bones.forEach((b, i) => {
    if (!on[i]) return;
    const how = b.how ?? bind?.how ?? 'weight';
    n++; last = i;
    if (how === 'rigid') whole = true;
    if (how === 'rigid' || how === 'point') { solid[i] = 1; return; }
    blends++;
    if (how !== 'mesh') return;
    meshes++;
    // the number set on the bone, else the one it would have
    sum += polysOf(b.polys !== undefined ? b : bind);
    if (b.polys !== undefined) set = true;
  });
  if (!n) return { sole: STILL, bind, solid: null };
  if (n === 1 && whole) return { sole: last, bind: { ...rest, how: 'rigid', bone: bones[last].id }, solid: null };
  if (!blends) return { sole: -1, bind: { ...rest, how: 'point' }, solid: null };
  const polys = set ? Math.round(sum / meshes) : bind?.polys;
  // a binding that said nothing goes on saying nothing, so that the picture keeps the mesh it had
  return { sole: -1, bind: meshes ? { ...rest, how: 'mesh', ...(polys !== undefined ? { polys } : {}) } : { ...rest, ...(bind?.how ? { how: 'weight' as const } : {}) }, solid: solid.includes(1) ? solid : null };
}

/** The bones for a rig whose ways were put together: none has a way of its own any more, and the solid ones are stiff. */
export const asOne = (bones: Bone[], solid: Uint8Array | null): Bone[] => bones.map((b, i) => { const { how: _h, polys: _p, ...rest } = b; return solid?.[i] ? { ...rest, stiff: true } : rest; });
