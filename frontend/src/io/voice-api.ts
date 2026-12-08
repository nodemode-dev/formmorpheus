// AI voices on the engine (/api/voice): the built-in voice and its one-time setup, a voice app on this computer,
// and an online voice with the person's own key. Writes carry the window key like every engine call.
import { ApiError, serviceReady } from './api';

export type VoiceEngine = 'builtin' | 'local' | 'online';
export interface VoiceCue { start: number; end: number; text: string }
export interface VoiceOption { id: string; name: string; language?: string; group?: string }
/** The one-time setup of the built-in voice: finding Python, making its runtime, fetching the model. */
export interface VoiceJob { state: 'running' | 'done' | 'failed' | 'cancelled'; step: 'python' | 'runtime' | 'model' | 'verify'; done: number; total: number; error: string; retry?: number }
/** `folder` is where the runtime and the models are kept (`custom` when the person chose it), `bytes` what they take, `free` the room left on that drive. */
export interface BuiltinStatus { ready: boolean; runtime: boolean; model: boolean; python: string | null; folder: string; custom: boolean; bytes: number; free: number | null; job: VoiceJob | null }
export interface LocalStatus { base: string; model: string; voice: string; hasKey: boolean }
export interface OnlineStatus { hasKey: boolean; canStore: boolean }
export interface VoiceStatus { builtin: BuiltinStatus; local: LocalStatus; online: OnlineStatus }
export interface LocalProbe { ok: boolean; models: string[]; voices: VoiceOption[]; error: string }
export interface SpeakRequest { engine: VoiceEngine; text: string; voice?: string; language?: string; speed?: number; model?: string }
/** Listening (words from a sound): needs the built-in voice's runtime (`runtime`) and its own model (`model`). In a setup job, step is 'model'. */
export interface ListenStatus { ready: boolean; runtime: boolean; model: boolean; name: string; bytes: number; job: VoiceJob | null }
export interface Heard { language: string; seconds: number; cues: VoiceCue[] }
export interface Spoken { id: string; mime: string; engine: VoiceEngine; voice: string; seconds: number | null; cues: VoiceCue[]; text: string; bytes: number }

const NOT_RUNNING = 'The FormMorpheus engine service is not running. Start it with ./formmorpheus.';
const json = { 'Content-Type': 'application/json' };

async function call(path: string, init?: RequestInit): Promise<Response> {
  if (!(await serviceReady())) throw new ApiError(NOT_RUNNING, 0);
  let res: Response;
  try { res = await fetch(`/api/voice${path}`, init); } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ApiError(NOT_RUNNING, 0);
  }
  if (!res.ok) {
    let detail = '';
    try { const body = (await res.json()) as { detail?: unknown }; if (typeof body?.detail === 'string') detail = body.detail; } catch { /* not JSON */ }
    throw new ApiError(detail || res.statusText || `Request failed (${res.status})`, res.status);
  }
  return res;
}

const send = (method: string, body?: unknown, signal?: AbortSignal): RequestInit => ({ method, ...(body === undefined ? {} : { headers: json, body: JSON.stringify(body) }), ...(signal ? { signal } : {}) });

export const voiceApi = {
  async status(): Promise<VoiceStatus> { return (await (await call('/status')).json()) as VoiceStatus; },
  async setupBuiltin(): Promise<VoiceJob> { return (await (await call('/builtin/setup', send('POST'))).json()) as VoiceJob; },
  async builtinJob(): Promise<VoiceJob | null> { return ((await (await call('/builtin/job')).json()) as { job: VoiceJob | null }).job; },
  async cancelBuiltin(): Promise<void> { await call('/builtin/job', send('DELETE')); },
  async removeBuiltin(): Promise<void> { await call('/builtin', send('DELETE')); },
  /** Keeps the built-in voice in `dir` (null: the default folder), moving what is already set up. */
  async moveBuiltin(dir: string | null): Promise<BuiltinStatus> { return (await (await call('/builtin/folder', send('PUT', { dir }))).json()) as BuiltinStatus; },
  async revealBuiltin(): Promise<void> { await call('/builtin/reveal', send('POST')); },
  async builtinVoices(): Promise<VoiceOption[]> { return ((await (await call('/builtin/voices')).json()) as { voices: VoiceOption[] }).voices; },
  async saveLocal(v: { base: string; model: string; voice: string; key?: string | null }): Promise<LocalStatus> { return (await (await call('/local', send('PUT', v))).json()) as LocalStatus; },
  async probeLocal(base: string): Promise<LocalProbe> { return (await (await call('/local/probe', send('POST', { base }))).json()) as LocalProbe; },
  async setOnlineKey(key: string): Promise<OnlineStatus> { return (await (await call('/online/key', send('PUT', { key }))).json()) as OnlineStatus; },
  async clearOnlineKey(): Promise<OnlineStatus> { return (await (await call('/online/key', send('DELETE'))).json()) as OnlineStatus; },
  async onlineVoices(): Promise<VoiceOption[]> { return ((await (await call('/online/voices')).json()) as { voices: VoiceOption[] }).voices; },
  /** Speaks the text; the sound waits on the engine until `audio` fetches it. */
  async speak(body: SpeakRequest, signal?: AbortSignal): Promise<Spoken> { return (await (await call('/speak', send('POST', body, signal))).json()) as Spoken; },
  async audio(id: string): Promise<Blob> { return (await call(`/audio/${encodeURIComponent(id)}`)).blob(); },
  async drop(id: string): Promise<void> { await call(`/audio/${encodeURIComponent(id)}`, send('DELETE')).catch(() => undefined); },
  async listenStatus(): Promise<ListenStatus> { return (await (await call('/transcribe/status')).json()) as ListenStatus; },
  async setupListen(): Promise<VoiceJob> { return (await (await call('/transcribe/setup', send('POST'))).json()) as VoiceJob; },
  async listenJob(): Promise<VoiceJob | null> { return ((await (await call('/transcribe/job')).json()) as { job: VoiceJob | null }).job; },
  async cancelListen(): Promise<void> { await call('/transcribe/job', send('DELETE')); },
  async removeListen(): Promise<void> { await call('/transcribe', send('DELETE')); },
  /** The words of a sound: `wav` is 16 kHz mono 16-bit PCM; `language` is a two-letter code or 'auto'. */
  async listen(wav: Blob, language = 'auto', signal?: AbortSignal): Promise<Heard> {
    return (await (await call(`/transcribe?language=${encodeURIComponent(language)}`, { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: wav, ...(signal ? { signal } : {}) })).json()) as Heard;
  },
};
