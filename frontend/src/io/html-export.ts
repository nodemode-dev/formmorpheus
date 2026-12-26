// The movie as one web page (#44 part 5): every frame drawn into the page as a picture and played on a canvas at
// the movie's frame rate, with Button symbols that answer the pointer. A button's Up, Over, Down and Hit frames are
// drawn once each, as at the first frame of its block; the page shows the one the pointer asks for while the block
// is on, hit-tests against the Hit picture (else Up), and runs its click action: play or pause, go to a marker, or
// open a link. The page needs nothing else: no script or picture is fetched.
import type { Renderer } from '../engine/render';
import { markersOf } from '../engine/marker-ops';
import { symbolById } from '../engine/symbols';
import type { ButtonAction, Content, Movie, SymbolDef } from '../engine/types';

export interface HtmlExportOptions {
  /** Width of the page's pictures in pixels; the height keeps the movie's shape. */
  width: number;
  /** Called after each frame drawn, with how many of how many. */
  progress?: (done: number, total: number) => void;
}

interface PageButton { start: number; end: number; states: string[]; action: ButtonAction; name: string }

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error ?? new Error('read'));
    r.readAsDataURL(blob);
  });
}

/** The frame of each button state in its symbol: its label when it has one, else 0, 1, 2 and 3. */
export function stateFrames(def: SymbolDef): number[] {
  return ['Up', 'Over', 'Down', 'Hit'].map((name, i) => {
    const l = (def.labels ?? []).find((x) => x.name.toLowerCase() === name.toLowerCase());
    return Math.max(0, Math.min(def.duration - 1, l ? l.frame : i));
  });
}

/** Top-level Button instances: the ones the page makes clickable (buttons inside other symbols stay pictures). */
export function pageButtons(m: Movie): Array<{ c: Content; def: SymbolDef }> {
  const out: Array<{ c: Content; def: SymbolDef }> = [];
  for (const tr of m.tracks) {
    if (tr.hidden) continue;
    for (const c of tr.content) {
      const def = c.symbol ? symbolById(m, c.symbol.id) : null;
      if (def?.type === 'button' && !c.hidden) out.push({ c, def });
    }
  }
  return out;
}

