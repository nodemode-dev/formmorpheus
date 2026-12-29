// The Schematic as data: one node for the table (what every block hangs from when it follows nothing), one per block
// on the movie's own layers, and one for the camera; a link from each block to the block it follows (its parent) or
// to the table, and from the block the camera follows to the camera. Positions come from the movie when the person
// dragged a node, else from a layout by link depth. Pure, no DOM.
import { OpError } from './ops';
import { fxLanes } from './fx/stack';
import { kindSpec } from './keys';
import type { Content, KeyKind, LayerFolder, Movie, Track } from './types';

export const TABLE = 'table';
export const CAMERA = 'camera';
export const NODE_W = 168;
export const NODE_H = 46;
export const COL = 228;
export const ROW = 62;

export const OUTPUT = 'output';

export interface SchNode {
  id: string;
  kind: 'table' | 'camera' | 'block' | 'fx' | 'output' | 'bone';
  /** Effect nodes (the FX Schematic): the block's effect lane, where it sits in the block's stack and whether it is off. */
  fx?: { lane: KeyKind; index: number; off: boolean };
  name: string;
  /** Blocks: the layer that holds it. */
  track?: Track;
  block?: Content;
  /** Blocks: the node it hangs from (a block id, or the table). */
  parent?: string;
  /** The box it is drawn in: its layer's folder, or in the Parent Schematic the group it is in. */
  folder?: Pick<LayerFolder, 'id' | 'name'>;
  /** Bone nodes (the Parent Schematic): the bone of `block`. */
  bone?: string;
  /** The Parent Schematic: whether its parts or bones show; absent where it has none. */
  open?: boolean;
  /** The Parent Schematic: what it follows, where that has no node of its own now, a bone or a part of what is closed. */
  follows?: string;
  x: number;
  y: number;
  /** Placed by hand (a saved position) rather than by the layout. */
  placed: boolean;
}

/** A link drawn from `from`'s right dot to `to`'s left dot; `key` names it for picking ('camera' for the camera's). */
export interface SchLink { key: string; from: string; to: string; cls: 'is-table' | 'is-parent' | 'is-cam' | 'is-fx' }

export interface SchGraph {
  nodes: SchNode[];
  byId: Map<string, SchNode>;
  links: SchLink[];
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
  const links: SchLink[] = [];
  for (const n of nodes) if (n.kind === 'block' && n.parent) links.push({ key: n.id, from: n.parent, to: n.id, cls: n.parent === TABLE ? 'is-table' : 'is-parent' });
  if (follow) links.push({ key: CAMERA, from: follow, to: CAMERA, cls: 'is-cam' });
  return { nodes, byId: new Map(nodes.map((n) => [n.id, n])), links, follow };
}

/** The id of a block's effect node in the FX Schematic. */
export const fxNodeId = (blockId: string, lane: string): string => `${blockId}|${lane}`;

/**
 * The FX Schematic: each block on the movie's own layers in a row, its effects after it in the order they apply
 * (off ones too), and every row's last node linked to one Output node, which is what the movie shows.
 */
export function fxGraph(m: Movie): SchGraph {
  const nodes: SchNode[] = [];
  const links: SchLink[] = [];
  const folders = new Map((m.folders ?? []).map((f) => [f.id, f]));
  let row = 0, widest = 0;
  const lasts: string[] = [];
  for (const t of m.tracks) for (const c of t.content) {
    const y = row * ROW;
    row++;
    nodes.push({ id: c.id, kind: 'block', name: c.name, track: t, block: c, folder: t.folder ? folders.get(t.folder) : undefined, x: 0, y, placed: false });
    let prev = c.id;
    fxLanes(c).forEach((l, i) => {
      const id = fxNodeId(c.id, l.kind);
      nodes.push({ id, kind: 'fx', name: kindSpec(l.kind).label, track: t, block: c, fx: { lane: l.kind, index: i, off: l.options.off === true }, x: (i + 1) * COL, y, placed: false });
      links.push({ key: id, from: prev, to: id, cls: 'is-fx' });
      prev = id;
      widest = Math.max(widest, i + 1);
    });
    lasts.push(prev);
  }
  const mid = Math.max(0, (row - 1) * ROW) / 2;
  nodes.push({ id: OUTPUT, kind: 'output', name: 'Output', x: (widest + 1) * COL, y: mid, placed: false });
  for (const id of lasts) links.push({ key: `${id}>out`, from: id, to: OUTPUT, cls: 'is-table' });
  return { nodes, byId: new Map(nodes.map((n) => [n.id, n])), links, follow: null };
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
