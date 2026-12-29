// Load-time normalisation: fills the fields older files lack (a v0.3 movie has no keys, no onion, a flipbook's
// `frames` instead of rows) so no code path meets undefined. Runs on a freshly parsed movie, in memory only: the
// file on disk stays as it was until the person saves. Pure, no DOM.
import { ACTION_MAX_FRAMES, FORMAT_VERSION, HIGHLIGHTS, type Movie } from './types';
import { cleanLoop } from './key-loops';
import { hasKind } from './keys';
import { tidyGuides, type Guides } from './guides';
import { tidySubtitles } from './subtitles';
import { tidySceneFx } from './scene-fx';
import { tidyScenes } from './scene-marks';
import { tidyFolderFile } from './folder-ops';
import { tidySchematicFile } from './schematic-ops';
import { baseLayer, newVectorDoc } from './vector-doc';
import { migrateSketch, migrateVector } from './vector-migrate';
import './fx/index'; // registers the effect lane kinds before lanes are checked

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const str = (v: unknown, d: string): string => (typeof v === 'string' ? v : d);
const bool = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);
let seq = 0;
const fresh = (prefix: string): string => `${prefix}n${Date.now().toString(36)}${(seq++).toString(36)}`;

function fillId(o: Obj, prefix: string): void {
  if (typeof o.id !== 'string' || !o.id) o.id = fresh(prefix);
}

function lane(l: unknown): Obj | null {
  if (!isObj(l) || typeof l.kind !== 'string') return null;
  l.expanded = bool(l.expanded, false);
  if (!isObj(l.channels)) l.channels = {};
  if (!isObj(l.options)) l.options = {};
  const ch = l.channels as Record<string, unknown>;
  for (const id of Object.keys(ch)) {
    ch[id] = arr(ch[id]).filter(isObj).map((k) => { k.frame = num(k.frame, 0); k.value = num(k.value, 0); k.ease = str(k.ease, 'linear'); if (k.loop !== undefined) { const l = cleanLoop(k.loop); if (l) k.loop = l; else delete k.loop; } return k; });
  }
  return l;
}

/** A Mesh's net with whole points only, and outlines and edges between points there are; one with no outline left is dropped. */
function meshNet(o: Obj): void {
  if (o.mesh === undefined) return;
  const m = isObj(o.mesh) ? o.mesh : {}, seen = new Set<string>(), real = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v);
  const points = arr(m.points).filter(isObj).filter((p) => { if (typeof p.id !== 'string' || seen.has(p.id) || !real(p.x) || !real(p.y)) return false; seen.add(p.id); return true; });
  const rings = arr(m.rings).map((r) => arr(r).filter((id) => typeof id === 'string' && seen.has(id))).filter((r) => r.length > 2);
  if (!rings.length) { delete o.mesh; return; }
  const edges = arr(m.edges).filter((e) => Array.isArray(e) && e.length === 2 && e.every((id) => typeof id === 'string' && seen.has(id)));
  // a line lies at a place, and a point is of lines there are; one whose line is gone stands on its own
  const known = new Set<string>(), lines = arr(m.lines).filter(isObj).filter((l) => { if (typeof l.id !== 'string' || known.has(l.id) || !real(l.at)) return false; known.add(l.id); return true; }).map((l) => ({ id: l.id, at: l.at, ...(l.up === true ? { up: true } : {}) }));
  for (const p of points) if (p.on !== undefined && !(Array.isArray(p.on) && p.on.length && p.on.every((id) => typeof id === 'string' && known.has(id)))) delete p.on;
  o.mesh = { points, rings, ...(edges.length ? { edges } : {}), ...(lines.length ? { lines } : {}), ...(m.outside === true ? { outside: true } : {}), ...(m.flat === true ? { flat: true } : {}), ...(m.whole === true ? { whole: true } : {}) };
}

/** Splits lanes into the ones this build knows and the rest (from a newer file); the rest ride along under `unknownLanes`. */
function laneSplit(o: Obj): void {
  const all = [...arr(o.keys), ...arr(o.unknownLanes)].map(lane).filter((l): l is Obj => l !== null);
  const known = all.filter((l) => hasKind(l.kind));
  const rest = all.filter((l) => !hasKind(l.kind));
  o.keys = known;
  if (rest.length) o.unknownLanes = rest; else delete o.unknownLanes;
}

