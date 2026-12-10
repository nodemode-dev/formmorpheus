const HEADER = 'X-Formmorpheus-Window-Key';
const STORE = 'formmorpheus-window-key';
const CLAIM_STORE = 'formmorpheus-window-claim';

let key = '';

function remembered(): string {
  try { return sessionStorage.getItem(STORE) ?? ''; } catch { return ''; }
}

function remember(value: string): void {
  try { sessionStorage.setItem(STORE, value); } catch { return; }
}

function engineApi(input: RequestInfo | URL): boolean {
  try {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, location.href);
    return url.origin === location.origin && url.pathname.startsWith('/api/');
  } catch { return false; }
}

function attach(): void {
  const native = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    if (!key || !engineApi(input)) return native(input, init);
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    headers.set(HEADER, key);
    return native(input, { ...init, headers });
  };
}

async function keptKeyWorks(): Promise<boolean> {
  const kept = remembered();
  if (!kept) return false;
  try {
    const res = await fetch('/api/window/ticket', { method: 'POST', headers: { [HEADER]: kept } });
    return res.ok;
  } catch { return false; }
}

function forget(name: string): void {
  try { sessionStorage.removeItem(name); } catch { return; }
}

// The launcher's one-time code arrives in the address's #claim= part. It leaves the address bar at once (so it is in
// no history entry or Referer) and stays in sessionStorage only until the engine has answered the claim.
function claimCode(): string {
  const found = /(?:^#|&)claim=([A-Za-z0-9_-]{16,})/.exec(location.hash);
  if (found) {
    try { sessionStorage.setItem(CLAIM_STORE, found[1]); } catch { void 0; }
    const rest = location.hash.replace(/(?:^#|&)claim=[A-Za-z0-9_-]+/, '').replace(/^#?&/, '#').replace(/^#$/, '');
    history.replaceState(history.state, '', location.pathname + location.search + rest);
    return found[1];
  }
  try { return sessionStorage.getItem(CLAIM_STORE) ?? ''; } catch { return ''; }
}

async function claimKey(): Promise<string> {
  const code = claimCode();
  if (!code) return '';
  let res: Response;
  try {
    res = await fetch('/api/window/key', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) });
  } catch { return ''; }   // no answer: the code stays for a retry
  forget(CLAIM_STORE);   // any answer spends it, a refusal included
  try {
    const body = res.ok ? await res.json() as { key?: unknown } : {};
    return typeof body.key === 'string' && body.key ? body.key : '';
  } catch { return ''; }
}

export async function loadWindowKey(): Promise<void> {
  const holder = window as unknown as { __FORMMORPHEUS_WINDOW_KEY?: unknown };
  const given = holder.__FORMMORPHEUS_WINDOW_KEY;
  delete holder.__FORMMORPHEUS_WINDOW_KEY;
  if (typeof given === 'string' && given) key = given;
  else if (await keptKeyWorks()) key = remembered();
  else {
    forget(STORE);
    key = await claimKey();
    if (key) remember(key);
  }
  if (key) { forget(CLAIM_STORE); attach(); }
}

export const windowKey = (): string => key;

let guarded = false;

export async function keyTaken(): Promise<boolean> {
  if (key) return false;
  try {
    const res = await fetch('/api/window/key');
    const body = res.ok ? await res.json() as { claimed?: unknown } : {};
    guarded = typeof body.claimed === 'boolean';
    return body.claimed === true;
  } catch { return false; }
}

/** True when this page talks to an engine that guards its routes with a window key (the iPad's engine does not). */
export const keyRequired = (): boolean => guarded;

export async function streamTicket(): Promise<string> {
  if (!key) return '';
  try {
    const res = await fetch('/api/window/ticket', { method: 'POST' });
    if (!res.ok) return '';
    const body = await res.json() as { ticket?: unknown };
    return typeof body.ticket === 'string' ? body.ticket : '';
  } catch { return ''; }
}

export async function socketUrl(path: string): Promise<string> {
  const ticket = await streamTicket();
  const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${scheme}://${location.host}${path}${ticket ? `?ticket=${encodeURIComponent(ticket)}` : ''}`;
}
