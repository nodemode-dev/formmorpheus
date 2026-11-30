import type { Engine } from '../engine/engine';
import { ApiError } from '../io/api';
import { comfyApi, readinessWords, type ComfyJob, type ComfyJobState, type ComfyReadiness, type ComfySlot, type ComfyStatus, type ComfyWorkflow } from '../io/comfy-api';
import { MODES, MODE_LABEL, MODE_WORKFLOW, collect, follow, land, missing, plainSlot, randomSeed, sources, type ComfyDeps, type ComfyMode } from '../app/features/comfy-generate';
import { el, patchList, q, setClass, setDisabled, setHidden, setStyleVar, setText } from './dom';
import { enhanceSelect } from './dropdown';
import { icon } from './icons';
import { t } from './i18n';
import { barFloor } from './menu';
import '../styles/comfy-generate.css';

const STORE = 'formmorpheus.comfygen';

const isAbort = (e: unknown): boolean => e instanceof DOMException && e.name === 'AbortError';
const message = (e: unknown): string => (e instanceof ApiError || e instanceof Error ? e.message : String(e));

interface SlotForm { box: HTMLElement; read: () => Record<string, unknown>; seeds: string[]; prompt: () => string }

export class GeneratePanel {
  private readonly root: HTMLElement;
  private readonly err: HTMLElement;
  private readonly server: HTMLElement;
  private readonly mode: HTMLSelectElement;
  private readonly source: HTMLElement;
  private readonly ready: HTMLElement;
  private readonly form: HTMLElement;
  private readonly prog: HTMLElement;
  private readonly step: HTMLElement;
  private readonly preview: HTMLImageElement;
  private readonly go: HTMLButtonElement;
  private readonly retry: HTMLButtonElement;
  private readonly cancel: HTMLButtonElement;
  private readonly status: HTMLElement;
  private readonly forms = new Map<string, SlotForm>();
  private readonly readiness = new Map<string, ComfyReadiness>();
  private st: ComfyStatus | null = null;
  private workflows: ComfyWorkflow[] | null = null;
  private loading = false;
  private picked: ComfyMode;
  private ctrl: AbortController | null = null;
  private job: ComfyJob | null = null;
  private last: { mode: ComfyMode } | null = null;
  private open = false;
  private returnFocus: HTMLElement | null = null;

