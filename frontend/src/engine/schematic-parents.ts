// The Parent Schematic as data: who moves with whom (Transform, Parent) as trees that grow to the right, by the names of
// the Layers panel. The movie's own layers come first; the parts of an open group stand after them in a box of its own,
// since a part can only follow a part of the same group. An open block with a skeleton shows its bones, and what hangs on
// a bone stands beside it. The layout is always worked out: a node is dragged to give it a parent, not a place. Pure.
import { boneName } from './bone-rig';
import { COL, NODE_H, NODE_W, ROW, type SchGraph, type SchLink, type SchNode } from './schematic-ops';
import { parentProblem } from './transform';
import type { Content, Movie, Track } from './types';

/** What the frame of a group's box takes round its nodes (ui/schematic.ts), and the room between two boxes. */
const FRAME = { side: 10, top: 20 }, APART = 34;

export const boneNodeId = (block: string, bone: string): string => `${block}/${bone}`;

interface Twig { node: SchNode; kids: Twig[]; up: Twig | null }

/** Something laid out by itself that is put in its place as a whole. */
interface Slab { w: number; h: number; to(x: number, y: number): void }

/** Slabs in their order from top to bottom, in as few columns as show them as large as they can be in a view. */
function inColumns(slabs: readonly Slab[], gapX: number, gapY: number, view: { w: number; h: number }): Slab {
  const tall = Math.max(0, ...slabs.map((s) => s.h)), all = slabs.reduce((sum, s) => sum + s.h + gapY, -gapY);
  const flow = (most: number, put: boolean): { w: number; h: number; at: Array<[Slab, number, number]> } => {
    let x = 0, y = 0, wide = 0, h = 0;
    const at: Array<[Slab, number, number]> = [];
    for (const s of slabs) {
      if (y > 0 && y + s.h > most) { x += wide + gapX; y = 0; wide = 0; }
      if (put) at.push([s, x, y]);
      y += s.h + gapY; wide = Math.max(wide, s.w); h = Math.max(h, y - gapY);
    }
    return { w: x + wide, h, at };
  };
  let best = Math.max(all, tall), size = 0;
  for (let n = 1; n <= Math.min(slabs.length, 24); n++) {
    const most = Math.max(tall, all / n), f = flow(most, false), z = Math.min(1, view.w / f.w, view.h / f.h);
    if (z > size * 1.02) { size = z; best = most; }
    if (most === tall) break;
  }
  const f = flow(best, true);
  return { w: f.w, h: f.h, to: (x, y) => { for (const [s, sx, sy] of f.at) s.to(x + sx, y + sy); } };
}

