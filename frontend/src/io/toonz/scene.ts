// A Toonz scene (.tnz) as plain data: its camera and rate, its levels, and its sheet of columns with the objects that move
// them. Sub-scenes are sheets inside a cell. Tahoma2D adds held cells that are not written, stop cells and loops; both
// kinds of scene are read here into one cell for each frame. Pure; no DOM.
import { constant, readCurve, type Curve } from './curves';
import { child, children, isNode, num, nums, parseTags, within, word, words, type TagNode } from './stream';

export interface Level { name: string; path: string; kind: 'level' | 'sound' | 'child' | 'other'; dpi: number; premultiplied: boolean; sheet?: TagNode }
export interface Cell { level: Level; frame: number; suffix: string }

export interface Column {
  kind: 'level' | 'sound' | 'folder' | 'effect' | 'other';
  /** Its object's id in the sheet, `Col1` for the first column. */
  id: string;
  hidden: boolean;
  opacity: number;
  mask: boolean;
  maskInvert: boolean;
  cells: Array<Cell | null>;
  folders: number[];
  folder?: number;
  sounds: Array<{ level: Level; start: number; trimStart: number; trimEnd: number }>;
  volume: number;
  fx?: TagNode;
}

export interface StageObject {
  id: string;
  name: string;
  parent: string;
  handle: string;
  parentHandle: string;
  center: [number, number];
  offset: [number, number];
  /** 0 by its x and y, 1 along a path, 2 along a path and turned with it, 3 pinned (inverse kinematics). */
  status: number;
  c: Record<'x' | 'y' | 'z' | 'rot' | 'sx' | 'sy' | 'sc' | 'shx' | 'shy' | 'pos', Curve>;
  noScaleZ: number;
  cycle: boolean;
  /** The motion path as control points of quadratics, x, y, 0 in turn. */
  path: number[] | null;
  bones: boolean;
  camera?: { w: number; h: number; rx: number; ry: number };
}

export interface Blend { mode: string; opacity: number }
export interface Sheet {
  columns: Column[];
  objects: Map<string, StageObject>;
  length: number;
  /** By column id: a blend with what is under it, and a blur in stage units. */
  blends: Map<string, Blend>;
  blurs: Map<string, number>;
  /** Effects that are not brought over, by name. */
  effects: Set<string>;
  camera: string;
}

export interface Scene { app: string; tahoma: boolean; holds: boolean; fps: number; background: [number, number, number, number] | null; sheet: Sheet; size: { w: number; h: number; rx: number; ry: number } }

const MAX_FRAMES = 200_000, MAX_DEPTH = 24;

const slashes = (s: string): string => s.replace(/\\+/g, '/');

const levels = new WeakMap<TagNode, Level>();

function levelOf(n: TagNode): Level {
  const have = levels.get(n);
  if (have) return have;
  const info = child(n, 'info'), path = slashes(words(child(n, 'path')).join(' '));
  const dx = Number(info?.at.dpix) || 0;
  const l: Level = {
    name: word(n) === '__empty' ? words(n)[1] ?? '' : word(n), path,
    kind: n.tag === 'level' ? 'level' : n.tag === 'soundLevel' ? 'sound' : n.tag === 'childLevel' ? 'child' : 'other',
    dpi: info?.at.dpiType === 'image' ? 0 : dx, premultiplied: info?.at.premultiply === '1',
    ...(n.tag === 'childLevel' ? { sheet: child(n, 'xsheet') } : {}),
  };
  if (l.kind === 'child') l.name = word(child(n, 'name'), l.name);
  levels.set(n, l);
  return l;
}

const STOP = Symbol('stop');

