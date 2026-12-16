// The animatic player over the Board (#87): the panels in order at their lengths, with their dissolves and wipes,
// camera directions, pictures, and the panels' and the board's sounds, timed on the audio clock so picture and sound
// stay together. It reads the movie and never changes it.
import type { Engine } from '../engine/engine';
import { animaticAt, boardOf, panelStarts } from '../engine/board';
import type { BoardPanel, Movie } from '../engine/types';
import { boardImage, boardImageSettled } from './board-images';
import { drawCams, drawPanel } from './board-view';
import { el, q, setHidden, setText } from './dom';
import { t } from './i18n';
import { icon } from './icons';

export class BoardAnimatic {
  readonly root: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly shots = new WeakMap<BoardPanel, { cv: OffscreenCanvas; w: number; final: boolean }>();
  private readonly buffers = new Map<string, AudioBuffer>();
  private audio: AudioContext | null = null;
  private sources: AudioScheduledSourceNode[] = [];
  private playing = false;
  private frame = 0;
  private t0 = 0;
  private from = 0;
  private raf = 0;
  private run = 0;

  constructor(private readonly engine: Engine, host: HTMLElement) {
    this.root = el(`<div class="fm-bd-player" role="dialog" aria-label="${t('Animatic')}" tabindex="-1" hidden>
<div class="fm-bd-pbar"><span class="fm-bd-title">${t('Animatic')}</span><span class="fm-bd-ptime"></span><span class="fm-fr-gap"></span>
<button class="fm-fr-ic" type="button" data-p="restart" title="${t('From the Start')}" aria-label="${t('From the Start')}">${icon('undo', 14)}</button>
<button class="fm-fr-ic" type="button" data-p="play" title="${t('Play')}" aria-label="${t('Play')}"><span data-on>${icon('play', 14)}</span><span data-off hidden>${icon('pause', 14)}</span></button>
<button class="fm-fr-ic" type="button" data-p="close" title="${t('Close')}" aria-label="${t('Close')}">${icon('close', 14)}</button></div>
<div class="fm-bd-pview"><canvas class="fm-bd-pcanvas"></canvas></div>
<p class="fm-bd-pcap"></p>
</div>`);
    host.appendChild(this.root);
    this.canvas = q<HTMLCanvasElement>(this.root, '.fm-bd-pcanvas');
    q(this.root, '.fm-bd-pbar').addEventListener('click', (e) => {
      const act = (e.target as HTMLElement).closest<HTMLElement>('[data-p]')?.dataset.p;
      if (act === 'close') this.close();
      else if (act === 'play') this.toggle();
      else if (act === 'restart') { this.halt(); this.frame = 0; this.play(); }
    });
    this.canvas.addEventListener('click', () => this.toggle());
    this.root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.close(); }
      else if (e.key === ' ') { e.preventDefault(); e.stopPropagation(); this.toggle(); }
    });
    new ResizeObserver(() => { if (!this.root.hidden) this.draw(); }).observe(this.canvas);
  }

  get open(): boolean { return !this.root.hidden; }

  /** Opens over the board at `panel`'s start (null: the start) and plays. */
  show(panel: string | null): void {
    const m = this.engine.movie;
    if (!m || !boardOf(m).panels.length) return;
    const b = boardOf(m), { starts } = panelStarts(b);
    const i = panel ? b.panels.findIndex((p) => p.id === panel) : -1;
    this.frame = i > 0 ? starts[i] : 0;
    setHidden(this.root, false);
    this.root.focus({ preventScroll: true });
    this.draw();
    this.play();
  }

  close(): void {
    this.halt();
    setHidden(this.root, true);
  }

  toggle(): void {
    if (this.playing) this.halt();
    else this.play();
  }

  private async play(): Promise<void> {
    const m = this.engine.movie;
    if (!m) return;
    const b = boardOf(m), { total } = panelStarts(b);
    if (this.frame >= total - 1) this.frame = 0;
    const run = ++this.run;
    this.playing = true;
    this.mark();
    const ctx = this.ensureAudio();
    const want = [...new Set([...b.panels.map((p) => p.sound?.asset), b.sound?.asset].filter((a): a is string => !!a))];
    if (ctx) await Promise.all(want.map((a) => this.decode(ctx, a)));
    if (run !== this.run || !this.playing) return;
    if (ctx?.state === 'suspended') await ctx.resume().catch(() => undefined);
    this.from = this.frame;
    this.t0 = this.clock();
    if (ctx) this.schedule(ctx, m, this.from / m.fps);
    const tick = (): void => {
      if (run !== this.run) return;
      const mm = this.engine.movie;
      if (!mm) { this.halt(); return; }
      const end = panelStarts(boardOf(mm)).total;
      this.frame = Math.min(end - 1, this.from + Math.floor((this.clock() - this.t0) * mm.fps));
      this.draw();
      if (this.clock() - this.t0 >= (end - this.from) / mm.fps) { this.halt(); return; }
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  private halt(): void {
    this.run++;
    this.playing = false;
    cancelAnimationFrame(this.raf);
    for (const s of this.sources) { try { s.stop(); } catch { /* already ended */ } s.disconnect(); }
    this.sources = [];
    this.mark();
  }

  private mark(): void {
    setHidden(q(this.root, '[data-on]'), this.playing);
    setHidden(q(this.root, '[data-off]'), !this.playing);
    const b = q(this.root, '[data-p="play"]');
    const label = this.playing ? t('Pause') : t('Play');
    if (b.title !== label) { b.title = label; b.setAttribute('aria-label', label); }
  }

  private clock(): number { return this.audio ? this.audio.currentTime : performance.now() / 1000; }

  private ensureAudio(): AudioContext | null {
    if (this.audio) return this.audio;
    const Ctor = (globalThis as unknown as { AudioContext?: typeof AudioContext }).AudioContext;
    this.audio = Ctor ? new Ctor() : null;
    return this.audio;
  }

  private async decode(ctx: AudioContext, asset: string): Promise<void> {
    if (this.buffers.has(asset)) return;
    const blob = this.engine.assets.get(asset);
    if (!blob) return;
    try { this.buffers.set(asset, await ctx.decodeAudioData(await blob.arrayBuffer())); } catch { /* a sound the browser cannot decode stays silent */ }
  }

  /** Every sound that is heard from `at` seconds on, each started where it should be at that moment. */
  private schedule(ctx: AudioContext, m: Movie, at: number): void {
    const b = boardOf(m), { starts, total } = panelStarts(b);
    const now = ctx.currentTime;
    const one = (asset: string, trim: number, volume: number, start: number, length: number): void => {
      const buf = this.buffers.get(asset);
      if (!buf || start + length <= at) return;
      const into = Math.max(0, at - start), off = trim + into, left = Math.min(length - into, buf.duration - off);
      if (left <= 0) return;
      const src = ctx.createBufferSource(), gain = ctx.createGain();
      src.buffer = buf; gain.gain.value = volume;
      src.connect(gain).connect(ctx.destination);
      src.start(now + Math.max(0, start - at), off, left);
      this.sources.push(src);
    };
    b.panels.forEach((p, i) => { if (p.sound) one(p.sound.asset, p.sound.trim, p.sound.volume, starts[i] / m.fps, Math.max(1, p.frames) / m.fps); });
    if (b.sound) one(b.sound.asset, b.sound.trim, b.sound.volume, 0, total / m.fps);
  }

  private shot(p: BoardPanel, m: Movie, w: number): OffscreenCanvas {
    const have = this.shots.get(p);
    if (have && have.w === w && (have.final || !boardImageSettled(p.image))) return have.cv;
    const h = Math.max(1, Math.round((w * m.height) / m.width));
    const cv = new OffscreenCanvas(w, h);
    const ctx = cv.getContext('2d') as OffscreenCanvasRenderingContext2D;
    drawPanel(ctx, p, m, 0, 0, w, boardImage(this.engine.assets, p.image));
    drawCams(ctx, p.camera, m, 0, 0, w);
    this.shots.set(p, { cv, w, final: boardImageSettled(p.image) });
    return cv;
  }

  private draw(): void {
    const m = this.engine.movie;
    if (!m) return;
    const b = boardOf(m), { total } = panelStarts(b);
    const dpr = window.devicePixelRatio || 1;
    const r = this.canvas.getBoundingClientRect();
    if (r.width < 2) return;
    const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    const ctx = this.canvas.getContext('2d') as CanvasRenderingContext2D;
    const at = animaticAt(b, Math.min(this.frame, total - 1), m.fps);
    if (!at) return;
    const A = this.shot(b.panels[at.a], m, w);
    ctx.drawImage(A, 0, 0, w, h);
    if (at.kind && at.mix > 0) {
      const B = this.shot(b.panels[at.b], m, w);
      ctx.save();
      if (at.kind === 'dissolve') ctx.globalAlpha = at.mix;
      else { ctx.beginPath(); ctx.rect(0, 0, w * at.mix, h); ctx.clip(); }
      ctx.drawImage(B, 0, 0, w, h);
      ctx.restore();
    }
    const n = at.mix >= 0.5 ? at.b : at.a, p = b.panels[n];
    setText(q(this.root, '.fm-bd-ptime'), `${t('Panel {n}').replace('{n}', String(n + 1))} / ${b.panels.length} · ${Math.round((this.frame / m.fps) * 10) / 10} s`);
    const cap = [p.note.split('\n')[0], p.dialogue ? `"${p.dialogue.replace(/\s+/g, ' ')}"` : ''].filter(Boolean).join('  ');
    setText(q(this.root, '.fm-bd-pcap'), cap);
  }
}