export async function exportHtml(m: Movie, renderer: Renderer, opts: HtmlExportOptions): Promise<Blob> {
  const w = Math.max(16, Math.min(m.width, Math.round(opts.width)));
  const h = Math.max(16, Math.round((w * m.height) / m.width));
  const view = { scale: w / m.width, ox: 0, oy: 0, width: w, height: h };
  const buttons = pageButtons(m);
  const ids = new Set(buttons.map((b) => b.c.id));
  // the frames without the buttons, which the page draws over them
  const base: Movie = { ...m, tracks: m.tracks.map((tr) => ({ ...tr, content: tr.content.map((c) => (ids.has(c.id) ? { ...c, hidden: true as const } : c)) })) };
  const draw = async (movie: Movie, frame: number, alpha: boolean, noCamera = false): Promise<Blob> => {
    await renderer.prepareFrame(movie, frame);
    const cv = new OffscreenCanvas(w, h);
    renderer.drawFrame(cv.getContext('2d') as unknown as CanvasRenderingContext2D, movie, frame, view, { backstage: false, background: alpha ? 'transparent' : movie.background, transparentChecker: null, keepAlpha: alpha, noCamera, exact: true });
    return cv.convertToBlob(alpha ? { type: 'image/png' } : { type: 'image/jpeg', quality: 0.86 });
  };
  const total = m.duration + buttons.length * 4;
  let done = 0;
  const frames: string[] = [];
  for (let f = 0; f < m.duration; f++) {
    frames.push(await dataUrl(await draw(base, f, m.transparent)));
    opts.progress?.(++done, total);
  }
  const page: PageButton[] = [];
  for (const { c, def } of buttons) {
    const states: string[] = [];
    for (const sf of stateFrames(def)) {
      const one: Movie = { ...m, transparent: true, tracks: [{ id: 'b', name: '', hidden: false, content: [{ ...c, offset: sf, symbol: { ...(c.symbol as NonNullable<Content['symbol']>), play: 'single' } }] }] };
      states.push(await dataUrl(await draw(one, c.start, true)));
      opts.progress?.(++done, total);
    }
    page.push({ start: c.start, end: c.start + c.duration, states, action: c.onClick ?? { kind: 'play' }, name: c.name });
  }
  const markers: Record<string, number> = {};
  for (const mk of markersOf(m)) if (mk.name) markers[mk.name] = mk.frame;
  const data = { w, h, fps: m.fps, loop: m.playback !== 'oneshot', frames, buttons: page, markers };
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(m.name)}</title>
<style>
html, body { margin: 0; height: 100%; background: #0d0d0f; }
body { display: grid; place-items: center; }
.stage { position: relative; width: min(100vw, calc(100vh * ${w} / ${h})); aspect-ratio: ${w} / ${h}; }
canvas { display: block; width: 100%; height: 100%; }
.pp { position: absolute; inset-inline-end: 10px; inset-block-end: 10px; width: 34px; height: 34px; border: 0; border-radius: 50%; background: rgba(0, 0, 0, 0.55); color: #fff; cursor: pointer; display: grid; place-items: center; }
.pp svg { width: 16px; height: 16px; }
</style>
</head>
<body>
<div class="stage"><canvas width="${w}" height="${h}" aria-label="${esc(m.name)}"></canvas><button class="pp" type="button" aria-label="Play or pause"></button></div>
<script>
const D = ${JSON.stringify(data).replace(/</g, '\\u003c')};
const cv = document.querySelector('canvas'), ctx = cv.getContext('2d'), pp = document.querySelector('.pp');
const PLAY = '<svg viewBox="0 0 16 16"><path d="M4 2.5v11l9-5.5z" fill="currentColor"/></svg>', PAUSE = '<svg viewBox="0 0 16 16"><path d="M4 2.5h3v11H4zM9 2.5h3v11H9z" fill="currentColor"/></svg>';
const load = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(i); i.src = src; });
let frames = [], buttons = [], frame = 0, playing = true, last = 0, over = -1, down = -1;
const masks = [];
function hit(b, x, y) {
  const k = masks[b]; if (!k) return false;
  const px = Math.floor(x), py = Math.floor(y);
  if (px < 0 || py < 0 || px >= D.w || py >= D.h) return false;
  return k[(py * D.w + px) * 4 + 3] > 8;
}
function at(e) { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * D.w / r.width, (e.clientY - r.top) * D.h / r.height]; }
function which(e) { const [x, y] = at(e); for (let i = D.buttons.length - 1; i >= 0; i--) { const b = D.buttons[i]; if (frame >= b.start && frame < b.end && hit(i, x, y)) return i; } return -1; }
function paint() {
  ctx.clearRect(0, 0, D.w, D.h);
  if (frames[frame]) ctx.drawImage(frames[frame], 0, 0);
  D.buttons.forEach((b, i) => { if (frame < b.start || frame >= b.end) return; const s = i === down && i === over ? 2 : i === over ? 1 : 0; const img = buttons[i][s]; if (img) ctx.drawImage(img, 0, 0); });
  pp.innerHTML = playing ? PAUSE : PLAY;
}
function tick(t) {
  const step = 1000 / D.fps, gap = t - last;
  let n = Math.floor(gap / step + 0.05);
  if (!playing || !last) last = t;
  else if (n > 0) {
    if (gap > step + 1000) { n = 1; last = t; } else last += n * step;
    if (frame + n < D.frames.length) frame += n;
    else if (D.loop) frame = (frame + n) % D.frames.length;
    else { frame = D.frames.length - 1; playing = false; }
    paint();
  }
  requestAnimationFrame(tick);
}
function run(a) {
  if (!a || a.kind === 'play') { playing = !playing; }
  else if (a.kind === 'goto' && a.marker in D.markers) { frame = D.markers[a.marker]; playing = true; }
  else if (a.kind === 'url') { window.open(a.href, '_blank', 'noopener'); }
  paint();
}
cv.addEventListener('pointermove', (e) => { const i = which(e); if (i !== over) { over = i; cv.style.cursor = i >= 0 ? 'pointer' : 'default'; paint(); } });
cv.addEventListener('pointerleave', () => { over = -1; down = -1; paint(); });
cv.addEventListener('pointerdown', (e) => { down = which(e); paint(); });
cv.addEventListener('pointerup', (e) => { const i = which(e); if (i >= 0 && i === down) run(D.buttons[i].action); down = -1; paint(); });
pp.addEventListener('click', () => { playing = !playing; paint(); });
(async () => {
  frames = await Promise.all(D.frames.map(load));
  buttons = await Promise.all(D.buttons.map((b) => Promise.all(b.states.map(load))));
  const off = document.createElement('canvas'); off.width = D.w; off.height = D.h; const oc = off.getContext('2d', { willReadFrequently: true });
  buttons.forEach((s, i) => {
    oc.clearRect(0, 0, D.w, D.h); oc.drawImage(s[3], 0, 0);
    let px = oc.getImageData(0, 0, D.w, D.h).data, any = false;
    for (let k = 3; k < px.length; k += 4) if (px[k] > 8) { any = true; break; }
    if (!any) { oc.clearRect(0, 0, D.w, D.h); oc.drawImage(s[0], 0, 0); px = oc.getImageData(0, 0, D.w, D.h).data; }
    masks[i] = px;
  });
  paint();
  requestAnimationFrame(tick);
})();
</script>
</body>
</html>
`;
  return new Blob([html], { type: 'text/html' });
}
