// Generating through a Comfy server: the source pictures come from the selected blocks, the job runs on the engine,
// and the results come back through the same import as any file, placed on new tracks at the source's start in one step.
import type { Engine } from '../../engine/engine';
import * as ops from '../../engine/ops';
import type { Renderer } from '../../engine/render';
import type { Asset, Content, Movie, Track } from '../../engine/types';
import { importMedia, importSequence, type ImportResult } from '../../media/import';
import { firstPictures } from '../../media/plan';
import type { VideoPool } from '../../media/video';
import { comfyApi, type ComfyJob, type ComfyJobState, type ComfyWorkflow } from '../../io/comfy-api';

export type ComfyMode = 'fluid' | 'animate' | 'erase' | 'add' | 'relight' | 'matte' | 'upscale';
export const MODE_WORKFLOW: Record<ComfyMode, string> = {
  fluid: 'video.fluid', animate: 'video.animate', erase: 'video.clean', add: 'video.shot', relight: 'video.shot', matte: 'video.matte', upscale: 'video.upscale',
};
export const MODE_LABEL: Record<ComfyMode, string> = {
  fluid: 'Fluid shot from flipbook keyframes', animate: 'Animate a drawing', erase: 'Erase on a video', add: 'Add to a video', relight: 'Relight a video', matte: 'Matte', upscale: 'Upscale',
};
export const MODES = Object.keys(MODE_WORKFLOW) as ComfyMode[];

export interface ComfyDeps { engine: Engine; renderer: Renderer; video: VideoPool }
export interface Sources { video: Content | null; paint: Content | null; flip: Content | null; still: Content | null }
export interface Placed { blocks: number; text: string }

const PAINTED: ReadonlyArray<Content['kind']> = ['drawing', 'flipbook', 'image'];
const isMedia = (type: string): boolean => ['image', 'mask', 'frames', 'movie', 'video', 'keyframes'].includes(type);
export const plainSlot = (type: string): boolean => !isMedia(type) && type !== 'points';

function find(tracks: Track[], id: string): { c: Content; row: number } | null {
  for (let i = 0; i < tracks.length; i++) for (const c of tracks[i].content) if (c.id === id) return { c, row: i };
  return null;
}

/** The blocks a mode works from: the selected ones, and for a video the drawing painted over it at its start. */
export function sources(engine: Engine): Sources {
  const m = engine.movie;
  const out: Sources = { video: null, paint: null, flip: null, still: null };
  if (!m) return out;
  const picked = engine.selection.content.map((id) => find(m.tracks, id)).filter((x): x is { c: Content; row: number } => !!x);
  const vid = picked.find((x) => x.c.kind === 'video');
  out.video = vid?.c ?? null;
  out.flip = picked.find((x) => x.c.kind === 'flipbook')?.c ?? null;
  const painted = picked.find((x) => PAINTED.includes(x.c.kind));
  out.still = painted?.c ?? null;
  if (vid) {
    const over = picked.find((x) => x.c.kind === 'drawing' || x.c.kind === 'flipbook');
    if (over) out.paint = over.c;
    else for (let r = vid.row - 1; r >= 0 && !out.paint; r--) {
      const hit = m.tracks[r].content.find((c) => (c.kind === 'drawing' || c.kind === 'flipbook') && c.start <= vid.c.start && c.start + c.duration > vid.c.start);
      if (hit) out.paint = hit;
    }
  }
  return out;
}

/** What the mode needs and is missing, in words; empty when it can run. */
export function missing(mode: ComfyMode, s: Sources): string {
  if (mode === 'fluid') return s.flip ? '' : 'Select a Flipbook with the painted keyframes.';
  if (mode === 'animate') return s.still ? '' : 'Select a Drawing, Flipbook or picture to animate.';
  if (!s.video) return 'Select a video block.';
  if ((mode === 'erase' || mode === 'add' || mode === 'relight') && !s.paint) return 'Paint over the video\'s first frame on a Drawing above it.';
  return '';
}

function canvas(m: Movie): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = m.width;
  c.height = m.height;
  return c;
}

const png = (c: HTMLCanvasElement, name: string): Promise<File> => new Promise((res, rej) => c.toBlob((b) => (b ? res(new File([b], name, { type: 'image/png' })) : rej(new Error('The picture could not be made.'))), 'image/png'));

function draw(d: ComfyDeps, m: Movie, c: Content, local: number, into: HTMLCanvasElement): void {
  d.renderer.thumb(into.getContext('2d') as CanvasRenderingContext2D, m, c, local, m.width, m.height);
}

async function still(d: ComfyDeps, m: Movie, blocks: Array<{ c: Content; local: number }>, name: string): Promise<File> {
  await firstPictures(d.video, m, blocks.map((b) => b.c));
  const cv = canvas(m);
  for (const b of blocks) draw(d, m, b.c, b.local, cv);
  return png(cv, name);
}

