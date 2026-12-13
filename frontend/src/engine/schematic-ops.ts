// The Schematic as data: one node for the table (what every block hangs from when it follows nothing), one per block
// on the movie's own layers, and one for the camera; a link from each block to the block it follows (its parent) or
// to the table, and from the block the camera follows to the camera. Positions come from the movie when the person
// dragged a node, else from a layout by link depth. Pure, no DOM.
import { OpError } from './ops';
import type { Content, LayerFolder, Movie, Track } from './types';

export const TABLE = 'table';
export const CAMERA = 'camera';
export const NODE_W = 168;
export const NODE_H = 46;
const COL = 228;
const ROW = 62;

export interface SchNode {
  id: string;
  kind: 'table' | 'camera' | 'block';
  name: string;
  /** Blocks: the layer that holds it. */
  track?: Track;
  block?: Content;
  /** Blocks: the node it hangs from (a block id, or the table). */
  parent?: string;
  folder?: LayerFolder;
  x: number;
  y: number;
  /** Placed by hand (a saved position) rather than by the layout. */
  placed: boolean;
}

export interface SchGraph {
  nodes: SchNode[];
  byId: Map<string, SchNode>;
  /** The block the camera follows, when it is one of the nodes. */
  follow: string | null;
}

/** The nodes and links of the movie's Schematic. */
export function schematicGraph(m: Movie): SchGraph {
  const blocks: { c: Content; t: Track }[] = [];
  for (const t of m.tracks) for (const c of t.content) blocks.push({ c, t });
  const ids = new Set(blocks.map((b) => b.c.id));
  const parentOf = (c: Content): string => (c.parent && ids.has(c.parent) ? c.parent : TABLE);
  const byBlock = new Map(blocks.map((b) => [b.c.id, b.c]));
  const depth = new Map<string, number>();
  const depthOf = (c: Content, guard = 0): number => {
    const known = depth.get(c.id);
    if (known !== undefined) return known;
    const p = parentOf(c);
    const d = p === TABLE || guard > 64 ? 1 : depthOf(byBlock.get(p) as Content, guard + 1) + 1;
    depth.set(c.id, d);
    return d;
  };
  const pos = m.schematic?.pos ?? {};
  const folders = new Map((m.folders ?? []).map((f) => [f.id, f]));
  const nodes: SchNode[] = [];
  let maxD = 1;
  // children sit to the right of their parent, one column per step; rows follow the layer order, top to bottom
  blocks.forEach((b, i) => {
    const d = depthOf(b.c);
    maxD = Math.max(maxD, d);
    const p = pos[b.c.id];
    nodes.push({
      id: b.c.id, kind: 'block', name: b.c.name, track: b.t, block: b.c, parent: parentOf(b.c),
      folder: b.t.folder ? folders.get(b.t.folder) : undefined,
      x: p ? p[0] : d * COL, y: p ? p[1] : i * ROW, placed: !!p,
    });
  });
  const mid = Math.max(0, (blocks.length - 1) * ROW) / 2;
  const tp = pos[TABLE], cp = pos[CAMERA];
  nodes.unshift({ id: TABLE, kind: 'table', name: 'Table', x: tp ? tp[0] : 0, y: tp ? tp[1] : mid, placed: !!tp });
  // the camera sits above the last column, so its link does not run behind the blocks' nodes
  nodes.push({ id: CAMERA, kind: 'camera', name: 'Camera', x: cp ? cp[0] : (maxD + 1) * COL, y: cp ? cp[1] : -ROW * 1.5, placed: !!cp });
  const follow = m.camera?.follow && ids.has(m.camera.follow.id) ? m.camera.follow.id : null;
  return { nodes, byId: new Map(nodes.map((n) => [n.id, n])), follow };
}

/** Keeps a node where it was dragged (saved with the movie). */
export function setNodePos(m: Movie, id: string, x: number, y: number): Movie {
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new OpError('That place is off the Schematic.');
  const pos = { ...(m.schematic?.pos ?? {}), [id]: [Math.round(x), Math.round(y)] as [number, number] };
  return { ...m, schematic: { pos } };
}

/** Forgets every dragged position: the nodes go back to the layout by their links. */
export function resetLayout(m: Movie): Movie {
  if (!m.schematic) return m;
  const { schematic: _s, ...rest } = m;
  return rest as Movie;
}

type Obj = Record<string, unknown>;

/** A file's Schematic positions made sound: pairs of finite numbers only. */
export function tidySchematicFile(m: Obj): void {
  const s = m.schematic;
  const raw = typeof s === 'object' && s !== null && !Array.isArray(s) ? (s as Obj).pos : null;
  const pos: Record<string, [number, number]> = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [k, v] of Object.entries(raw as Obj)) {
      if (Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number' && Number.isFinite(n))) pos[k] = [v[0] as number, v[1] as number];
    }
  }
  if (Object.keys(pos).length) m.schematic = { pos };
  else delete m.schematic;
}
