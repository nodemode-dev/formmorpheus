// A new Warp or Distort lane gets the box of what its block draws (engine/warp-box.ts), so the mesh and the corners
// sit on the drawing on the Stage, in the renderer and in every export, as they do in Draw & Paint and Flipbook Edit.
import type { FeatureKit } from '../feature-kit';
import { stampWarpBoxes } from '../../engine/warp-box';
import { inkIndex } from '../../ui/stage-world';

export function installWarpBox(kit: FeatureKit): void {
  const ink = inkIndex((id) => kit.renderer.bitmap(id, 0.01));
  kit.engine.addCommitHook((before, next) => stampWarpBoxes(before, next, ink));
}