/** One cell for each frame. `holds`: an empty cell goes on showing the one before it until a stop cell. */
function cellsOf(col: TagNode, holds: boolean, length: number): Array<Cell | null> {
  const raw: Array<Cell | typeof STOP | undefined> = [];
  for (const c of children(child(col, 'cells'), 'cell')) {
    const n = c.items.find(isNode), w = words(c);
    if (!n) continue;
    let row = Number(w[0]);
    const count = Number(w[1]), id = w[2] ?? '', step = Number(w[3]) || 0, level = levelOf(n);
    if (!(row >= 0) || !(count > 0) || row + count > MAX_FRAMES) continue;
    if (/^x$/i.test(id)) { for (let i = 0; i < count; i++) raw[row++] = STOP; continue; }
    // no number, or a dash: the one picture of the level
    const m = /^0*(\d+)(.*)$/.exec(id);
    for (let i = 0; i < count; i++) raw[row++] = { level, frame: m ? Number(m[1]) + i * step : -1, suffix: m ? m[2] : '' };
  }
  const loops: Array<[number, number]> = [];
  const l = nums(child(col, 'loops'));
  for (let i = 0; i + 1 < l.length; i += 2) if (l[i + 1] >= l[i]) loops.push([l[i], l[i + 1]]);
  const out: Array<Cell | null> = [], end = Math.max(length, raw.length);
  let held: Cell | null = null, loop: [number, number] | null = null;
  for (let f = 0; f < end; f++) {
    const c = raw[f];
    if (c === STOP) { held = null; loop = null; out.push(null); }
    else if (c) { held = c; loop = null; out.push(c); }
    else if (loop) out.push(out[loop[0] + ((f - loop[0]) % (loop[1] - loop[0] + 1))] ?? null);
    else out.push(holds ? held : null);
    // past the end of a looped stretch the empty cells play it again
    const at = loops.find((x) => x[1] === f);
    if (at) loop = at;
  }
  return out;
}

function objectOf(n: TagNode): StageObject {
  const pa = child(n, 'parent'), c = nums(child(n, 'center')), g = (t: string, d: number): Curve => readCurve(child(n, t), d);
  const cam = child(n, 'camera') ?? n, size = nums(child(cam, 'cameraSize') ?? child(cam, 'size')), res = nums(child(cam, 'cameraRes') ?? child(cam, 'res'));
  const sp = child(n, 'splinep')?.items.find(isNode) ?? child(n, 'spline')?.items.find(isNode) ?? child(n, 'spline');
  const line = nums(child(sp, 'stroke'));
  const pts = line.length > 9 ? line.slice(1) : nums(sp);
  return {
    id: n.at.id ?? word(n), name: word(child(n, 'name')), parent: pa ? pa.at.id ?? word(pa) : 'None', handle: pa?.at.handle ?? 'B', parentHandle: pa?.at.parentHandle ?? 'B',
    center: [c[0] ?? 0, c[1] ?? 0], offset: [-(c[2] ?? 0), -(c[3] ?? 0)], status: num(child(n, 'status'), 0) & 0xf,
    c: { x: g('x', 0), y: g('y', 0), z: g('z', 0), rot: g('rot', 0), sx: g('sx', 1), sy: g('sy', 1), sc: g('sc', 1), shx: g('shx', 0), shy: g('shy', 0), pos: g('pos', 0) },
    noScaleZ: num(child(n, 'noScaleZ'), 0), cycle: !!child(n, 'cycle'), path: sp && pts.length >= 9 ? pts : null, bones: !!child(n, 'plasticSD'),
    ...(/^Camera/.test(n.at.id ?? word(n)) ? { camera: { w: size[0] || 16, h: size[1] || 9, rx: res[0] || 1920, ry: res[1] || 1080 } } : {}),
  };
}

const MODES: Record<string, string> = {
  multiply: 'multiply', screen: 'screen', overlay: 'overlay', darken: 'darken', lighten: 'lighten', add: 'add', colordodge: 'color-dodge', colorburn: 'color-burn', hardlight: 'hard-light', softlight: 'soft-light',
  linearburn: 'linear-burn', lineardodge: 'add', linearlight: 'linear-light', vividlight: 'vivid-light', pinlight: 'pin-light', hardmix: 'hard-mix', darkercolor: 'darker-color', lightercolor: 'lighter-color',
  subtract: 'subtract', divide: 'divide', over: 'normal',
};

