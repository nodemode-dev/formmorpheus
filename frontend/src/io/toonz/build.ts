// A Toonz scene as a movie of this app. Columns become layers (the last column is the front one), vector levels Vector
// drawings, raster levels Drawings and Flipbooks, sub-scenes groups, pegbars empty groups that carry what is linked to
// them, and the camera the movie's camera. Motion stays keyed where this app has the same curve; a move along a path, a
// depth or a cycle is written out frame by frame. What has no counterpart is counted and told, never dropped in silence.
import { content, drawingLayer, identity, newMovie, track, uid } from '../../engine/model';
import { clampCanvas } from '../../engine/canvas';
import { decompose, invert, mul, type Mat } from '../../engine/transform';
import type { Asset, BlendMode, Content, FlipbookFrame, Key, KeyLane, LayerFolder, Movie, Track, Transform } from '../../engine/types';
import type { LayerNode, Swatch } from '@formai/vector/engine/types';
import { moves, still, thin, toKeys, valueAt, type Curve } from './curves';
import { frameKey, readPli, type PliLevel } from './pli';
import { emptyPalette, readTpl, type ToonzPalette } from './palette';
import type { ProjectFiles } from './files';
import { childSheet, MAX_DEPTH, plainObject, readScene, type Cell, type Column, type Level, type Scene, type Sheet, type StageObject } from './scene';
import { readTlv, type TlvLevel } from './tlv';
import { drawVectorLevel, swatchesOf, type Place } from './vector';

export interface ToonzHost {
  /** Pixels as a PNG file. */
  png(rgba: Uint8ClampedArray<ArrayBuffer>, width: number, height: number): Promise<Blob>;
  /** A picture, sound or video file as the app imports it; `dpi` where the file says it. */
  media(file: File): Promise<{ asset: Asset; blob: Blob }>;
}

export interface ToonzReport {
  layers: number;
  drawings: number;
  /** Files the scene names that were not among the ones given. */
  missing: string[];
  /** Files that could not be read, with the reason. */
  failed: string[];
  effects: string[];
  /** Things kept only in part: 'hooks', 'bones', 'ik', 'expressions', 'styles'. */
  partly: Set<string>;
}

export interface ToonzResult { movie: Movie; blobs: Map<string, Blob>; report: ToonzReport }

const INCH = 53.33333, MAX_SIDE = 3840;

type Drawn =
  | { kind: 'vec'; id: string; pli: PliLevel }
  | { kind: 'tlv'; id: string; tlv: TlvLevel; pal: ToonzPalette }
  | { kind: 'pics'; id: string; one: File | null; many: Map<string, File> }
  | { kind: 'video'; id: string; asset: Asset };

const PICTURE = /\.(png|jpe?g|tiff?|tga|bmp|gif|webp|psd|sgi|rgb)$/i, VIDEO = /\.(mp4|mov|avi|webm|mkv|m4v|mpg|mpeg)$/i;

