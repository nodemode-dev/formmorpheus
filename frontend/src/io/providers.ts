// The providers setting and the Assistant's steps (backend/app/routers/assistant.py). Keys go in and only their last four
// characters come back.
import { ApiError, serviceReady } from './api';

export interface Provider { id: string; kind: 'preset' | 'custom'; name: string; base_url: string; model: string; key_ref: string }
export interface ProviderKey { id: string; present: boolean; last4: string | null; error?: string }
export interface Preset { id: string; name: string; base_url: string; local: boolean }
export interface ProvidersView { providers: { active: string; list: Provider[] }; assistant: { enabled: boolean }; keys: ProviderKey[]; presets: Preset[]; kept: string }
export interface AssistantStep { session: string; text: string; calls: Array<{ id: string; name: string }>; provider: string; model: string }

const NOT_RUNNING = 'The FormMorpheus engine service is not running. Start it with ./formmorpheus.';
const listeners = new Set<(view: ProvidersView) => void>();
let held: ProvidersView | null = null;

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  if (!(await serviceReady())) throw new ApiError(NOT_RUNNING, 0);
  let res: Response;
  try {
    res = await fetch(`/api${path}`, body === undefined ? { method } : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch { throw new ApiError(NOT_RUNNING, 0); }
  if (!res.ok) {
    let detail = '';
    try { const said = (await res.json()) as { detail?: unknown }; if (typeof said.detail === 'string') detail = said.detail; } catch { /* not JSON */ }
    throw new ApiError(detail || res.statusText || `Request failed (${res.status})`, res.status);
  }
  return res.json() as Promise<T>;
}

function take(view: ProvidersView): ProvidersView {
  held = view;
  for (const fn of listeners) fn(view);
  return view;
}

export const loadProviders = async (): Promise<ProvidersView> => take(await call<ProvidersView>('GET', '/providers'));

export function watchProviders(fn: (view: ProvidersView) => void): () => void {
  listeners.add(fn);
  if (held) fn(held);
  return () => { listeners.delete(fn); };
}

export const saveProviders = async (patch: { providers?: ProvidersView['providers']; assistant?: { enabled: boolean } }): Promise<ProvidersView> =>
  take(await call<ProvidersView>('PUT', '/providers', patch));

export const saveKey = async (id: string, key: string): Promise<ProvidersView> => take(await call<ProvidersView>('POST', '/providers/key', { id, key }));

export const listModels = async (id: string): Promise<Array<{ id: string; messages: boolean }>> =>
  (await call<{ models: Array<{ id: string; messages: boolean }> }>('POST', '/providers/models', { id })).models;

export const providerAnswers = (id: string): Promise<{ id: string; address: string; answers: boolean }> => call('POST', '/providers/answers', { id });

export const activeProvider = (view: ProvidersView): Provider | undefined => view.providers.list.find((p) => p.id === view.providers.active);

export const askAssistant = (body: { question?: string; tools?: Array<{ name: string; description: string }>; session?: string; results?: Array<{ id: string; text: string }> }): Promise<AssistantStep> =>
  call<AssistantStep>('POST', '/assistant', body);