/** The blend an effect stands for, from its tag: STD_inoMultiplyFx, STD_multFx, STD_screenFx. */
function modeOf(tag: string): string | null {
  const t = tag.replace(/^STD_/, '').replace(/Fx$/i, '').replace(/^ino/, '').toLowerCase().replace(/[^a-z]/g, '');
  return MODES[t === 'mult' ? 'multiply' : t] ?? null;
}

/** Looks through the effect links for what can be shown here: a blend whose upper picture is one column, and a blur of one column. */
function effectsOf(sheet: TagNode, ids: Map<TagNode, string>, out: Pick<Sheet, 'blends' | 'blurs' | 'effects'>): void {
  const seen = new Set<TagNode>();
  const source = (n: TagNode | undefined): string | null => {
    // the one column behind a link, through blurs only
    for (let k = 0, x = n; x && k < 32; k++) {
      const id = ids.get(x);
      if (id) return id;
      if (!/blur/i.test(x.tag)) return null;
      x = children(children(child(x, 'ports'))[0])[0];
    }
    return null;
  };
  const walk = (n: TagNode, depth: number): void => {
    if (seen.has(n) || depth > 200) return;
    seen.add(n);
    if (/^(STD_|Toonz_macro|PLUGIN)/i.test(n.tag)) {
      const ports = child(n, 'ports'), mode = modeOf(n.tag);
      const up = children(child(ports, 'Fore') ?? child(ports, 'Up'))[0], one = children(children(ports)[0])[0];
      const id = mode ? source(up) : /^STD_blurFx$/.test(n.tag) ? source(one) : null;
      if (mode && id) out.blends.set(id, { mode, opacity: Math.max(0, Math.min(1, firstOf(n, 'opacity', 1))) });
      else if (id) out.blurs.set(id, firstOf(n, 'value', 0));
      else out.effects.add(word(child(n, 'name')).replace(/\d+$/, '') || n.tag.replace(/^STD_|Fx$/g, ''));
    }
    for (const c of children(n)) walk(c, depth + 1);
  };
  const root = child(sheet, 'fxnodes');
  if (root) walk(root, 0);
}

function firstOf(n: TagNode, name: string, def: number): number {
  const c = readCurve(within(n, 'params', name), def);
  return c.keys.length ? c.keys[0].v : c.def;
}

export function readSheet(n: TagNode, holds: boolean, length: number): Sheet {
  const out: Sheet = { columns: [], objects: new Map(), length: 0, blends: new Map(), blurs: new Map(), effects: new Set(), camera: 'Camera1' };
  const fxIds = new Map<TagNode, string>();
  children(child(n, 'columns')).forEach((c, i) => {
    const status = num(child(c, 'status'), 0), id = `Col${i + 1}`;
    const kind: Column['kind'] = c.tag === 'levelColumn' ? 'level' : c.tag === 'soundColumn' ? 'sound' : c.tag === 'folderColumn' ? 'folder' : c.tag === 'zeraryFxColumn' ? 'effect' : 'other';
    const col: Column = {
      kind, id, hidden: (status & 2) !== 0, opacity: Math.max(0, Math.min(1, num(child(c, 'camerastand_opacity'), status & 0x20 ? 128 : 255) / 255)),
      mask: (status & 0x10) !== 0, maskInvert: (status & 0x80) !== 0, cells: [], folders: nums(child(c, 'folderIds')), sounds: [], volume: 1,
    };
    if (kind === 'level') {
      col.cells = cellsOf(c, holds, length);
      for (const fx of children(child(c, 'fx'))) fxIds.set(fx, id);
    } else if (kind === 'sound') {
      const v = nums(c);
      col.volume = Math.max(0, Math.min(1, v[0] ?? 1));
      col.hidden = ((v[2] ?? 0) & 1) !== 0;
      for (const s of children(c, 'SoundCells')) {
        const l = s.items.find(isNode), w = nums(s);
        if (l) col.sounds.push({ level: levelOf(l), trimStart: Math.max(0, w[0] ?? 0), trimEnd: Math.max(0, w[1] ?? 0), start: w[2] ?? 0 });
      }
    } else if (kind === 'folder') col.folder = num(child(c, 'columnFolderId'), -1);
    else if (kind === 'effect') { col.cells = []; out.effects.add('Color Card, Text'); }
    while (col.cells.length && !col.cells[col.cells.length - 1]) col.cells.pop();
    out.length = Math.max(out.length, col.cells.length);
    out.columns.push(col);
  });
  for (const p of children(child(n, 'pegbars'), 'pegbar')) {
    const o = objectOf(p);
    out.objects.set(o.id, o);
    if (o.camera && (p.at.activepreview === 'yes' || p.at.activeboth === 'yes')) out.camera = o.id;
  }
  if (!out.objects.has(out.camera)) out.camera = [...out.objects.values()].find((o) => o.camera)?.id ?? out.camera;
  effectsOf(n, fxIds, out);
  return out;
}