export async function buildScene(text: string, scenePath: string, files: ProjectFiles, host: ToonzHost, onStep?: (done: number) => void): Promise<ToonzResult> {
  const scene: Scene = readScene(text);
  const report: ToonzReport = { layers: 0, drawings: 0, missing: [], failed: [], effects: [], partly: new Set() };
  const { size } = scene;
  // pixels of the movie for one stage unit; a camera larger than a movie may be is brought down to fit
  const fit = Math.min(1, MAX_SIDE / Math.max(size.rx, size.ry, 1)), W = Math.max(16, Math.round((size.rx * fit) / 2) * 2), H = Math.max(16, Math.round((size.ry * fit) / 2) * 2);
  const k = W / (size.w * INCH), place: Place = { k, cx: W / 2, cy: H / 2 };
  const name = (scenePath.split('/').pop() ?? 'Scene').replace(/\.tnz$/i, '');
  const movie: Movie = { ...newMovie({ name, width: W, height: H, fps: scene.fps }), tracks: [], layout: undefined };
  delete movie.layout;
  movie.duration = Math.max(1, scene.sheet.length);
  const bg = scene.background;
  // a see-through background, the usual one, still looks like paper while working: it comes in as its color
  if (bg) movie.background = `#${bg.slice(0, 3).map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`;
  const blobs = new Map<string, Blob>(), stage = { width: W, height: H } as Movie;
  const miss = (what: string): void => { if (!report.missing.includes(what)) report.missing.push(what); };
  const fail = (what: string, e: unknown): void => { const why = e instanceof Error ? e.message : '', s = why ? `${what}: ${why}` : what; if (!report.failed.includes(s)) report.failed.push(s); };

  // ---- levels, each file read once

  const levels = new Map<Level, Promise<Drawn | null>>();
  let levelCount = 0;
  const level = (l: Level): Promise<Drawn | null> => { let p = levels.get(l); if (!p) { p = open(l); levels.set(l, p); } return p; };
  async function open(l: Level): Promise<Drawn | null> {
    const id = String(++levelCount), base = l.path.split('/').pop() ?? l.name;
    try {
      if (/\.pli$/i.test(l.path)) {
        const f = files.find(l.path, scenePath);
        if (!f) { miss(base); return null; }
        const pli = readPli(new Uint8Array(await f.arrayBuffer()));
        if (pli.palette.styles.some((s) => s.plain)) report.partly.add('styles');
        return { kind: 'vec', id, pli };
      }
      if (/\.tlv$/i.test(l.path)) {
        const f = files.find(l.path, scenePath), t = files.find(l.path.replace(/tlv$/i, 'tpl'), scenePath);
        if (!f) { miss(base); return null; }
        return { kind: 'tlv', id, tlv: readTlv(new Uint8Array(await f.arrayBuffer())), pal: t ? readTpl(await t.text()) : emptyPalette() };
      }
      if (VIDEO.test(l.path)) {
        const f = files.find(l.path, scenePath);
        if (!f) { miss(base); return null; }
        const { asset, blob } = await host.media(f);
        if (asset.kind !== 'video') return null;
        blobs.set(asset.id, blob);
        movie.assets[asset.id] = asset;
        return { kind: 'video', id, asset };
      }
      if (PICTURE.test(l.path)) {
        const many = files.sequence(l.path, scenePath), one = many.size ? null : files.find(l.path, scenePath);
        if (!many.size && !one) { miss(base); return null; }
        return { kind: 'pics', id, one, many };
      }
      if (l.path) miss(base);
      return null;
    } catch (e) { fail(base, e); return null; }
  }

  const pictures = new Map<string, Promise<{ asset: Asset; dpi: number } | null>>();
  /** One raster drawing as a picture of the movie, made once. */
  function picture(d: Extract<Drawn, { kind: 'tlv' | 'pics' }>, l: Level, c: Cell): Promise<{ asset: Asset; dpi: number } | null> {
    const file = d.kind === 'pics' ? d.one ?? d.many.get(frameKey(c.frame, c.suffix)) ?? null : null;
    const key = d.kind === 'pics' && d.one ? `${d.id}` : `${d.id}:${c.frame}${c.suffix}`;
    let p = pictures.get(key);
    if (!p) {
      p = (async () => {
        try {
          if (d.kind === 'pics') {
            if (!file) { miss(`${l.name} ${c.frame}${c.suffix}`); return null; }
            const got = await host.media(file);
            if (got.asset.kind !== 'image') return null;
            const asset: Asset = { ...got.asset, kind: 'pixels' };
            blobs.set(asset.id, got.blob);
            movie.assets[asset.id] = asset;
            return { asset, dpi: l.dpi || (await fileDpi(file)) };
          }
          const f = d.tlv.frame(c.frame < 0 ? d.tlv.ids[0] ?? '' : frameKey(c.frame, c.suffix));
          if (!f) return null;
          const blob = await host.png(f.rgba(d.pal), f.width, f.height);
          const asset: Asset = { id: uid('a'), kind: 'pixels', name: `${l.name} ${c.frame}`, mime: 'image/png', width: f.width, height: f.height, frames: 0, size: blob.size };
          blobs.set(asset.id, blob);
          movie.assets[asset.id] = asset;
          return { asset, dpi: l.dpi || f.dpi };
        } catch (e) { fail(`${l.name} ${c.frame < 0 ? '' : c.frame}`.trim(), e); return null; }
      })();
      pictures.set(key, p);
    }
    return p;
  }

  // ---- motion

  const handleAt = (h: string): number => { if (/^H/.test(h) && h.length > 1) report.partly.add('hooks'); return /^[A-Z]$/.test(h) ? 8 * (h.charCodeAt(0) - 66) : /^[a-z]$/.test(h) ? 4 * (h.charCodeAt(0) - 98) : 0; };
  const roads = new WeakMap<StageObject, { x: number[]; y: number[]; at: number[] }>();
  function road(o: StageObject) {
    let r = roads.get(o);
    if (!r) {
      const p = o.path ?? [], x = [p[0] ?? 0], y = [p[1] ?? 0], at = [0];
      for (let i = 0; i + 8 < p.length; i += 6) for (let j = 1; j <= 24; j++) {
        const t = j / 24, u = 1 - t, q = (s: number): number => u * u * p[i + s] + 2 * u * t * p[i + 3 + s] + t * t * p[i + 6 + s], n = x.length;
        x.push(q(0)); y.push(q(1)); at.push(at[n - 1] + Math.hypot(x[n] - x[n - 1], y[n] - y[n - 1]));
      }
      r = { x, y, at };
      roads.set(o, r);
    }
    return r;
  }
  /** Where along its path an object is, in stage units, with the way the path runs there. */
  function onRoad(o: StageObject, frame: number): { x: number; y: number; turn: number } {
    const r = road(o), n = r.at.length, s = Math.max(0, Math.min(1, valueAt(o.c.pos, frame) / 100)) * r.at[n - 1];
    let i = 1;
    while (i < n - 1 && r.at[i] < s) i++;
    if (n < 2) return { x: r.x[0], y: r.y[0], turn: 0 };
    const t = (s - r.at[i - 1]) / (r.at[i] - r.at[i - 1] || 1), dx = r.x[i] - r.x[i - 1], dy = r.y[i] - r.y[i - 1];
    return { x: r.x[i - 1] + dx * t, y: r.y[i - 1] + dy * t, turn: dx ? (Math.atan(dy / dx) * 180) / Math.PI : 0 };
  }

  /** The object's values at a frame in movie pixels, about its own pivot. */
  interface Pose { x: number; y: number; px: number; py: number; scaleX: number; scaleY: number; rotation: number; skewX: number; skewY: number }
  const deg = (v: number): number => (Math.atan(-v) * 180) / Math.PI;
  function timeOf(o: StageObject, frame: number): number {
    if (!o.cycle) return frame;
    let a = Infinity, b = -Infinity;
    for (const c of Object.values(o.c)) for (const q of c.keys) { a = Math.min(a, q.f); b = Math.max(b, q.f); }
    return b > a && frame > b ? a + ((frame - a) % (b - a)) : frame;
  }
  function pose(o: StageObject, frame: number): Pose {
    const f = timeOf(o, frame), v = (c: Curve): number => valueAt(c, f), sc = v(o.c.sc);
    const cx = (o.center[0] + handleAt(o.handle)) * INCH, cy = o.center[1] * INCH;
    let x = v(o.c.x) * INCH, y = v(o.c.y) * INCH, turn = v(o.c.rot);
    if ((o.status === 1 || o.status === 2) && o.path) { const p = onRoad(o, f); x = p.x - o.center[0] * INCH; y = p.y - o.center[1] * INCH; if (o.status === 2) turn += p.turn; }
    x += (o.offset[0] + handleAt(o.parentHandle)) * INCH; y += o.offset[1] * INCH;
    return { x: (x - cx) * k, y: -(y - cy) * k, px: cx * k, py: -cy * k, scaleX: sc * v(o.c.sx), scaleY: sc * v(o.c.sy), rotation: -turn, skewX: deg(v(o.c.shx)), skewY: deg(v(o.c.shy)) };
  }
  function matrix(p: Pose): Mat {
    const cx = W / 2 + p.px, cy = H / 2 + p.py, r = (p.rotation * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r), kx = Math.tan((p.skewX * Math.PI) / 180), ky = Math.tan((p.skewY * Math.PI) / 180);
    const m0 = (c - s * ky) * p.scaleX, m1 = (s + c * ky) * p.scaleX, m2 = (c * kx - s) * p.scaleY, m3 = (s * kx + c) * p.scaleY;
    return [m0, m1, m2, m3, cx + p.x - (m0 * cx + m2 * cy), cy + p.y - (m1 * cx + m3 * cy)];
  }

  const objectIn = (s: Sheet, id: string): StageObject => { let o = s.objects.get(id); if (!o) { o = plainObject(id); s.objects.set(id, o); } return o; };
  function lineage(s: Sheet, id: string): StageObject[] {
    const out: StageObject[] = [];
    for (let at = id; at && at !== 'None' && out.length < 64; at = out[out.length - 1].parent) { const o = objectIn(s, at); if (out.includes(o)) break; out.push(o); }
    return out;
  }
  const worldAt = (s: Sheet, id: string, f: number): Mat => lineage(s, id).reduceRight<Mat>((m, o) => mul(m, matrix(pose(o, f))), [1, 0, 0, 1, 0, 0]);
  const depthAt = (s: Sheet, id: string, f: number): number => lineage(s, id).reduce((z, o) => z + valueAt(o.c.z, timeOf(o, f)), 0);
  const deep = (s: Sheet, id: string): boolean => lineage(s, id).some((o) => o.c.z.def !== 0 || o.c.z.keys.some((q) => q.v !== 0)) || !!s.objects.get(id)?.noScaleZ;
  const atRest = (o: StageObject): boolean => { const p = pose(o, 0); return isStill(o) && Math.abs(p.x) + Math.abs(p.y) + Math.abs(p.rotation) + Math.abs(p.skewX) + Math.abs(p.skewY) < 1e-6 && Math.abs(p.scaleX - 1) + Math.abs(p.scaleY - 1) < 1e-6; };
  function isStill(o: StageObject): boolean {
    const { z: _z, pos, x, y, ...rest } = o.c, along = (o.status === 1 || o.status === 2) && !!o.path;
    return ![...Object.values(rest), ...(along ? [pos] : [x, y])].some(moves);
  }

  type Motion = { transform: Transform; pivot?: { x: number; y: number }; keys: KeyLane[] };
  const settle = (p: Pose): Motion => {
    const t: Transform = { ...identity(), x: p.x, y: p.y, scale: Math.abs(p.scaleX) || 0.0001, rotation: p.rotation };
    if (p.scaleX < 0) t.flipH = true;
    if (p.scaleY < 0) t.flipV = true;
    if (Math.abs(Math.abs(p.scaleY) - Math.abs(p.scaleX)) > 1e-6) t.stretchY = Math.abs(p.scaleY) / t.scale;
    if (Math.abs(p.skewX) > 1e-6) t.skewX = p.skewX;
    if (Math.abs(p.skewY) > 1e-6) t.skewY = p.skewY;
    return { transform: t, ...(Math.abs(p.px) + Math.abs(p.py) > 1e-6 ? { pivot: { x: p.px, y: p.py } } : {}), keys: [] };
  };
  const TOL: Record<string, number> = { x: 0.05, y: 0.05, scaleX: 0.0002, scaleY: 0.0002, rotation: 0.01, skewX: 0.01, skewY: 0.01 };
  const laneOf = (ch: Record<string, Key[]>, p: Pose): Motion => {
    const channels: Record<string, Key[]> = {};
    for (const [id, l] of Object.entries(ch)) channels[id] = still(l) ? [{ frame: 0, value: l[0].value, ease: 'linear' }] : l;
    channels.px = [{ frame: 0, value: p.px, ease: 'linear' }];
    channels.py = [{ frame: 0, value: p.py, ease: 'linear' }];
    for (const id of ['skewX', 'skewY']) if (channels[id].length === 1 && Math.abs(channels[id][0].value) < 1e-6) delete channels[id];
    return { transform: identity(), ...(Math.abs(p.px) + Math.abs(p.py) > 1e-6 ? { pivot: { x: p.px, y: p.py } } : {}), keys: [{ kind: 'move', expanded: false, channels, options: {} }] };
  };

  /** The object's own motion for a block that begins at `start` and lasts `len` frames. */
  function motion(o: StageObject, start: number, len: number): Motion {
    if (o.status === 3) report.partly.add('ik');
    if (Object.values(o.c).some((c) => c.lost)) report.partly.add('expressions');
    const p0 = pose(o, start);
    if (isStill(o)) return settle(p0);
    const shift = (c: Curve): Curve => ({ ...c, keys: c.keys.map((q) => ({ ...q, f: q.f - start })) }), last = len - 1;
    const sampled = (get: (p: Pose) => number, tol: number): Key[] => thin(Array.from({ length: len }, (_, f) => ({ frame: f, value: Math.round(get(pose(o, start + f)) * 1e4) / 1e4, ease: 'linear' as const })), tol);
    const along = (o.status === 1 || o.status === 2) && !!o.path;
    const one = (c: Curve, map: (v: number) => number, get: (p: Pose) => number, id: string): Key[] => (o.cycle || c.cycle ? sampled(get, TOL[id]) : toKeys(shift(c), map, last));
    const cx = (o.center[0] + handleAt(o.handle)) * INCH, cy = o.center[1] * INCH, ox = (o.offset[0] + handleAt(o.parentHandle)) * INCH, oy = o.offset[1] * INCH;
    const scale = (c: Curve, get: (p: Pose) => number, id: string): Key[] => (!moves(c) ? one(o.c.sc, (v) => v * valueAt(c, 0), get, id) : !moves(o.c.sc) ? one(c, (v) => v * valueAt(o.c.sc, 0), get, id) : sampled(get, TOL[id]));
    const skew = (c: Curve, get: (p: Pose) => number, id: string): Key[] => (moves(c) ? sampled(get, TOL[id]) : [{ frame: 0, value: get(p0), ease: 'linear' }]);
    return laneOf({
      x: along ? sampled((p) => p.x, TOL.x) : one(o.c.x, (v) => (v * INCH + ox - cx) * k, (p) => p.x, 'x'),
      y: along ? sampled((p) => p.y, TOL.y) : one(o.c.y, (v) => -(v * INCH + oy - cy) * k, (p) => p.y, 'y'),
      scaleX: scale(o.c.sx, (p) => p.scaleX, 'scaleX'), scaleY: scale(o.c.sy, (p) => p.scaleY, 'scaleY'),
      rotation: o.status === 2 && along ? sampled((p) => p.rotation, TOL.rotation) : one(o.c.rot, (v) => -v, (p) => p.rotation, 'rotation'),
      skewX: skew(o.c.shx, (p) => p.skewX, 'skewX'), skewY: skew(o.c.shy, (p) => p.skewY, 'skewY'),
    }, p0);
  }

  /** Where the camera puts an object that has a depth, written out for every frame of the block. */
  function depthMotion(s: Sheet, id: string, start: number, len: number): Motion {
    const o = objectIn(s, id), p0 = pose(o, start), ch: Record<string, Key[]> = { x: [], y: [], scaleX: [], scaleY: [], rotation: [], skewX: [], skewY: [] };
    let turn = 0;
    for (let f = 0; f < len; f++) {
      const at = start + f, cam = worldAt(s, s.camera, at), cz = depthAt(s, s.camera, at), away = Math.max(1, 1000 + cz - depthAt(s, id, at)), g = (1000 + cz) / away, n = 1 - o.noScaleZ / 1000;
      const about = (m: number): Mat => [m, 0, 0, m, (W / 2) * (1 - m), (H / 2) * (1 - m)];
      const back = invert(cam) ?? [1, 0, 0, 1, 0, 0] as Mat;
      const d = decompose(mul(mul(cam, mul(about(g), back)), mul(worldAt(s, id, at), about(n))), stage, p0.px, p0.py);
      // a turn goes on past half a circle instead of jumping back
      let r = d.rotation;
      while (r - turn > 180) r -= 360;
      while (r - turn < -180) r += 360;
      turn = r;
      const flip = d.flipH ? -1 : 1;
      const v: Record<string, number> = { x: d.x, y: d.y, scaleX: d.scaleX * flip, scaleY: d.scaleY, rotation: r, skewX: d.skewX, skewY: 0 };
      for (const c in ch) ch[c].push({ frame: f, value: Math.round(v[c] * 1e4) / 1e4, ease: 'linear' });
    }
    for (const c in ch) ch[c] = thin(ch[c], TOL[c]);
    return laneOf(ch, p0);
  }

  function cameraLane(s: Sheet): KeyLane | null {
    const o = s.objects.get(s.camera), up = lineage(s, s.camera);
    if (!o || up.every(atRest)) return null;
    const len = movie.duration, simple = up.slice(1).every(atRest) && !o.center[0] && !o.center[1] && !o.offset[0] && !o.offset[1] && o.status === 0 && !o.cycle && !moves(o.c.sx) && !moves(o.c.sy);
    const ch: Record<string, Key[]> = { panX: [], panY: [], zoom: [], rotation: [] };
    let turn = 0;
    for (let f = 0; f < len; f++) {
      const m = worldAt(s, s.camera, f), d = decompose(m, stage, 0, 0);
      let r = d.rotation;
      while (r - turn > 180) r -= 360;
      while (r - turn < -180) r += 360;
      turn = r;
      const v: Record<string, number> = { panX: d.x, panY: d.y, zoom: 1 / Math.max(0.0001, d.scaleX), rotation: r };
      for (const c in ch) ch[c].push({ frame: f, value: Math.round(v[c] * 1e4) / 1e4, ease: 'linear' });
    }
    const tol: Record<string, number> = { panX: 0.05, panY: 0.05, zoom: 0.0002, rotation: 0.01 };
    for (const c in ch) ch[c] = thin(ch[c], tol[c]);
    if (simple) {
      ch.panX = toKeys(o.c.x, (v) => v * INCH * k, len - 1);
      ch.panY = toKeys(o.c.y, (v) => -v * INCH * k, len - 1);
      ch.rotation = toKeys(o.c.rot, (v) => -v, len - 1);
    }
    for (const c in ch) if (still(ch[c])) ch[c] = [ch[c][0]];
    return { kind: 'camera', expanded: false, channels: ch, options: {} };
  }

  // ---- columns

  const same = (a: Cell | null, b: Cell | null): boolean => a === b || (!!a && !!b && a.level === b.level && a.frame === b.frame && a.suffix === b.suffix);
  const kindOf = (d: Drawn | null | undefined, l: Level): string => (l.kind === 'child' ? 'child' : !d ? 'none' : d.kind === 'pics' ? 'tlv' : d.kind);

  /** The blocks of one column: a new one where the kind of level changes or the column is empty for a while. */
  async function blocks(col: Column, depth: number): Promise<Content[]> {
    const out: Content[] = [], cells = col.cells, drawn = new Map<Level, Drawn | null>();
    for (const c of cells) if (c && c.level.kind === 'level' && !drawn.has(c.level)) drawn.set(c.level, await level(c.level));
    for (let i = 0; i < cells.length;) {
      const first = cells[i];
      if (!first) { i++; continue; }
      const kind = kindOf(drawn.get(first.level), first.level);
      let e = i + 1;
      while (e < cells.length && cells[e] && kindOf(drawn.get(cells[e]!.level), cells[e]!.level) === kind && (kind === 'vec' || kind === 'tlv' || cells[e]!.level === first.level)) e++;
      const runs: Array<{ c: Cell; hold: number }> = [];
      for (let f = i; f < e; f++) { const l = runs[runs.length - 1]; if (l && same(l.c, cells[f])) l.hold++; else runs.push({ c: cells[f]!, hold: 1 }); }
      const c = kind === 'vec' ? vectorBlock(i, e - i, runs, drawn) : kind === 'tlv' ? await rasterBlock(i, e - i, runs, drawn) : kind === 'video' ? videoBlock(i, e - i, cells, drawn) : kind === 'child' ? await groupBlock(i, e - i, cells, depth) : null;
      if (c) out.push(c);
      i = e;
    }
    return out;
  }

  function vectorBlock(start: number, len: number, runs: Array<{ c: Cell; hold: number }>, drawn: Map<Level, Drawn | null>): Content {
    const used = new Map<Drawn, { l: Level; set: Set<number> }>(), swatches: Swatch[] = [];
    const frames = runs.map(({ c, hold }) => {
      const d = drawn.get(c.level) as Extract<Drawn, { kind: 'vec' }>, img = d.pli.frames.get(c.frame < 0 ? [...d.pli.frames.keys()][0] ?? '' : frameKey(c.frame, c.suffix));
      if (!used.has(d)) used.set(d, { l: c.level, set: new Set() });
      report.drawings++;
      return { id: uid('vf'), hold, layers: img ? drawVectorLevel(img, d.pli.palette, d.id, place, used.get(d)!.set) : ([] as LayerNode[]) };
    });
    // a drawing the file does not have is an empty one with the same layer
    const like = frames.find((f) => f.layers.length)?.layers;
    for (const f of frames) if (!f.layers.length) f.layers = like ? like.map((l) => ({ ...l, children: [] })) : drawVectorLevel({ strokes: [], branches: [] }, emptyPalette(), '0', place, new Set());
    for (const [d, u] of used) if (d.kind === 'vec') swatches.push(...swatchesOf(d.id, u.l.name, d.pli.palette, u.set));
    return content('vector', start, len, { name: runs[0].c.level.name || 'Vector', vec: { v: 2, frames, swatches, patterns: [], styles: [] } });
  }

  async function rasterBlock(start: number, len: number, runs: Array<{ c: Cell; hold: number }>, drawn: Map<Level, Drawn | null>): Promise<Content | null> {
    const got: Array<{ asset: Asset; dpi: number } | null> = [];
    for (const { c } of runs) got.push(await picture(drawn.get(c.level) as Extract<Drawn, { kind: 'tlv' | 'pics' }>, c.level, c));
    const big = got.reduce<{ asset: Asset; dpi: number } | null>((a, b) => (b && (!a || b.asset.width * b.asset.height > a.asset.width * a.asset.height) ? b : a), null);
    if (!big) return null;
    // a picture with no size of its own is shown one pixel to a stage unit, as Toonz shows it
    const px = big.dpi > 0 ? (INCH / big.dpi) * k : k, w = big.asset.width * px, h = big.asset.height * px;
    const canvas = clampCanvas({ x: W / 2 - w / 2, y: H / 2 - h / 2, w, h });
    const extra = { name: runs[0].c.level.name || 'Drawing', ...(canvas.x === 0 && canvas.y === 0 && canvas.w === W && canvas.h === H ? {} : { canvas }) };
    const layer = (g: { asset: Asset } | null) => { const l = drawingLayer('Picture'); l.pixels = g?.asset.id ?? null; return l; };
    report.drawings += runs.length;
    if (runs.length === 1) return content('drawing', start, len, { ...extra, layers: [layer(big)] });
    const frames: FlipbookFrame[] = runs.map(({ hold }, i) => ({ id: uid('f'), hold, layers: [layer(got[i])] }));
    return content('flipbook', start, len, { ...extra, flip: [{ id: uid('ft'), name: 'Row 1', hidden: false, opacity: 1, blend: 'normal', highlight: 'none', frames }] });
  }

  /** Which frame of what is inside shows at each frame of the block: nothing to say when it simply plays, else a time lane. */
  function timing(cells: Array<Cell | null>, start: number, len: number, base: number): { offset: number; keys: KeyLane[] } {
    const at = (i: number): number => Math.max(0, cells[start + i]!.frame - base);
    if (Array.from({ length: len }, (_, i) => at(i) === at(0) + i).every(Boolean)) return { offset: at(0), keys: [] };
    const src: Key[] = [];
    for (let i = 0; i < len; i++) if (!i || at(i) !== at(i - 1)) src.push({ frame: i, value: at(i), ease: 'hold' });
    return { offset: 0, keys: [{ kind: 'time', expanded: false, channels: { src }, options: {} }] };
  }

  function videoBlock(start: number, len: number, cells: Array<Cell | null>, drawn: Map<Level, Drawn | null>): Content {
    const c = cells[start]!, d = drawn.get(c.level) as Extract<Drawn, { kind: 'video' }>, t = timing(cells, start, len, 1);
    const out = content('video', start, len, { name: c.level.name || d.asset.name, asset: d.asset.id, volume: 0, ...t });
    const px = c.level.dpi > 0 ? (INCH / c.level.dpi) * k : k;
    out.transform = { ...identity(), scale: px };
    return out;
  }

  async function groupBlock(start: number, len: number, cells: Array<Cell | null>, depth: number): Promise<Content | null> {
    const l = cells[start]!.level;
    let long = 1;
    for (let i = 0; i < len; i++) long = Math.max(long, cells[start + i]!.frame);
    if (depth >= MAX_DEPTH) return null;
    const inner = childSheet(l, scene.holds, long);
    if (!inner) return null;
    const made = await sheet(inner, depth + 1);
    return content('group', start, len, { name: l.name || 'Sub-scene', tracks: made.tracks, ...timing(cells, start, len, 1) });
  }

  async function sheet(s: Sheet, depth: number): Promise<{ tracks: Track[]; folders: LayerFolder[] }> {
    for (const e of s.effects) if (!report.effects.includes(e)) report.effects.push(e);
    const made = new Map<string, Content[]>(), rows: Track[] = [], folderIds = new Map<number, LayerFolder>();
    for (const c of s.columns) if (c.kind === 'folder' && c.folder !== undefined && !depth) folderIds.set(c.folder, { id: uid('fd'), name: s.objects.get(c.id)?.name || 'Folder' });
    let n = 0;
    for (const col of s.columns) {
      const o = objectIn(s, col.id), title = o.name && !/^Col\d+$/i.test(o.name) ? o.name : '';
      if (o.bones) report.partly.add('bones');
      if (col.kind === 'sound') { rows.unshift(...(await sounds(col, title))); continue; }
      if (col.kind !== 'level') continue;
      const list = await blocks(col, depth);
      if (!depth) onStep?.(++n / s.columns.length);
      if (!list.length) continue;
      made.set(col.id, list);
      const blend = s.blends.get(col.id), blur = s.blurs.get(col.id);
      for (const c of list) {
        if (title && list.length === 1) c.name = title;
        c.opacity = col.opacity * (blend?.opacity ?? 1);
        if (blend) c.blend = blend.mode as BlendMode;
        if (col.mask) { c.mask = 'alpha'; c.maskInvert = col.maskInvert; }
        if (blur && blur > 0) c.keys = [...c.keys, { kind: 'blur', expanded: false, channels: { amount: [{ frame: 0, value: Math.min(1, (blur * k) / (Math.max(W, H) * 0.05)), ease: 'linear' }] }, options: {} }];
      }
      const t = track(title || list[0].name, list);
      if (col.hidden) t.hidden = true;
      const f = depth ? undefined : folderIds.get(col.folders[0]);
      if (f) t.folder = f.id;
      rows.unshift(t);
      report.layers++;
    }

    // what others are linked to must be there for as long as they are: a column that is not gets an empty group for its motion
    const carriers = new Map<string, string>(), helpers: Track[] = [];
    const flat = (id: string): boolean => lineage(s, id).every((o) => !deep(s, o.id));
    function carrier(id: string): string | undefined {
      if (!id || id === 'None' || carriers.size > 4000) return undefined;
      const o = objectIn(s, id);
      if (o.camera) return undefined;
      const have = carriers.get(id);
      if (have !== undefined) return have || undefined;
      carriers.set(id, '');   // a loop in the file ends here
      const own = made.get(id);
      if (own?.length === 1 && own[0].start === 0 && own[0].duration >= s.length && flat(id)) { carriers.set(id, own[0].id); return own[0].id; }
      const up = carrier(o.parent);
      if (atRest(o)) { carriers.set(id, up ?? ''); return up; }
      const m = motion(o, 0, Math.max(1, s.length));
      const c = content('group', 0, Math.max(1, s.length), { name: o.name || (id === 'Table' ? 'Table' : id.replace(/^Peg/, 'Pegbar ').replace(/^Col/, 'Column ')), tracks: [], ...m, ...(up ? { parent: up } : {}) });
      carriers.set(id, c.id);
      helpers.push(track(c.name, [c]));
      return c.id;
    }
    for (const [id, list] of made) {
      const o = objectIn(s, id), up = flat(id) ? carrier(o.parent) : undefined;
      for (const c of list) {
        const m = flat(id) ? motion(o, c.start, c.duration) : depthMotion(s, id, c.start, c.duration);
        const own = c.transform.scale;   // a video's size on the stage
        c.transform = own === 1 ? m.transform : { ...m.transform, scale: m.transform.scale * own };
        if (m.pivot) c.pivot = m.pivot;
        c.keys = [...m.keys, ...c.keys];
        if (own !== 1) for (const lane of m.keys) for (const ch of ['scaleX', 'scaleY']) lane.channels[ch] = lane.channels[ch].map((q) => ({ ...q, value: q.value * own }));
        if (up && up !== c.id) c.parent = up;
      }
    }
    // front to back by depth where the scene has any, else the order of the columns
    const z = new Map<string, number>();
    for (const id of made.keys()) z.set(id, depthAt(s, id, 0));
    if ([...z.values()].some(Boolean)) { const of = new Map<Track, number>(); for (const [id, list] of made) for (const t of rows) if (t.content === list) of.set(t, z.get(id) ?? 0); rows.sort((a, b) => (of.get(b) ?? -Infinity) - (of.get(a) ?? -Infinity)); }
    const folders = [...folderIds.values()].filter((f) => rows.some((t) => t.folder === f.id));
    return { tracks: [...rows, ...helpers], folders };
  }

  async function sounds(col: Column, title: string): Promise<Track[]> {
    const list: Content[] = [];
    for (const s of col.sounds) {
      const f = files.find(s.level.path, scenePath);
      if (!f) { miss(s.level.path.split('/').pop() ?? s.level.name); continue; }
      try {
        const have = [...Object.values(movie.assets)].find((a) => a.kind === 'audio' && a.name === f.name.replace(/\.[^.]+$/, ''));
        let asset = have;
        if (!asset) { const got = await host.media(f); asset = got.asset; blobs.set(asset.id, got.blob); movie.assets[asset.id] = asset; }
        const total = Math.max(1, Math.round((asset.seconds ?? 0) * scene.fps)), start = s.start + s.trimStart, len = total - s.trimStart - s.trimEnd;
        if (len < 1) continue;
        const cut = Math.max(0, -start);
        if (len - cut < 1) continue;
        list.push(content('audio', start + cut, len - cut, { name: asset.name, asset: asset.id, offset: s.trimStart + cut, volume: col.volume }));
      } catch (e) { fail(s.level.name, e); }
    }
    if (!list.length) return [];
    // sounds that overlap go on layers of their own
    const rows: Track[] = [];
    for (const c of list.sort((a, b) => a.start - b.start)) {
      const t = rows.find((r) => r.content.every((o) => o.start + o.duration <= c.start));
      if (t) t.content.push(c); else rows.push(track(title || c.name, [c]));
    }
    if (col.hidden) for (const t of rows) t.mute = true;
    return rows;
  }

  const main = await sheet(scene.sheet, 0);
  movie.tracks = main.tracks.length ? main.tracks : [track('Track 1')];
  if (main.folders.length) movie.folders = main.folders;
  const lane = cameraLane(scene.sheet);
  if (lane) movie.camera = { keys: [lane] };
  return { movie, blobs, report };
}