/** `open`: the blocks whose parts and bones show. `view`: the size of the view the whole is to fit in. */
export function parentGraph(m: Movie, open: { has(id: string): boolean }, view: { w: number; h: number }): SchGraph {
  const nodes: SchNode[] = [], twigs = new Map<string, Twig>(), holder = new Map<string, string | null>(), named = new Map<string, string>(), blocks: Content[] = [];
  const walk = (tracks: Track[], group: string | null): void => {
    for (const t of tracks) for (const c of t.content) { holder.set(c.id, group); named.set(c.id, t.name || c.name); if (c.kind === 'group') walk(c.tracks, c.id); }
  };
  walk(m.tracks, null);
  const boxes: Slab[] = [];

  const level = (tracks: Track[], folder?: SchNode['folder']): void => {
    // a sound has no place to move from
    const rows = tracks.flatMap((t) => t.content.filter((c) => c.kind !== 'audio').map((c) => ({ c, t }))), here = new Set(rows.map((r) => r.c.id)), order: Twig[] = [];
    const add = (node: SchNode): Twig => { const w: Twig = { node, kids: [], up: null }; twigs.set(node.id, w); order.push(w); nodes.push(node); return w; };
    const hang = (w: Twig, on: Twig | undefined): void => {
      for (let q: Twig | null | undefined = on; q; q = q.up) if (q === w) return;
      if (on) { w.up = on; on.kids.push(w); }
    };
    for (const { c, t } of rows) {
      const bones = c.rig?.bones ?? [], parts = c.kind === 'group' && c.tracks.some((x) => x.content.length), can = parts || bones.length > 0, shown = can && open.has(c.id);
      blocks.push(c);
      add({ id: c.id, kind: 'block', name: t.name || c.name, track: t, block: c, folder, ...(can ? { open: shown } : {}), x: 0, y: 0, placed: false });
      if (shown) for (const b of bones) add({ id: boneNodeId(c.id, b.id), kind: 'bone', name: boneName(b), bone: b.id, track: t, block: c, folder, x: 0, y: 0, placed: false });
    }
    for (const w of order) {
      const c = w.node.block as Content;
      if (w.node.bone) { const up = c.rig?.bones.find((b) => b.id === w.node.bone)?.parent; hang(w, (up ? twigs.get(boneNodeId(c.id, up)) : undefined) ?? twigs.get(c.id)); continue; }
      // a parent inside another group stands here as the group that holds it
      let p: string | null | undefined = c.parent;
      while (p && !here.has(p)) p = holder.get(p);
      if (p) hang(w, (p === c.parent && c.parentBone ? twigs.get(boneNodeId(p, c.parentBone)) : undefined) ?? twigs.get(p));
    }
    const trees = order.filter((w) => !w.up).map((root): Slab => {
      const of: SchNode[] = [];
      let y = 0, wide = 0;
      const lay = (w: Twig, depth: number): void => {
        of.push(w.node);
        w.node.x = depth * COL;
        wide = Math.max(wide, w.node.x + NODE_W);
        if (!w.kids.length) { w.node.y = y; y += ROW; return; }
        for (const k of w.kids) lay(k, depth + 1);
        w.node.y = (w.kids[0].node.y + w.kids[w.kids.length - 1].node.y) / 2;
      };
      lay(root, 0);
      return { w: wide, h: y - (ROW - NODE_H), to: (x0, y0) => { for (const n of of) { n.x += x0; n.y += y0; } } };
    });
    const all = inColumns(trees, COL - NODE_W, ROW - NODE_H, view), side = folder ? FRAME.side : 0, top = folder ? FRAME.top : 0;
    if (trees.length) boxes.push({ w: all.w + 2 * side, h: all.h + top + side, to: (x, y) => all.to(x + side, y + top) });
    for (const { c, t } of rows) if (c.kind === 'group' && open.has(c.id) && c.tracks.some((x) => x.content.length)) level(c.tracks, { id: c.id, name: t.name || c.name });
  };
  level(m.tracks);
  inColumns(boxes, APART, APART, view).to(0, 0);

  const links: SchLink[] = [];
  for (const w of twigs.values()) if (w.node.bone) links.push({ key: w.node.id, from: (w.up as Twig).node.id, to: w.node.id, cls: 'is-table' });
  for (const c of blocks) {
    if (!c.parent || !holder.has(c.parent)) continue;
    const bone = c.parentBone ? boneNodeId(c.parent, c.parentBone) : '', node = (twigs.get(c.id) as Twig).node;
    let from: string | null | undefined = twigs.has(bone) ? bone : c.parent;
    while (from && !twigs.has(from)) from = holder.get(from);
    if (!from) continue;
    links.push({ key: c.id, from, to: c.id, cls: 'is-parent' });
    node.parent = from;
    const rig = blocks.find((x) => x.id === c.parent)?.rig, b = c.parentBone && from !== bone ? rig?.bones.find((x) => x.id === c.parentBone) : undefined;
    if (b) node.follows = boneName(b); else if (from !== bone && from !== c.parent) node.follows = named.get(c.parent);
  }
  return { nodes, byId: new Map(nodes.map((n) => [n.id, n])), links, follow: null };
}

/** Whether a node can hang from another. Bones stay with their skeleton. */
export function canHang(m: Movie, child: SchNode, parent: SchNode): boolean {
  return child.kind === 'block' && !!child.block && !!parent.block && parentProblem(m, child.block.id, parent.block.id) === null;
}
