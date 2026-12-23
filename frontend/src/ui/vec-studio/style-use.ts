// Which custom styles the selected objects of a Vector drawing use, on their stroke and on their fill, and putting a style
// on or taking it off one of the two. A selected group counts as the objects inside it.
import { extras, type Doc, type Engine as VEngine, type Paint, type VNode } from '@formai/vector';
import { childrenOf, findNode, updateNodes } from '@formai/vector/engine/doc';

export type Side = 'line' | 'fill';
type Style = extras.BrushStyle;

function objects(d: Doc, ids: readonly string[]): VNode[] {
  const out = new Map<string, VNode>();
  const add = (n: VNode | null | undefined): void => {
    if (!n) return;
    if (n.kind === 'group' || n.kind === 'layer') { for (const c of childrenOf(n) ?? []) add(c); return; }
    out.set(n.id, n);
  };
  for (const id of ids) add(findNode(d, id));
  return [...out.values()];
}

const tiled = (n: VNode, s: Style): boolean => !!s.pattern && n.ap.items.some((i) => i.kind === 'fill' && i.paint.type === 'pattern' && i.paint.pattern === s.pattern);

function has(n: VNode, s: Style, side: Side): boolean {
  if (side === 'line') return extras.vstrokeOf(n)?.bstyle === s.id || extras.lineStyleOf(n) === s.id;
  // stamps on a fill are drawn in place of its paint, so a pattern under them does not show
  const stamps = extras.fillStyleOf(n);
  return stamps ? stamps === s.id : tiled(n, s);
}

/** A pattern style just put on the selection takes the place of the stamps on its fills. */
export function clearStamps(e: VEngine, id: string, name: string): void {
  const d0 = e.doc, s = d0 ? extras.styleById(d0, id) : undefined;
  if (!d0 || !s?.pattern) return;
  const ids = objects(d0, e.targetIds()).filter((n) => tiled(n, s) && extras.fillStyleOf(n)).map((n) => n.id);
  if (ids.length) e.edit(name, (d) => extras.applyFillStyle(d, ids, null), { merge: true });
}

function takes(n: VNode, s: Style, side: Side): boolean {
  if (side === 'line') return !!extras.vstrokeOf(n) || n.kind === 'path' || n.kind === 'compound';
  if (!extras.isFillStyle(s)) return true;
  return (n.kind === 'path' || n.kind === 'compound') && n.ap.items.some((i) => i.kind === 'fill' && i.paint.type !== 'none');
}

/** The styles the selection uses, in the document's order, each with where it is. */
export function selectedStyles(e: VEngine): Array<{ style: Style; line: boolean; fill: boolean }> {
  const d = e.doc;
  if (!d) return [];
  const on = objects(d, e.targetIds());
  return on.length ? extras.stylesOf(d)
    .map((style) => ({ style, line: on.some((n) => has(n, style, 'line')), fill: on.some((n) => has(n, style, 'fill')) }))
    .filter((x) => x.line || x.fill) : [];
}

/** Whether every selected object that can carry the style there has it. */
export function styleIsOn(e: VEngine, id: string, side: Side): boolean {
  const d = e.doc, s = d ? extras.styleById(d, id) : undefined;
  if (!d || !s) return false;
  const on = objects(d, e.targetIds());
  return on.some((n) => has(n, s, side)) && on.every((n) => has(n, s, side) || !takes(n, s, side));
}

const plain = (s: Style): Paint => {
  const v = parseInt(String(s.p?.color ?? '#5b7cfa').replace('#', '').slice(0, 6), 16) || 0;
  return { type: 'color', color: { kind: 'rgb', r: (v >> 16) & 255, g: (v >> 8) & 255, b: v & 255 } };
};

/** Puts the style on the selection's stroke or fill, or takes it off where it is on. A pattern taken off a fill leaves its ground color. */
export function toggleStyle(e: VEngine, id: string, side: Side): void {
  const d0 = e.doc, s = d0 ? extras.styleById(d0, id) : undefined;
  if (!d0 || !s) return;
  const on = objects(d0, e.targetIds());
  if (!on.length) { e.notice('Select objects first.', 'info'); return; }
  if (!styleIsOn(e, id, side)) {
    const ids = on.map((n) => n.id);
    e.edit('Apply Custom Style', (d) => extras.applyStyle(d, ids, id, side === 'fill' && extras.isFillStyle(s) ? 'fill' : 'line'));
    if (side === 'fill') clearStamps(e, id, 'Apply Custom Style');
    return;
  }
  const ids = on.filter((n) => has(n, s, side)).map((n) => n.id);
  e.edit(side === 'line' ? 'Remove from Stroke' : 'Remove from Fill', (d) => {
    if (side === 'line' || extras.isFillStyle(s)) return extras.applyStyle(d, ids, null, side);
    return updateNodes(d, ids, (n) => ({ ...n, ap: { ...n.ap, items: n.ap.items.map((i) => (i.kind === 'fill' && i.paint.type === 'pattern' && i.paint.pattern === s.pattern ? { ...i, paint: plain(s) } : i)) } }) as VNode);
  });
}