/** Dots per inch written in a PNG, TIFF or JPEG file; 0 when it says nothing. */
export async function fileDpi(file: Blob): Promise<number> {
  const b = new Uint8Array(await file.slice(0, 1 << 16).arrayBuffer()), dv = new DataView(b.buffer);
  try {
    if (b[0] === 0x89 && b[1] === 0x50) {
      for (let p = 8; p + 21 <= b.length;) {
        const len = dv.getUint32(p), type = String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7]);
        if (type === 'pHYs') return b[p + 16] === 1 ? Math.round(dv.getUint32(p + 8) * 0.0254 * 100) / 100 : 0;
        if (type === 'IDAT') return 0;
        p += 12 + len;
      }
      return 0;
    }
    if (b[0] === 0xff && b[1] === 0xd8 && b[6] === 0x4a && b[7] === 0x46) { const u = b[13], x = dv.getUint16(14); return u === 1 ? x : u === 2 ? x * 2.54 : 0; }
    if ((b[0] === 0x49 && b[1] === 0x49) || (b[0] === 0x4d && b[1] === 0x4d)) {
      const le = b[0] === 0x49, at = dv.getUint32(4, le);
      const whole = new DataView(at + 6 < b.length ? b.buffer : await file.arrayBuffer());
      const n = whole.getUint16(at, le);
      let x = 0, unit = 2;
      for (let i = 0; i < n; i++) {
        const e = at + 2 + i * 12, tag = whole.getUint16(e, le);
        if (tag === 282) { const o = whole.getUint32(e + 8, le); const v = o + 8 <= whole.byteLength ? whole : new DataView(await file.arrayBuffer()); x = v.getUint32(o, le) / (v.getUint32(o + 4, le) || 1); }
        if (tag === 296) unit = whole.getUint16(e + 8, le);
      }
      return unit === 2 ? x : unit === 3 ? x * 2.54 : 0;
    }
  } catch { /* a damaged header says nothing */ }
  return 0;
}