/** The painted strokes as a mask: white where paint is, black elsewhere. */
async function paintMask(d: ComfyDeps, m: Movie, paint: Content, local: number): Promise<File> {
  const cv = canvas(m);
  draw(d, m, paint, local, cv);
  const ctx = cv.getContext('2d') as CanvasRenderingContext2D;
  const img = ctx.getImageData(0, 0, cv.width, cv.height);
  const p = img.data;
  for (let i = 0; i < p.length; i += 4) { const v = p[i + 3] > 8 ? 255 : 0; p[i] = v; p[i + 1] = v; p[i + 2] = v; p[i + 3] = 255; }
  ctx.putImageData(img, 0, 0);
  return png(cv, 'mask.png');
}

/** The local frames where each drawing of the first row starts, moved onto the 8k grid the video workflows step on. */
function keyFrames(c: Content): number[] {
  const row = c.flip.find((f) => !f.hidden) ?? c.flip[0];
  if (!row) return [0];
  const out = new Set<number>();
  let at = 0;
  for (const f of row.frames) {
    if (at >= c.duration) break;
    out.add(Math.min(Math.round(at / 8) * 8, Math.floor((c.duration - 1) / 8) * 8));
    at += Math.max(1, f.hold);
  }
  return [...out].sort((a, b) => a - b);
}

function videoFile(d: ComfyDeps, m: Movie, c: Content): File {
  const a = c.asset ? m.assets[c.asset] : undefined;
  const blob = c.asset ? d.engine.assets.get(c.asset) : undefined;
  if (!a || !blob) throw new Error('The video block\'s file is not loaded.');
  return new File([blob], a.name || 'source.mp4', { type: a.mime || blob.type });
}

/** The block a result lines up with: its start, and the track row it goes above. */
export function anchor(mode: ComfyMode, s: Sources): Content | null {
  return mode === 'fluid' ? s.flip : mode === 'animate' ? s.still : s.video;
}

/** Fills each media slot of the workflow from the selected blocks. */
export async function collect(d: ComfyDeps, mode: ComfyMode, wf: ComfyWorkflow, s: Sources): Promise<{ files: Array<{ slot: string; file: File }>; slots: Record<string, unknown> }> {
  const m = d.engine.movie;
  if (!m) throw new Error('Open a movie first.');
  const files: Array<{ slot: string; file: File }> = [];
  const slots: Record<string, unknown> = {};
  for (const slot of wf.slots) {
    const t = slot.type;
    if (t === 'video' || t === 'movie' || t === 'frames') {
      if (s.video && mode !== 'fluid' && mode !== 'animate') files.push({ slot: slot.name, file: videoFile(d, m, s.video) });
    } else if (t === 'mask') {
      if (s.paint) files.push({ slot: slot.name, file: await paintMask(d, m, s.paint, Math.max(0, (s.video?.start ?? s.paint.start) - s.paint.start)) });
    } else if (t === 'image') {
      let blocks: Array<{ c: Content; local: number }> = [];
      if (mode === 'fluid' && s.flip) blocks = [{ c: s.flip, local: 0 }];
      else if (mode === 'animate' && s.still) blocks = [{ c: s.still, local: 0 }];
      else if (s.video) {
        blocks = [{ c: s.video, local: 0 }];
        if (s.paint && (mode === 'add' || mode === 'relight')) blocks.push({ c: s.paint, local: Math.max(0, s.video.start - s.paint.start) });
      }
      if (blocks.length) files.push({ slot: slot.name, file: await still(d, m, blocks, 'first.png') });
    } else if (t === 'keyframes' && s.flip) {
      const list: number[] = [];
      for (const f of keyFrames(s.flip)) {
        const name = `key-${String(f).padStart(5, '0')}.png`;
        files.push({ slot: slot.name, file: await still(d, m, [{ c: s.flip, local: f }], name) });
        list.push(f);
      }
      slots[slot.name] = list;
    }
  }
  return { files, slots };
}

const SLEEP = (ms: number, signal: AbortSignal): Promise<void> => new Promise((res) => {
  const id = window.setTimeout(res, ms);
  signal.addEventListener('abort', () => { window.clearTimeout(id); res(); }, { once: true });
});

/** Follows the job until it ends, handing each state to `tick`. */
export async function follow(job: ComfyJob, tick: (s: ComfyJobState) => void, signal: AbortSignal): Promise<ComfyJob> {
  let cur = job;
  while (cur.state === 'queued' || cur.state === 'running') {
    await SLEEP(600, signal);
    if (signal.aborted) return cur;
    try {
      const s = await comfyApi.job(cur.id);
      cur = s.job;
      tick(s);
    } catch (e) {
      if (signal.aborted) return cur;
      throw e;
    }
  }
  return cur;
}

const EXT: Record<string, string> = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'image/png': 'png', 'image/webp': 'webp', 'image/jpeg': 'jpg' };

/** Brings the job's results in: the shot as a video block on a new track at the anchor's start, a matte or mask on its own
 *  track above it, all in one undo step. A text output is handed back instead. */