function layer(l: unknown, i: number): Obj | null {
  if (!isObj(l)) return null;
  fillId(l, 'l');
  l.name = str(l.name, `Layer ${i + 1}`);
  l.visible = bool(l.visible, true);
  l.opacity = num(l.opacity, 1);
  l.blend = str(l.blend, 'normal');
  l.alphaLock = bool(l.alphaLock, false);
  l.clipping = bool(l.clipping, false);
  if (l.pixels === undefined) l.pixels = null;
  return l;
}

function layerList(v: unknown): Obj[] {
  return arr(v).map(layer).filter((l): l is Obj => l !== null);
}

function flipRow(t: unknown, i: number): Obj | null {
  if (!isObj(t)) return null;
  fillId(t, 'ft');
  t.name = str(t.name, `Track ${i + 1}`);
  t.hidden = bool(t.hidden, false);
  t.opacity = num(t.opacity, 1);
  t.blend = str(t.blend, 'normal');
  t.highlight = str(t.highlight, 'none');
  t.frames = arr(t.frames).filter(isObj).map((f) => {
    fillId(f, 'f');
    f.hold = Math.max(1, num(f.hold, 1));
    f.layers = layerList(f.layers);
    return f;
  });
  return t;
}

function content(c: unknown): Obj | null {
  if (!isObj(c)) return null;
  fillId(c, 'c');
  const kind = str(c.kind, 'drawing');
  c.kind = kind;
  c.name = str(c.name, kind);
  c.start = Math.max(0, num(c.start, 0));
  c.duration = Math.max(1, num(c.duration, 1));
  c.offset = num(c.offset, 0);
  c.opacity = num(c.opacity, 1);
  c.blend = str(c.blend, 'normal');
  c.mask = str(c.mask, 'none');
  c.maskInvert = bool(c.maskInvert, false);
  c.highlight = str(c.highlight, 'none');
  const t = isObj(c.transform) ? c.transform : {};
  c.transform = { ...t, x: num(t.x, 0), y: num(t.y, 0), scale: num(t.scale, 1), rotation: num(t.rotation, 0), flipH: bool(t.flipH, false), flipV: bool(t.flipV, false) };
  // a skew is a number held to 85 degrees either way; anything else is dropped (none)
  const tr = c.transform as Record<string, unknown>;
  for (const k of ['skewX', 'skewY'] as const) {
    const v = tr[k];
    if (v === undefined) continue;
    if (typeof v !== 'number' || !Number.isFinite(v) || v === 0) delete tr[k];
    else tr[k] = Math.max(-85, Math.min(85, v));
  }
  if (c.asset === undefined) c.asset = null;
  c.layers = layerList(c.layers);
  // a v0.3 Flipbook kept one row of frames on the content itself
  if (!Array.isArray(c.flip) && kind === 'flipbook' && Array.isArray(c.frames)) {
    c.flip = [{ name: 'Track 1', frames: c.frames }];
  }
  delete c.frames;
  c.flip = arr(c.flip).map(flipRow).filter((t): t is Obj => t !== null);
  if (kind === 'flipbook' && !(c.flip as Obj[]).length) c.flip = [flipRow({ frames: [{ layers: [{}] }] }, 0) as Obj];
  c.onion = isObj(c.onion) ? onion(c.onion) : null;
  laneSplit(c);
  meshNet(c);
  if (!isObj(c.text)) c.text = kind === 'text' ? { text: 'Text', font: 'Inter', size: 160, weight: 600, color: '#111111', align: 'center' } : null;
  c.tracks = trackList(c.tracks);
  c.volume = num(c.volume, 1);
  shapeDef(c, kind);
  character(c, kind);
  vectorDef(c, kind);
  const sym = c.symbol;
  if (kind === 'group' && isObj(sym) && typeof sym.id === 'string' && sym.id) {
    c.symbol = { id: sym.id, play: sym.play === 'once' || sym.play === 'single' ? sym.play : 'loop', len: Math.max(1, Math.round(num(sym.len, c.duration as number))) };
  } else delete c.symbol;
  const click = c.onClick;
  if (isObj(click) && c.symbol && (click.kind === 'play' || (click.kind === 'goto' && typeof click.marker === 'string') || (click.kind === 'url' && typeof click.href === 'string' && /^https?:\/\//i.test(click.href)))) {
    c.onClick = click.kind === 'goto' ? { kind: 'goto', marker: click.marker } : click.kind === 'url' ? { kind: 'url', href: click.href } : { kind: 'play' };
  } else delete c.onClick;
  return c;
}

/** A Vector drawing keeps well-formed drawings only: strokes with whole samples, fills with path text; at least one drawing. */
function vectorDef(c: Obj, kind: string): void {
  if (kind !== 'vector') { delete c.vec; return; }
  const v = isObj(c.vec) ? c.vec : {};
  if (v.v === 2) { c.vec = vectorDoc2(v); return; }
  const color = (x: unknown): string => (typeof x === 'string' && /^#[0-9a-f]{3,8}$/i.test(x) ? x : '#000000');
  const alpha = (o: Obj): void => { if (o.alpha === undefined) return; const a = num(o.alpha, 1); if (a >= 1) delete o.alpha; else o.alpha = Math.max(0, a); };
  // palette links (0.89.0): a whole number of a style; anything else falls back to the item's own color
  const link = (o: Obj, k: string): void => { if (o[k] === undefined) return; const n = o[k]; if (typeof n !== 'number' || !Number.isInteger(n) || n < 0) delete o[k]; };
  const grad = (g: unknown): Obj | null => {
    if (!isObj(g) || (g.type !== 'linear' && g.type !== 'radial')) return null;
    const stops = arr(g.stops).filter(isObj).map((s) => ({ at: Math.max(0, Math.min(1, num(s.at, 0))), color: color(s.color) })).sort((a, b) => a.at - b.at).slice(0, 32);
    if (stops.length < 2) return null;
    const out: Obj = { type: g.type, x1: num(g.x1, 0), y1: num(g.y1, 0.5), x2: num(g.x2, 1), y2: num(g.y2, 0.5), stops };
    if (g.type === 'radial' && typeof g.fx === 'number' && typeof g.fy === 'number' && Number.isFinite(g.fx) && Number.isFinite(g.fy)) { out.fx = g.fx; out.fy = g.fy; }
    return out;
  };
  const frames = arr(v.frames).filter(isObj).map((f) => {
    fillId(f, 'vf');
    f.hold = Math.max(1, Math.round(num(f.hold, 1)));
    f.strokes = arr(f.strokes).filter(isObj).filter((s) => Array.isArray(s.pts) && (s.pts as unknown[]).length >= 3 && (s.pts as unknown[]).every((n) => typeof n === 'number' && Number.isFinite(n))).map((s) => {
      fillId(s, 'vs');
      s.pts = (s.pts as number[]).slice(0, (s.pts as number[]).length - ((s.pts as number[]).length % 3));
      s.color = color(s.color);
      s.size = Math.max(0.1, num(s.size, 6));
      if (s.thin !== undefined) s.thin = Math.max(0, Math.min(1, num(s.thin, 0.85)));
      // a taper is two fractions of the length; a closed flag is true or gone
      if (Array.isArray(s.taper) && s.taper.length === 2) s.taper = (s.taper as unknown[]).map((v) => Math.max(0, Math.min(0.5, num(v, 0))));
      else delete s.taper;
      if (s.closed !== true) delete s.closed;
      if (s.guide !== true) delete s.guide;
      alpha(s);
      link(s, 'style');
      return s;
    });
    f.fills = arr(f.fills).filter(isObj).filter((x) => typeof x.d === 'string' && x.d.length > 0).map((x) => {
      fillId(x, 'vp');
      x.color = color(x.color);
      if (x.rule !== 'nonzero') delete x.rule;
      alpha(x);
      link(x, 'style');
      return x;
    });
    // editable paths (0.56.0): points with finite numbers only; a path with no point is dropped
    const anchors = (v: unknown): Obj[] => arr(v).filter(isObj).filter((a) => ['x', 'y', 'ix', 'iy', 'ox', 'oy'].every((k) => typeof a[k] === 'number' && Number.isFinite(a[k] as number)));
    if (f.paths !== undefined) {
      f.paths = arr(f.paths).filter(isObj).map((p) => {
        fillId(p, 'vh');
        p.pts = anchors(p.pts);
        p.closed = bool(p.closed, false);
        if (p.stroke !== undefined) p.stroke = color(p.stroke);
        if (p.fill !== undefined) p.fill = color(p.fill);
        if (p.width !== undefined) p.width = Math.max(0.1, num(p.width, 4));
        alpha(p);
        link(p, 'lineStyle');
        link(p, 'fillStyle');
        if (p.grad !== undefined) { const g = grad(p.grad); if (g) p.grad = g; else delete p.grad; }
        if (p.keys !== undefined) {
          const n = (p.pts as Obj[]).length;
          p.keys = arr(p.keys).filter(isObj).map((k) => ({ ...k, frame: Math.max(0, Math.round(num(k.frame, 0))), pts: anchors(k.pts) })).filter((k) => (k.pts as Obj[]).length === n);
          if (!(p.keys as Obj[]).length) delete p.keys;
        }
        return p;
      }).filter((p) => (p.pts as Obj[]).length > 0);
    }
    return f;
  });
  // object layers and groups (0.83.0): an id and a name each, true flags only, a parent only when it is a group here
  const layers = arr(v.layers).filter(isObj).filter((l) => typeof l.id === 'string' && l.id !== '').map((l) => {
    const o: Obj = { id: l.id, name: typeof l.name === 'string' && l.name.trim() ? l.name.slice(0, 80) : 'Layer' };
    for (const k of ['group', 'hidden', 'locked', 'clip']) if (l[k] === true) o[k] = true;
    if (typeof l.parent === 'string' && l.parent) o.parent = l.parent;
    return o;
  });
  const holds = new Set(frames.flatMap((f) => [f.strokes, f.fills, f.paths].flatMap((list) => arr(list).filter(isObj).map((x) => x.obj))));
  for (const l of layers) if (!l.group && !holds.has(l.id) && layers.some((x) => x.parent === l.id)) l.group = true;
  const groups = new Set(layers.filter((l) => l.group).map((l) => l.id));
  for (const l of layers) if (l.parent !== undefined && !groups.has(l.parent)) delete l.parent;
  for (const f of frames) for (const list of [f.strokes, f.fills, f.paths]) for (const x of arr(list).filter(isObj)) if (typeof x.obj !== 'string' || !x.obj) delete x.obj;
  const base: Obj = {};
  if (isObj(v.base)) for (const k of ['hidden', 'locked']) if (v.base[k] === true) base[k] = true;
  // the palette (0.89.0): each style a unique whole number with a color; settings numbers or colors; a kind this build
  // lacks is kept (it paints as its color) so a newer file comes back whole
  const seen = new Set<number>();
  const palette = arr(v.palette).filter(isObj).filter((s) => typeof s.n === 'number' && Number.isInteger(s.n) && (s.n as number) >= 0 && !seen.has(s.n as number) && (seen.add(s.n as number), true)).slice(0, 512).map((s) => {
    const o: Obj = { n: s.n, name: typeof s.name === 'string' ? s.name.slice(0, 80) : '', color: color(s.color) };
    if (s.alpha !== undefined) { const a = num(s.alpha, 1); if (a < 1) o.alpha = Math.max(0, a); }
    if (typeof s.kind === 'string' && s.kind && s.kind !== 'solid') o.kind = s.kind.slice(0, 40);
    if (isObj(s.p)) {
      const p: Obj = {};
      for (const [k, val] of Object.entries(s.p)) if ((typeof val === 'number' && Number.isFinite(val)) || (typeof val === 'string' && /^#[0-9a-f]{3,8}$/i.test(val))) p[k] = val;
      if (Object.keys(p).length) o.p = p;
    }
    const g = grad(s.grad);
    if (g) o.grad = g;
    const art = arr(s.art).filter(isObj).filter((a) => typeof a.d === 'string' && a.d.length > 0).slice(0, 200).map((a) => ({ d: (a.d as string).slice(0, 200000), color: color(a.color) }));
    if (art.length) o.art = art;
    if (art.length && isObj(s.artFrom) && typeof s.artFrom.c === 'string' && s.artFrom.c && typeof s.artFrom.f === 'string' && s.artFrom.f) o.artFrom = { c: s.artFrom.c.slice(0, 200), f: s.artFrom.f.slice(0, 200) };
    return o;
  });
  if (palette.length && !seen.has(0)) palette.unshift({ n: 0, name: '', color: '#ffffff', alpha: 0 });
  c.vec = migrateVector({ frames: frames.length ? frames : [{ id: 'vf-0', hold: 1, fills: [], strokes: [] }], ...(layers.length ? { layers } : {}), ...(Object.keys(base).length ? { base } : {}), ...(palette.length ? { palette } : {}) });
}

/** A format 2 Vector block (formvector nodes): drawings with a hold and layers, the block's swatches, patterns and styles. */
function vectorDoc2(v: Obj): Obj {
  const frames = arr(v.frames).filter(isObj).map((f) => {
    fillId(f, 'vf');
    f.hold = Math.max(1, Math.round(num(f.hold, 1)));
    f.layers = arr(f.layers).filter((l) => isObj(l) && l.kind === 'layer' && typeof l.id === 'string' && Array.isArray(l.children));
    if (!(f.layers as Obj[]).length) f.layers = [baseLayer()];
    return f;
  });
  const fresh = newVectorDoc();
  return {
    v: 2,
    frames: frames.length ? frames : fresh.frames,
    swatches: arr(v.swatches).filter((s) => isObj(s) && typeof s.id === 'string' && isObj(s.paint)),
    patterns: arr(v.patterns).filter((p) => isObj(p) && typeof p.id === 'string'),
    styles: arr(v.styles).filter((s) => isObj(s) && typeof s.id === 'string' && typeof s.kind === 'string'),
    ...(Array.isArray(v.brushes) ? { brushes: v.brushes.filter((b) => isObj(b) && typeof b.id === 'string' && typeof b.name === 'string' && isObj(b.brush) && typeof b.brush.type === 'string') } : {}),
  };
}

/** A character's own fields are checked; fields a newer build added stay as they are and are written back. */
function character(c: Obj, kind: string): void {
  const ch = c.character;
  if (ch === undefined) return;
  if (kind !== 'group' || !isObj(ch)) { delete c.character; return; }
  ch.name = str(ch.name, str(c.name, 'Character'));
  const parts: Record<string, string> = {};
  if (isObj(ch.parts)) for (const [k, v] of Object.entries(ch.parts)) if (typeof v === 'string' && v) parts[k] = v;
  ch.parts = parts;
  if (typeof ch.mouth !== 'string' || !ch.mouth) delete ch.mouth;
  const s = ch.source;
  const finite = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v);
  if (s !== undefined && !(isObj(s) && typeof s.path === 'string' && /\.svg$/i.test(s.path) && finite(s.size) && finite(s.mtime) && typeof s.sha256 === 'string')) delete ch.source;
  if (Array.isArray(ch.missing)) ch.missing = ch.missing.filter((n): n is string => typeof n === 'string' && n in parts);
  if (!Array.isArray(ch.missing) || !ch.missing.length) delete ch.missing;
  const lost = Array.isArray(ch.missing) ? (ch.missing as string[]) : [];
  const was: Obj = {};
  if (isObj(ch.missingWas)) for (const [k, v] of Object.entries(ch.missingWas)) if (lost.includes(k) && typeof v === 'string' && (HIGHLIGHTS as readonly string[]).includes(v)) was[k] = v;
  if (Object.keys(was).length) ch.missingWas = was; else delete ch.missingWas;
  if (Array.isArray(ch.builtHidden)) ch.builtHidden = ch.builtHidden.filter((n): n is string => typeof n === 'string' && n in parts);
  if (!Array.isArray(ch.builtHidden) || !ch.builtHidden.length) delete ch.builtHidden;
  if (Array.isArray(ch.sourceHidden)) ch.sourceHidden = ch.sourceHidden.filter((n): n is string => typeof n === 'string' && n in parts); else delete ch.sourceHidden;
  characterDef(ch);
}

/** A character saved before actions existed reads as one with none; malformed actions and spans are dropped. */
function characterDef(ch: Obj): void {
  ch.actions = arr(ch.actions).filter(isObj).filter((a) => typeof a.id === 'string' && a.id !== '').map((a) => {
    a.name = str(a.name, 'Action');
    const length = Math.min(ACTION_MAX_FRAMES, Math.max(1, Math.round(num(a.length, 1))));
    a.length = length;
    a.loop = bool(a.loop, false);
    a.lanes = arr(a.lanes).filter(isObj).filter((l) => typeof l.part === 'string').map((l) => { l.keys = arr(l.keys).map(lane).filter((k): k is Obj => k !== null).map((k) => actionLane(k, length)); return l; });
    if (a.fps !== undefined) a.fps = Math.min(240, Math.max(1, num(a.fps, 24)));
    return a;
  });
  if (ch.acts === undefined) return;
  ch.acts = arr(ch.acts).filter(isObj).filter((s) => typeof s.action === 'string').map((s) => {
    s.from = Math.round(num(s.from, 0));
    s.to = Math.max(s.from as number, Math.round(num(s.to, s.from as number)));
    if (typeof s.start === 'number' && Number.isFinite(s.start) && s.start < (s.from as number)) s.start = Math.round(s.start);
    else delete s.start;
    if (s.rig !== true) delete s.rig;
    if (Array.isArray(s.said)) s.said = s.said.filter((r): r is [number, number] => Array.isArray(r) && r.length === 2 && Number.isFinite(r[0]) && Number.isFinite(r[1]) && r[0] < r[1]).map((r) => [Math.round(r[0]), Math.round(r[1])]);
    else delete s.said;
    return s;
  });
}

const BAD_IDS = new Set(['__proto__', 'constructor', 'prototype']);
const CAM_KINDS = new Set(['pan', 'zoomIn', 'zoomOut', 'truck', 'shake', 'frame']);
const boardSound = (v: unknown): Obj | null => (isObj(v) && typeof v.asset === 'string' && v.asset
  ? { asset: v.asset, trim: Math.max(0, num(v.trim, 0)), volume: Math.max(0, Math.min(1, num(v.volume, 1))) }
  : null);

/** An action's lane keeps keys inside its frames only, in a channel map with no prototype to write through. */
function actionLane(l: Obj, length: number): Obj {
  const src = l.channels as Record<string, Obj[]>;
  const out: Record<string, Obj[]> = Object.create(null);
  for (const id of Object.keys(src)) if (!BAD_IDS.has(id)) out[id] = src[id].filter((k) => (k.frame as number) >= 0 && (k.frame as number) <= length);
  l.channels = out;
  return l;
}

/** Shape and Solid always carry a valid outline; an Adjustment's mask is optional; other kinds drop a stray one. */
function shapeDef(c: Obj, kind: string): void {
  if (kind !== 'shape' && kind !== 'solid' && kind !== 'adjust') { delete c.shape; return; }
  const s = c.shape;
  if (!isObj(s)) {
    delete c.shape;
    if (kind !== 'adjust') c.shape = kind === 'solid'
      ? { type: 'rect', w: 0, h: 0, fill: { kind: 'solid', color: '#3a8bff' }, stroke: null }
      : { type: 'rect', w: 400, h: 300, fill: { kind: 'solid', color: '#3a8bff' }, stroke: null };
    return;
  }
  const types = ['rect', 'ellipse', 'polygon', 'star', 'line', 'arrow', 'path'];
  if (!types.includes(str(s.type, ''))) s.type = 'rect';
  s.w = num(s.w, 400);
  s.h = num(s.h, 300);
  if (!isObj(s.fill)) s.fill = null;
  if (!isObj(s.stroke)) s.stroke = null;
  if (s.nodes !== undefined) s.nodes = arr(s.nodes).filter(isObj).map((n) => ({ x: num(n.x, 0), y: num(n.y, 0), ix: num(n.ix, 0), iy: num(n.iy, 0), ox: num(n.ox, 0), oy: num(n.oy, 0) }));
}

function onion(o: Obj): Obj {
  return {
    enabled: true, backFrames: 2, foreFrames: 1, opacity: 0.4, tint: true, backColor: '#ff4f7a', foreColor: '#3a9bff', blendPrimary: false, ...o,
  };
}

/** Tracks already filled in: history states share most tracks, and each is done once (the sharing survives opening a file). */
const done = new WeakSet<object>();

function trackList(v: unknown): Obj[] {
  return arr(v).map((t, i) => {
    if (!isObj(t)) return null;
    if (done.has(t)) return t;
    done.add(t);
    fillId(t, 't');
    t.name = str(t.name, `Track ${i + 1}`);
    t.hidden = bool(t.hidden, false);
    t.content = arr(t.content).map(content).filter((c): c is Obj => c !== null);
    return t;
  }).filter((t): t is Obj => t !== null);
}

/** Fills what an older movie lacks, in place, and returns it as a Movie. Anything already present is kept as is. */
export function normalizeMovie(raw: unknown): Movie {
  const m: Obj = isObj(raw) ? raw : {};
  fillId(m, 'm');
  // every older shape is brought up to this format below, so the movie in memory is this format whatever the file was
  m.format = FORMAT_VERSION;
  m.name = str(m.name, 'Untitled Movie');
  m.width = Math.max(1, num(m.width, 1920));
  m.height = Math.max(1, num(m.height, 1080));
  m.fps = Math.max(1, num(m.fps, 24));
  m.background = str(m.background, '#ffffff');
  m.transparent = bool(m.transparent, false);
  m.playback = str(m.playback, 'loop');
  m.addKeyAtStart = bool(m.addKeyAtStart, true);
  m.onion = onion(isObj(m.onion) ? m.onion : {});
  m.tracks = trackList(m.tracks);
  m.assets = isObj(m.assets) ? m.assets : {};
  for (const a of Object.values(m.assets as Obj)) if (isObj(a) && 'generated' in a && !(isObj(a.generated) && typeof a.generated.workflow === 'string')) delete a.generated;
  if (isObj(m.camera)) { const cam: Obj = { ...m.camera }; laneSplit(cam); m.camera = cam; }
  else delete m.camera;
  // a guide line's role comes from the file: only the floor is known
  const guides = tidyGuides(isObj(m.guides) ? (m.guides as Guides) : null);
  if (guides) m.guides = guides;
  else delete m.guides;
  const subtitles = tidySubtitles(m.subtitles);
  if (subtitles) m.subtitles = subtitles;
  else delete m.subtitles;
  let last = 0;
  const walk = (ts: Obj[]): void => { for (const t of ts) for (const c of t.content as Obj[]) { last = Math.max(last, (c.start as number) + (c.duration as number)); walk(c.tracks as Obj[]); } };
  walk(m.tracks as Obj[]);
  m.duration = Math.max(1, num(m.duration, Math.max(last, Math.round(m.fps as number))));
  const sceneFx = tidySceneFx(m.sceneFx);
  if (sceneFx) m.sceneFx = sceneFx;
  else delete m.sceneFx;
  const scenes = tidyScenes(m.scenes, m.duration as number);
  if (scenes) m.scenes = scenes;
  else delete m.scenes;
  if (m.layout !== 'frames' && m.layout !== 'board') delete m.layout;
  const symbols = arr(m.symbols).filter(isObj).filter((s) => typeof s.id === 'string' && s.id && !BAD_IDS.has(s.id as string)).map((s) => {
    const tracks = trackList(s.tracks);
    let last = 1;
    for (const t of tracks) for (const c of t.content as Obj[]) last = Math.max(last, (c.start as number) + (c.duration as number));
    const labels = arr(s.labels).filter(isObj).filter((l) => typeof l.name === 'string' && l.name).map((l) => ({ frame: Math.max(0, Math.round(num(l.frame, 0))), name: l.name as string }));
    return { id: s.id, name: str(s.name, 'Symbol'), type: s.type === 'clip' || s.type === 'button' ? s.type : 'graphic', tracks, duration: Math.max(1, Math.round(num(s.duration, last))), ...(labels.length ? { labels } : {}) };
  });
  if (symbols.length) m.symbols = symbols;
  else delete m.symbols;
  const board = isObj(m.board) ? m.board : null;
  const panels = board ? arr(board.panels).filter(isObj).filter((p) => typeof p.id === 'string' && p.id).map((p) => {
    const sk = isObj(p.sketch) ? p.sketch : {};
    const strokes = arr(sk.strokes).filter(isObj).filter((s) => Array.isArray(s.pts) && (s.pts as unknown[]).length >= 3 && (s.pts as unknown[]).length % 3 === 0 && (s.pts as unknown[]).every((v) => typeof v === 'number' && Number.isFinite(v)))
      .map((s) => ({ ...s, id: str(s.id, fresh('vs')), color: str(s.color, '#111111'), size: Math.max(0.5, num(s.size, 6)) }));
    const fills = arr(sk.fills).filter(isObj).filter((f) => typeof f.d === 'string').map((f) => ({ ...f, id: str(f.id, fresh('vp')), color: str(f.color, '#111111') }));
    const paths = arr(sk.paths).filter(isObj).filter((h) => Array.isArray(h.pts) && (h.pts as unknown[]).length > 0);
    const sketch = Array.isArray(sk.layers)
      ? { id: str(sk.id, fresh('vf')), hold: 1, layers: arr(sk.layers).filter((l) => isObj(l) && l.kind === 'layer' && Array.isArray(l.children)) }
      : migrateSketch({ id: str(sk.id, fresh('vf')), hold: 1, fills, strokes, ...(paths.length ? { paths } : {}) });
    if (!sketch.layers.length) sketch.layers = [baseLayer()];
    const out: Obj = { id: p.id, sketch, note: str(p.note, ''), dialogue: str(p.dialogue, ''), frames: Math.max(1, Math.round(num(p.frames, 48))) };
    if (typeof p.image === 'string' && p.image) out.image = p.image;
    const snd = boardSound(p.sound);
    if (snd) out.sound = snd;
    const cams = arr(p.camera).filter(isObj).filter((c) => CAM_KINDS.has(c.kind as string)).map((c) => ({ id: str(c.id, fresh('bc')), kind: c.kind, x1: num(c.x1, 0), y1: num(c.y1, 0), x2: num(c.x2, 0), y2: num(c.y2, 0) }));
    if (cams.length) out.camera = cams;
    if (p.cut === 'dissolve' || p.cut === 'wipe') out.cut = p.cut;
    if (typeof p.scene === 'string' && p.scene) out.scene = p.scene;
    return out;
  }) : [];
  const ids = (v: unknown): string[] => arr(v).filter((x): x is string => typeof x === 'string' && !!x);
  if (panels.length || (board && typeof board.track === 'string')) {
    const nb: Obj = { panels };
    if (board && typeof board.track === 'string') nb.track = board.track;
    if (board && ids(board.tracks).length) nb.tracks = ids(board.tracks);
    if (board && Array.isArray(board.made)) nb.made = ids(board.made);
    const music = board ? boardSound(board.sound) : null;
    if (music) nb.sound = music;
    const ref = board && isObj(board.ref) ? board.ref : null;
    if (ref && typeof ref.panel === 'string' && panels.some((p) => p.id === ref.panel)) nb.ref = { panel: ref.panel, opacity: Math.max(0.05, Math.min(1, num(ref.opacity, 0.4))) };
    m.board = nb;
  } else delete m.board;
  const library = arr(m.library).filter(isObj).filter((it) => typeof it.id === 'string' && it.id && !BAD_IDS.has(it.id as string)).map((it): Obj | null => {
    const name = str(it.name, 'Untitled');
    if (it.kind === 'action') {
      const length = Math.max(1, Math.min(ACTION_MAX_FRAMES, Math.round(num(it.length, 1))));
      const lanes = arr(it.lanes).map(lane).filter((l): l is Obj => l !== null && hasKind(l.kind)).map((l) => actionLane(l, length));
      return lanes.length ? { id: it.id, kind: 'action', name, length, lanes } : null;
    }
    const c = it.kind === 'drawing' || it.kind === 'clip' ? content(it.content) : null;
    return c ? { id: it.id, kind: it.kind, name, content: c } : null;
  }).filter((it): it is Obj => it !== null);
  if (library.length) m.library = library;
  else delete m.library;
  tidyFolderFile(m, HIGHLIGHTS);
  tidySchematicFile(m);
  return m as unknown as Movie;
}
