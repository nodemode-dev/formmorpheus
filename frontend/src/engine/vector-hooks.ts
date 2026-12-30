// How the renderer, the ink bounds and Stage picking reach Vector drawings without importing formvector themselves:
// engine/vector-render.ts fills these when it loads (the app loads it at boot), so the engine's core modules stay
// free of the library's curve kernel, whose paper.js needs a real canvas the moment it is imported. Pure; no DOM.
import type { PartFit } from './bone-parts';
import type { Carry } from './mesh-draw';
import type { Content, KeyKind, Movie, Pose, Rig } from './types';
import type { Moved, ShapeHeld, ShapeMap } from './vector-bones';

/** x0, y0, x1, y1 in movie pixels. */
export type Box4 = [number, number, number, number];

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** The bones of the group a drawing sits in, as they lie in the drawing's own space (engine/bone-parts.ts). */
export interface GroupBones { rig: Rig; moved: Moved }

export const vectorHooks: {
  /** `pose`: how the block's bones stand, when they bend its shapes. `held`: the bones of its group, when those do.
   *  `seen`: how the drawing lies on the Stage, for even lines, when the canvas's own transform does not say it.
   *  `after`: what bends its paths after its bones and Mesh, instead of its own Warp or Distort alone. */
  draw: ((ctx: Ctx, c: Content, local: number, movie?: Movie, pose?: Pose | null, held?: GroupBones | null, seen?: readonly number[] | null, after?: Carry[]) => void) | null;
  box: ((c: Content, local: number) => Box4 | null) | null;
  paints: ((c: Content, local: number, x: number, y: number, slop: number) => boolean) | null;
  /** The name of the object a Line boil lane is for, or '' (engine/vector-boil.ts boilName). */
  whose: ((c: Content, kind: KeyKind) => string) | null;
  /** x, y as posed, x, y at rest and the weight of bone index `bone`, for every point of a drawing with bones (engine/vector-bones.ts); `ids` takes the points' ids, `ends` how many points there are at the end of each line (below 0 for one that closes). */
  points: ((c: Content, local: number, bone: number, of?: { held?: GroupBones | null; shape?: string | null; ids?: string[]; ends?: number[] }) => Float32Array | null) | null;
  /** A number that stands for what a drawing shows at a frame, before its bones; '' for a blank one. */
  key: ((c: Content, local: number) => string) | null;
  /** How each shape of the drawing lies on the bones of a rig given in the drawing's own space. */
  fit: ((c: Content, local: number, rig: Rig) => PartFit[] | null) | null;
  /** The weights of bone index `bone` over every shape as it is posed, the top one last (engine/vector-bones.ts); with `shape` of that shape or layer alone. */
  maps: ((c: Content, local: number, bone: number, of?: { held?: GroupBones | null; shape?: string | null }) => ShapeMap[]) | null;
  /** How far a bone reaches in the shapes it moves, or in one of them. */
  reach: ((c: Content, local: number, bone: number, held?: GroupBones | null, shape?: string | null) => number) | null;
  /** The layers and shapes of the drawing at a frame, the top one first. */
  shapes: ((c: Content, local: number) => { id: string; name: string; deep: number }[]) | null;
  /** The shape under a point of the picture's space, as `shapes` lists them. */
  shapeAt: ((c: Content, local: number, x: number, y: number, slop: number, held?: GroupBones | null) => string | null) | null;
  /** Every shape of the drawing with the bones that hold it (engine/vector-bones.ts). */
  holds: ((c: Content, local: number, held?: GroupBones | null) => ShapeHeld[]) | null;
  /** Whether a Mesh, a Warp or a Distort can bend the paths of the drawing themselves (engine/vector-mesh.ts). */
  bends: ((c: Content) => boolean) | null;
} = { draw: null, box: null, paints: null, whose: null, points: null, key: null, fit: null, maps: null, reach: null, shapes: null, shapeAt: null, holds: null, bends: null };