export async function land(d: ComfyDeps, mode: ComfyMode, wf: ComfyWorkflow, job: ComfyJob, s: Sources, prompt: string, signal: AbortSignal): Promise<Placed> {
  const m = d.engine.movie;
  const at = anchor(mode, s);
  if (!m || !at) return { blocks: 0, text: '' };
  const fps = m.fps;
  let n = 0;
  let text = '';
  const got: Array<{ r: ImportResult; mask: boolean }> = [];
  for (const out of job.outputs ?? []) {
    const blobs: File[] = [];
    for (const f of out.files) {
      const b = await comfyApi.file(job.id, n++, signal);
      blobs.push(new File([b], f.name || `result.${EXT[b.type] ?? 'bin'}`, { type: b.type }));
    }
    if (out.kind === 'text') { text = out.text ?? (blobs[0] ? await blobs[0].text() : ''); continue; }
    if (!blobs.length) continue;
    const mask = out.kind === 'mask' || out.kind === 'matte';
    const r = blobs.length > 1 || out.kind === 'frames'
      ? await importSequence(blobs, m, at.start, out.fps || fps)
      : await importMedia(blobs[0], m, at.start);
    got.push({ r, mask });
  }
  if (!got.length) return { blocks: 0, text };
  const all = got.flatMap((g) => g.r.assets);
  const pics = new Map<string, Blob>();
  for (const { asset, blob } of all) { d.engine.assets.set(asset.id, blob); if (asset.kind === 'image' || asset.kind === 'pixels') pics.set(asset.id, blob); }
  await d.renderer.preload(pics);
  await firstPictures(d.video, m, got.flatMap((g) => g.r.contents));
  const note: NonNullable<Asset['generated']> = { workflow: wf.id, version: wf.version, mode, seed: job.seed_used ?? -1, job: job.id, ...(prompt ? { prompt } : {}), source: at.id };
  const table = Object.fromEntries(all.map((a) => [a.asset.id, { ...a.asset, generated: note }]));
  let blocks = 0;
  d.engine.run(`Comfy: ${wf.title}`, (mv: Movie) => {
    let next: Movie = { ...mv, assets: { ...mv.assets, ...table } };
    const row = Math.max(0, next.tracks.findIndex((tr) => tr.content.some((c) => c.id === at.id)));
    const ids: string[] = [];
    // the shot first, then each mask above it, so the mask sits directly over what it cuts
    for (const g of [...got.filter((x) => !x.mask), ...got.filter((x) => x.mask)]) {
      for (const c0 of g.r.contents) {
        const c: Content = { ...c0, start: at.start, ...(g.mask ? { mask: 'luminance' as const } : {}) };
        const added = ops.addTrack(next, row, c.name);
        next = ops.placeContent(added.movie, added.track.id, c, row).movie;
        ids.push(c.id);
      }
    }
    blocks = ids.length;
    return { movie: next, select: ids };
  });
  return { blocks, text };
}

export const randomSeed = (): number => Math.floor(Math.random() * 2 ** 31);

let shared: ComfyDeps | null = null;
/** The window's renderer and video pool, for runs an agent asks for. */
export function setComfyDeps(d: ComfyDeps): void { shared = d; }

/** A run an agent asked for, on the window's selection: the mode's workflow with the given values, landed like the card does. */
export async function runComfyFromAgent(req: { mode: string; prompt?: string; seed?: number; slots?: Record<string, unknown> }): Promise<Placed> {
  const d = shared;
  if (!d || !d.engine.movie) return { blocks: 0, text: 'Open a movie first.' };
  if (!(MODES as string[]).includes(req.mode)) return { blocks: 0, text: `Unknown mode. Use one of: ${MODES.join(', ')}.` };
  const mode = req.mode as ComfyMode;
  const wf = (await comfyApi.workflows()).find((w) => w.id === MODE_WORKFLOW[mode]);
  if (!wf) return { blocks: 0, text: 'This Comfy server has no workflow for this mode.' };
  const s = sources(d.engine);
  const need = missing(mode, s);
  if (need) return { blocks: 0, text: need };
  const media = await collect(d, mode, wf, s);
  const values: Record<string, unknown> = { ...(req.slots ?? {}), ...media.slots };
  for (const slot of wf.slots) {
    if (req.prompt !== undefined && slot.type === 'text' && /prompt/i.test(slot.name) && !/neg/i.test(slot.name)) values[slot.name] = req.prompt;
    if (req.seed !== undefined && slot.type === 'seed') values[slot.name] = req.seed;
  }
  const ctrl = new AbortController();
  const job = await follow(await comfyApi.run(wf.id, values, media.files, true, ctrl.signal), () => undefined, ctrl.signal);
  if (job.state !== 'done') return { blocks: 0, text: job.error?.message || 'The job did not finish.' };
  return land(d, mode, wf, job, s, req.prompt ?? '', ctrl.signal);
}
