// A Comfy server reached through the engine (/api/comfy): the page never talks to it directly.
import { ApiError, serviceReady } from './api';

export type SlotType = 'text' | 'int' | 'float' | 'bool' | 'seed' | 'choice' | 'image' | 'mask' | 'frames' | 'movie' | 'video' | 'points' | 'keyframes' | 'size';
export interface ComfySlot { name: string; type: SlotType; required: boolean; default?: unknown; min?: number; max?: number; step?: number; choices?: string[]; description?: string }
export interface ComfyOutputDef { name: string; kind: 'image' | 'frames' | 'movie' | 'mask' | 'matte' | 'text'; description?: string }
export interface ComfyWorkflow { id: string; version: number; title: string; task?: string; description?: string; media: 'still' | 'video' | 'text'; slots: ComfySlot[]; outputs: ComfyOutputDef[] }
export interface ComfyModel { folder: string; file: string; role?: string; present: boolean; size_mb?: number; gated?: boolean; source?: string; place?: string }
export interface ComfyReadiness { ready: boolean; nodes: Array<{ class: string; present: boolean }>; packs: Array<{ name: string; present: boolean }>; models: ComfyModel[] }
export interface ComfyStatus {
  url: string;
  hasKey?: boolean;
  canStore?: boolean;
  reachable?: boolean;
  installed: boolean;
  supported?: boolean;
  message?: string;
  pack?: { name: string; version: string };
  comfy?: { version: string; minimum: string; supported: boolean };
  device?: { name: string; vram_mb: number; ram_mb: number };
  memory_profile?: string;
}
export interface ComfyFile { file_id: string; name: string; bytes: number; frame?: number }
export interface ComfyOutput { name?: string; kind: ComfyOutputDef['kind']; width: number; height: number; frames: number; fps: number; files: ComfyFile[]; text?: string }
export interface ComfyJob {
  id: string;
  workflow: string;
  state: 'queued' | 'running' | 'done' | 'failed' | 'cancelled';
  queue_position?: number;
  progress?: { value: number; max: number; node?: string };
  seed_used?: number;
  cached?: boolean;
  retried?: boolean;
  outputs?: ComfyOutput[];
  error?: { code: string; message: string };
}
export interface ComfyPreview { step: number; steps: number; image: string }
export interface ComfyJobState { job: ComfyJob; preview?: ComfyPreview }

const NOT_RUNNING = 'The FormMorpheus engine service is not running. Start it with ./formmorpheus.';
const json = { 'Content-Type': 'application/json' };

async function call(path: string, init?: RequestInit): Promise<Response> {
  if (!(await serviceReady())) throw new ApiError(NOT_RUNNING, 0);
  let res: Response;
  try { res = await fetch(`/api/comfy${path}`, init); } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ApiError(NOT_RUNNING, 0);
  }
  if (!res.ok) {
    let detail = '';
    try {
      const body = (await res.json()) as { detail?: unknown };
      const d = body?.detail as { message?: unknown } | string | undefined;
      if (typeof d === 'string') detail = d;
      else if (d && typeof d.message === 'string') detail = d.message;
    } catch { /* not JSON */ }
    throw new ApiError(detail || res.statusText || `Request failed (${res.status})`, res.status);
  }
  return res;
}

const send = (method: string, body?: unknown, signal?: AbortSignal): RequestInit => ({ method, ...(body === undefined ? {} : { headers: json, body: JSON.stringify(body) }), ...(signal ? { signal } : {}) });
const enc = encodeURIComponent;
const flat = (raw: unknown): ComfyStatus => {
  const r = raw as Omit<ComfyStatus, 'installed'> & { handshake?: Partial<ComfyStatus> };
  return { ...r, ...(r.handshake ?? {}), url: r.url, installed: !!r.handshake?.installed } as ComfyStatus;
};

export const comfyApi = {
  async status(): Promise<ComfyStatus> { return flat(await (await call('/status')).json()); },
  async setServer(url: string): Promise<ComfyStatus> { return flat(await (await call('/server', send('PUT', { url }))).json()); },
  async setKey(key: string): Promise<ComfyStatus> { await call('/key', send('PUT', { key })); return comfyApi.status(); },
  async clearKey(): Promise<ComfyStatus> { await call('/key', send('DELETE')); return comfyApi.status(); },
  async workflows(): Promise<ComfyWorkflow[]> { return ((await (await call('/workflows')).json()) as { workflows: ComfyWorkflow[] }).workflows ?? []; },
  async readiness(id: string): Promise<ComfyReadiness> { return (await (await call(`/workflows/${enc(id)}/readiness`)).json()) as ComfyReadiness; },
  /** Starts a job: `slots` holds the plain values, `files` the media, each part named by its slot. */
  async run(workflow: string, slots: Record<string, unknown>, files: Array<{ slot: string; file: File }>, reuse = true, signal?: AbortSignal): Promise<ComfyJob> {
    const form = new FormData();
    form.append('workflow', workflow);
    form.append('slots', JSON.stringify(slots));
    form.append('reuse', reuse ? 'true' : 'false');
    for (const f of files) form.append(f.slot, f.file, f.file.name);
    return ((await (await call('/run', { method: 'POST', body: form, ...(signal ? { signal } : {}) })).json()) as { job: ComfyJob }).job;
  },
  async job(id: string): Promise<ComfyJobState> { return (await (await call(`/jobs/${enc(id)}`)).json()) as ComfyJobState; },
  async file(id: string, n: number, signal?: AbortSignal): Promise<Blob> { return (await call(`/jobs/${enc(id)}/files/${n}`, signal ? { signal } : undefined)).blob(); },
  async cancel(id: string): Promise<ComfyJob> { return ((await (await call(`/jobs/${enc(id)}/cancel`, send('POST'))).json()) as { job: ComfyJob }).job; },
};

/** The readiness answer in plain words: empty when the workflow is ready. */
export function readinessWords(r: ComfyReadiness, tr: (s: string) => string): string[] {
  if (r.ready) return [];
  const out: string[] = [];
  for (const p of r.packs ?? []) if (!p.present) out.push(tr('Missing node pack: {name}').replace('{name}', p.name));
  const nodes = (r.nodes ?? []).filter((n) => !n.present).map((n) => n.class);
  if (nodes.length) out.push(tr('Missing nodes: {names}').replace('{names}', nodes.join(', ')));
  for (const m of r.models ?? []) {
    if (m.present) continue;
    const size = m.size_mb ? ` (${Math.round(m.size_mb)} MB)` : '';
    out.push(tr('Missing model {file}{size}: put it in {place}').replace('{file}', m.file).replace('{size}', size).replace('{place}', m.place || m.folder) + (m.gated ? ` · ${tr('accept its terms at the source first')}` : ''));
  }
  if (!out.length) out.push(tr('This workflow is not ready on the Comfy server.'));
  return out;
}