  constructor(private readonly deps: ComfyDeps, private readonly openSettings: () => void, private readonly onText: (text: string) => void = () => undefined) {
    const stored = (() => { try { return localStorage.getItem(STORE) ?? ''; } catch { return ''; } })();
    this.picked = (MODES as string[]).includes(stored) ? (stored as ComfyMode) : 'animate';
    const row = (label: string, control: HTMLElement): HTMLElement => {
      const r = el<HTMLElement>('<div class="fm-gen-row"><span class="fm-gen-lab"></span></div>');
      setText(q(r, '.fm-gen-lab'), t(label));
      r.appendChild(control);
      return r;
    };
    const button = (cls: string, label: string): HTMLButtonElement => { const b = el<HTMLButtonElement>(`<button class="${cls}" type="button"></button>`); setText(b, t(label)); return b; };

    this.root = el<HTMLElement>(
      '<section class="fm-gen" role="dialog" hidden data-automation-id="comfy-generate-card">' +
      '<div class="fm-gen-head"><span class="fm-gen-icon"></span><span class="fm-gen-title"></span><button class="fm-gen-x" type="button"></button></div>' +
      '<div class="fm-gen-err is-empty" role="alert"></div>' +
      '<div class="fm-gen-body"></div></section>');
    this.root.setAttribute('aria-label', t('Generate with Comfy'));
    q(this.root, '.fm-gen-icon').innerHTML = icon('genPlug', 16);
    setText(q(this.root, '.fm-gen-title'), t('Generate with Comfy'));
    const closeBtn = q<HTMLButtonElement>(this.root, '.fm-gen-x');
    closeBtn.innerHTML = icon('close', 14);
    closeBtn.setAttribute('aria-label', t('Close'));
    closeBtn.addEventListener('click', () => this.close());
    this.err = q(this.root, '.fm-gen-err');

    const serverRow = el<HTMLElement>('<div class="fm-gen-server"><span class="fm-gen-dot"></span><span class="fm-gen-servertext" aria-live="polite"></span></div>');
    this.server = serverRow;
    const settingsBtn = button('fm-gen-link', 'Comfy settings...');
    settingsBtn.dataset.automationId = 'comfy-generate-settings';
    settingsBtn.addEventListener('click', () => this.openSettings());
    serverRow.append(settingsBtn);

    this.mode = el<HTMLSelectElement>('<select class="cv-input" data-automation-id="comfy-generate-mode"></select>');
    this.mode.setAttribute('aria-label', t('Mode'));
    for (const m of MODES) this.mode.append(new Option(t(MODE_LABEL[m]), m));
    this.mode.value = this.picked;
    this.source = el<HTMLElement>('<div class="fm-gen-line" aria-live="polite"></div>');
    this.ready = el<HTMLElement>('<ul class="fm-gen-ready" aria-live="polite"></ul>');
    this.form = el<HTMLElement>('<div class="fm-gen-form"></div>');
    this.prog = el<HTMLElement>('<div class="fm-gen-prog is-idle" role="progressbar" aria-valuemin="0" aria-valuemax="100"><div class="fm-gen-fill"></div></div>');
    this.prog.setAttribute('aria-label', t('Progress'));
    this.step = el<HTMLElement>('<div class="fm-gen-line" aria-live="polite"></div>');
    const frame = el<HTMLElement>('<div class="fm-gen-preview"><img alt=""></div>');
    this.preview = q<HTMLImageElement>(frame, 'img');
    this.go = button('cv-btn fm-gen-go', 'Generate');
    this.go.dataset.automationId = 'comfy-generate-run';
    this.retry = button('cv-btn', 'Retry with another seed');
    this.retry.dataset.automationId = 'comfy-generate-retry';
    this.cancel = button('cv-btn', 'Cancel');
    this.cancel.dataset.automationId = 'comfy-generate-cancel';
    const acts = el<HTMLElement>('<div class="fm-gen-acts"></div>');
    acts.append(this.go, this.retry, this.cancel);
    this.status = el<HTMLElement>('<div class="fm-gen-line" aria-live="polite"></div>');
    q(this.root, '.fm-gen-body').append(serverRow, row('Mode', this.mode), this.source, this.ready, this.form, this.prog, this.step, frame);
    this.root.append(acts, this.status);

    (document.getElementById('overlay-root') ?? document.body).appendChild(this.root);
    enhanceSelect(this.mode);

    this.mode.addEventListener('change', () => {
      this.picked = this.mode.value as ComfyMode;
      try { localStorage.setItem(STORE, this.picked); } catch { /* this session only */ }
      this.clearErr();
      void this.loadReadiness();
      this.patch();
    });
    this.go.addEventListener('click', () => { void this.run(false); });
    this.retry.addEventListener('click', () => { void this.run(true); });
    this.cancel.addEventListener('click', () => { void this.stop(); });
    this.root.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || this.ctrl) return;
      e.preventDefault();
      e.stopPropagation();
      this.close();
    });
    this.deps.engine.on('selection', () => { if (this.open) this.patch(); });
    this.deps.engine.on('projects', () => { if (this.open) this.patch(); });
    window.addEventListener('resize', () => this.place());
    new ResizeObserver(() => this.place()).observe(this.root);
    this.patch();
  }

  // bottom-anchored like the other cards, but never above the menu bar and never taller than the room below it
  private place(): void {
    if (!this.open) return;
    const floor = barFloor();
    const cap = `${Math.max(0, Math.floor(window.innerHeight - floor - 4))}px`;
    if (this.root.style.maxHeight !== cap) this.root.style.maxHeight = cap;
    this.root.style.removeProperty('bottom');
    const r = this.root.getBoundingClientRect();
    if (r.top < floor) this.root.style.bottom = `${Math.max(4, Math.floor(window.innerHeight - floor - r.height))}px`;
  }

  get isOpen(): boolean { return this.open; }

  show(mode?: ComfyMode): void {
    if (mode) { this.picked = mode; this.mode.value = mode; }
    const was = this.open;
    this.open = true;
    if (!was) this.returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setHidden(this.root, false);
    this.patch();
    this.place();
    if (!was) this.mode.focus();
    void this.refresh();
  }

  // a running job keeps running so its result still lands
  close(): void {
    if (!this.open) return;
    this.open = false;
    const inside = this.root.contains(document.activeElement);
    setHidden(this.root, true);
    if (inside && this.returnFocus?.isConnected) this.returnFocus.focus();
    this.returnFocus = null;
  }

  async refresh(): Promise<void> {
    try {
      this.st = await comfyApi.status();
    } catch (e) {
      this.st = null;
      this.showErr(message(e));
      this.patch();
      return;
    }
    if (this.st.installed && this.st.supported !== false) {
      this.readiness.clear();
      await this.loadWorkflows();
    }
    this.patch();
  }

  private showErr(text: string): void { setText(this.err, text); setClass(this.err, 'is-empty', false); }
  private clearErr(): void { setClass(this.err, 'is-empty', true); }

  private workflow(): ComfyWorkflow | null { return this.workflows?.find((w) => w.id === MODE_WORKFLOW[this.picked]) ?? null; }

  private async loadWorkflows(): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    try {
      this.workflows = await comfyApi.workflows();
      this.clearErr();
    } catch (e) {
      this.showErr(message(e));
    } finally {
      this.loading = false;
    }
    await this.loadReadiness();
  }

  private async loadReadiness(): Promise<void> {
    const wf = this.workflow();
    if (!wf || this.readiness.has(wf.id)) return;
    if (wf.readiness) { this.readiness.set(wf.id, wf.readiness); this.patch(); return; }
    try {
      this.readiness.set(wf.id, await comfyApi.readiness(wf.id));
    } catch (e) {
      this.showErr(message(e));
    }
    this.patch();
  }


  private formFor(wf: ComfyWorkflow): SlotForm {
    const had = this.forms.get(wf.id);
    if (had) return had;
    const box = el<HTMLElement>('<div class="fm-gen-slots"></div>');
    const readers: Array<() => [string, unknown] | null> = [];
    const seeds: string[] = [];
    let prompt: () => string = () => '';
    for (const s of wf.slots.filter((x) => plainSlot(x.type))) {
      const { control, read } = this.slotControl(s);
      if (s.type === 'seed') seeds.push(s.name);
      if (s.type === 'text' && /prompt/i.test(s.name) && !/neg/i.test(s.name)) prompt = () => String(read() ?? '');
      control.dataset.automationId = `comfy-slot-${s.name}`;
      const r = el<HTMLElement>('<label class="fm-gen-row"><span class="fm-gen-lab"></span></label>');
      setText(q(r, '.fm-gen-lab'), s.description || s.name);
      r.title = s.description ?? '';
      r.appendChild(control);
      box.appendChild(r);
      readers.push(() => { const v = read(); return v === undefined ? null : [s.name, v]; });
    }
    this.form.appendChild(box);
    const f: SlotForm = { box, seeds, prompt, read: () => Object.fromEntries(readers.map((r) => r()).filter((x): x is [string, unknown] => !!x)) };
    this.forms.set(wf.id, f);
    return f;
  }

  private slotControl(s: ComfySlot): { control: HTMLElement; read: () => unknown } {
    const d = s.default;
    if (s.type === 'text') {
      const ta = el<HTMLTextAreaElement>('<textarea class="cv-input fm-gen-text" rows="3"></textarea>');
      ta.value = typeof d === 'string' ? d : '';
      return { control: ta, read: () => ta.value.trim() || (s.required ? '' : undefined) };
    }
    if (s.type === 'bool') {
      const cb = el<HTMLInputElement>('<input type="checkbox">');
      cb.checked = d === true;
      return { control: cb, read: () => cb.checked };
    }
    if (s.type === 'choice') {
      const sel = el<HTMLSelectElement>('<select class="cv-input"></select>');
      for (const c of s.choices ?? []) sel.append(new Option(c, c));
      if (typeof d === 'string') sel.value = d;
      return { control: sel, read: () => sel.value };
    }
    if (s.type === 'size') {
      const wrap = el<HTMLElement>('<span class="fm-gen-split"><input class="cv-input" type="number" step="8" min="8"><input class="cv-input" type="number" step="8" min="8"></span>');
      const [w, h] = Array.from(wrap.querySelectorAll('input'));
      const m = this.deps.engine.movie;
      const def = Array.isArray(d) ? d as number[] : [m?.width ?? 512, m?.height ?? 512];
      w.value = String(Math.round(def[0] / 8) * 8);
      h.value = String(Math.round(def[1] / 8) * 8);
      return { control: wrap, read: () => [Math.round(Number(w.value) / 8) * 8, Math.round(Number(h.value) / 8) * 8] };
    }
    const n = el<HTMLInputElement>('<input class="cv-input" type="number">');
    if (s.min !== undefined) n.min = String(s.min);
    if (s.max !== undefined) n.max = String(s.max);
    n.step = s.type === 'int' || s.type === 'seed' ? String(s.step ?? 1) : String(s.step ?? 'any');
    n.value = typeof d === 'number' ? String(d) : s.type === 'seed' ? '-1' : '';
    return { control: n, read: () => (n.value === '' ? undefined : s.type === 'float' ? Number(n.value) : Math.round(Number(n.value))) };
  }


  private async run(again: boolean): Promise<void> {
    const wf = this.workflow();
    const mode = again && this.last ? this.last.mode : this.picked;
    if (!wf || this.ctrl || !this.deps.engine.movie) return;
    const src = sources(this.deps.engine);
    const need = missing(mode, src);
    if (need) { this.showErr(t(need)); return; }
    this.clearErr();
    const ctrl = new AbortController();
    this.ctrl = ctrl;
    this.job = null;
    setText(this.status, '');
    this.setPreview('');
    this.patch();
    const form = this.formFor(wf);
    try {
      setText(this.step, t('Preparing the pictures...'));
      const media = await collect(this.deps, mode, wf, src);
      const values = { ...form.read(), ...media.slots };
      if (again) for (const k of form.seeds) values[k] = randomSeed();
      setText(this.step, t('Sending to Comfy...'));
      this.job = await comfyApi.run(wf.id, values, media.files, !again, ctrl.signal);
      this.last = { mode };
      this.patch();
      const done = await follow(this.job, (s) => this.tick(s), ctrl.signal);
      this.job = done;
      if (ctrl.signal.aborted || done.state === 'cancelled') { setText(this.status, t('Cancelled.')); return; }
      if (done.state === 'failed') { this.showErr(done.error?.message || t('The job did not finish.')); return; }
      setText(this.step, t('Bringing the result in...'));
      const placed = await land(this.deps, mode, wf, done, src, form.prompt(), ctrl.signal);
      if (placed.text) this.onText(placed.text);
      const seed = typeof done.seed_used === 'number' ? ` ·${t('seed {n}').replace('{n}', String(done.seed_used))}` : '';
      setText(this.status, placed.blocks ? t('{n} blocks added').replace('{n}', String(placed.blocks)) + seed : placed.text ? t('Words added to the prompt.') : t('The job gave nothing to place.'));
    } catch (e) {
      if (isAbort(e)) setText(this.status, t('Cancelled.'));
      else this.showErr(message(e));
    } finally {
      this.ctrl = null;
      setText(this.step, '');
      this.patch();
    }
  }

  private async stop(): Promise<void> {
    const job = this.job;
    this.ctrl?.abort();
    if (job && (job.state === 'queued' || job.state === 'running')) {
      try { await comfyApi.cancel(job.id); } catch (e) { this.showErr(message(e)); }
    }
  }

  private tick(s: ComfyJobState): void {
    this.job = s.job;
    if (s.preview?.image) this.setPreview(s.preview.image);
    const j = s.job;
    if (j.state === 'queued') setText(this.step, j.queue_position ? t('Waiting in the queue: place {n}').replace('{n}', String(j.queue_position)) : t('Waiting in the queue'));
    else if (j.state === 'running') {
      const p = s.preview ? { value: s.preview.step, max: s.preview.steps } : j.progress;
      setText(this.step, p && p.max ? t('Step {value} of {max}').replace('{value}', String(p.value)).replace('{max}', String(p.max)) : t('Running...'));
    }
    this.patchProgress();
  }

  private setPreview(src: string): void {
    if (src && !src.startsWith('data:')) src = `data:image/jpeg;base64,${src}`;
    if (this.preview.getAttribute('src') !== src) { if (src) this.preview.src = src; else this.preview.removeAttribute('src'); }
    setClass(this.preview.parentElement as HTMLElement, 'is-empty', !src);
  }


  private patchProgress(): void {
    const j = this.job;
    const live = !!this.ctrl;
    const p = j?.state === 'running' ? j.progress : undefined;
    const sized = !!p && p.max > 0;
    setClass(this.prog, 'is-idle', !live);
    setClass(this.prog, 'is-busy', live && !sized);
    const frac = sized && p ? Math.min(1, p.value / p.max) : 0;
    setStyleVar(this.prog, '--p', frac.toFixed(3));
    if (sized) this.prog.setAttribute('aria-valuenow', String(Math.round(frac * 100)));
    else this.prog.removeAttribute('aria-valuenow');
  }

  private patch(): void {
    const st = this.st;
    const up = !!st?.installed && st.supported !== false;
    const dot = q(this.server, '.fm-gen-dot');
    setClass(dot, 'is-up', up);
    setClass(dot, 'is-down', !!st && !up);
    let line = t('Checking the Comfy server...');
    if (st) {
      if (up) line = t('Connected to {url}').replace('{url}', st.url) + (st.pack ? ` · ${st.pack.name} ${st.pack.version}` : '');
      else if (st.message) line = st.message;
      else if (st.installed && st.comfy) line = t('This Comfy server is too old. It needs version {v} or newer.').replace('{v}', st.comfy.minimum);
      else line = t('Comfy-FormBridge-Suite is not installed. Put it in the custom_nodes folder of your Comfy server and restart it.');
    } else if (!this.err.classList.contains('is-empty')) line = t('The Comfy server could not be reached.');
    setText(q(this.server, '.fm-gen-servertext'), line);

    const wf = up ? this.workflow() : null;
    const src = sources(this.deps.engine);
    const need = this.deps.engine.movie ? missing(this.picked, src) : 'Open a movie first.';
    setText(this.source, up && !wf && this.workflows ? t('This Comfy server has no workflow for this mode.') : t(need || 'Ready to use the selected blocks.'));
    setClass(this.source, 'is-warn', !!need);

    const rd = wf ? this.readiness.get(wf.id) : undefined;
    const words = rd ? readinessWords(rd, t) : [];
    patchList(this.ready, words, {
      key: (w) => w,
      create: (w) => { const li = document.createElement('li'); li.textContent = w; return li; },
      update: () => undefined,
    });
    setClass(this.ready, 'is-empty', !words.length);

    const cur = wf ? this.formFor(wf) : null;
    for (const f of this.forms.values()) setHidden(f.box, f !== cur);

    const running = !!this.ctrl;
    const can = up && !!wf && !need && (rd ? rd.ready : true) && !!this.deps.engine.movie;
    setText(this.go, running ? t('Generating...') : t('Generate'));
    setClass(this.go, 'is-busy', running);
    setDisabled(this.go, running || !can);
    setDisabled(this.retry, running || !can || !this.last || !(cur?.seeds.length));
    setHidden(this.cancel, !running);
    setDisabled(this.mode, running);
    this.patchProgress();
  }
}