/** The version a Tahoma2D scene was saved with: 1.3 and up keep a drawing showing until the next one, unwritten. */
const heldBy = (app: string): boolean => { const m = /Tahoma2D\s+(\d+)\.(\d+)/i.exec(app); return !!m && (Number(m[1]) > 1 || Number(m[2]) >= 3); };

const hasStops = (n: TagNode, depth = 0): boolean => children(child(n, 'columns')).some((c) => children(child(c, 'cells'), 'cell').some((x) => {
  if (/^x$/i.test(words(x)[2] ?? '')) return true;
  const l = x.items.find(isNode), s = l?.tag === 'childLevel' ? child(l, 'xsheet') : undefined;
  return !!s && depth < MAX_DEPTH && hasStops(s, depth + 1);
}));

export function readScene(text: string): Scene {
  const root = child(parseTags(text), 'tnz');
  const sheet = child(root, 'xsheet');
  if (!root || !sheet) throw new Error('This is not a Tahoma2D or OpenToonz scene.');
  const app = words(child(root, 'generator')).join(' '), props = child(root, 'properties');
  const main = children(child(props, 'outputs'), 'output').find((o) => o.at.name === 'main') ?? children(child(props, 'outputs'))[0];
  const fps = num(child(main, 'fps') ?? child(props, 'fps'), 24);
  const bg = nums(child(props, 'bgColor'));
  const holds = heldBy(app) || hasStops(sheet), length = Math.min(MAX_FRAMES, Number(root.at.framecount) || 0);
  const s = readSheet(sheet, holds, length);
  s.length = Math.max(s.length, length);
  const cam = s.objects.get(s.camera)?.camera ?? { w: 16, h: 9, rx: 1920, ry: 1080 };
  return { app, tahoma: /tahoma/i.test(app), holds, fps: fps > 0 ? fps : 24, background: bg.length >= 4 ? [bg[0], bg[1], bg[2], bg[3]] : null, sheet: s, size: cam };
}

/** The sheet of a sub-scene, long enough for the frames asked of it. */
export function childSheet(l: Level, holds: boolean, length: number): Sheet | null {
  if (!l.sheet) return null;
  const s = readSheet(l.sheet, holds, length);
  s.length = Math.max(s.length, length);
  return s;
}

export const plainObject = (id: string): StageObject => ({
  id, name: '', parent: id === 'Table' || /^Camera/.test(id) ? 'None' : 'Table', handle: 'B', parentHandle: 'B', center: [0, 0], offset: [0, 0], status: 0, noScaleZ: 0, cycle: false, path: null, bones: false,
  c: { x: constant(0), y: constant(0), z: constant(0), rot: constant(0), sx: constant(1), sy: constant(1), sc: constant(1), shx: constant(0), shy: constant(0), pos: constant(0) },
});
export { MAX_DEPTH };
