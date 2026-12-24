export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'PUT';
  body?: object;
  signal?: AbortSignal;
  /** The body carries a password, PIN or code: a 401 may mean it was wrong, so the request is sent only once. */
  preserveSessionOnUnauthorized?: boolean;
  redirect?: 'follow';
}

export interface LearnerApi {
  request<T>(path: string, options?: RequestOptions): Promise<T>;
  file(path: string, signal?: AbortSignal): Promise<Blob>;
  watchNotifications?(onUpdate: () => void): () => void;
}

export interface Tokens {
  accessToken: string;
  refreshToken: string;
  deletionPendingAt?: string;
}

export const maintenanceEvent = 'sargow:maintenance';

type Envelope<T> = {
  success: boolean;
  data: T;
  error?: { message?: string; code?: string; details?: unknown };
};

const tokenKey = 'sargow.learner.session';
const configuredBase = import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, '');
const apiBase = configuredBase || (import.meta.env.DEV ? '/api/v1' : '');
export const apiConfigured = import.meta.env.DEV || apiBase.startsWith('https://') || apiBase === '/api/v1';

export class ApiError extends Error {
  constructor(message: string, public readonly status: number, public readonly code?: string) {
    super(message);
    this.name = 'ApiError';
  }
}

export function readTokens(): Tokens | null {
  try {
    const raw = sessionStorage.getItem(tokenKey);
    const parsed = raw ? JSON.parse(raw) as Partial<Tokens> | null : null;
    if (typeof parsed?.accessToken === 'string' && typeof parsed.refreshToken === 'string') {
      return {
        accessToken: parsed.accessToken,
        refreshToken: parsed.refreshToken,
        ...(typeof parsed.deletionPendingAt === 'string' ? { deletionPendingAt: parsed.deletionPendingAt } : {}),
      };
    }
  } catch {
    // Private browser modes can block session storage.
  }
  return null;
}

export function storeTokens(tokens: Tokens | null) {
  try {
    if (tokens) sessionStorage.setItem(tokenKey, JSON.stringify(tokens));
    else sessionStorage.removeItem(tokenKey);
  } catch {
    // The in-memory session still works until the tab is closed or reloaded.
  }
}

async function send(path: string, options: RequestOptions, accessToken?: string): Promise<Response> {
  if (!apiConfigured) throw new ApiError('The account server is not configured for this build.', 0);
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) {
    throw new ApiError('Invalid API path.', 0);
  }
  const headers = new Headers();
  if (options.body) headers.set('Content-Type', 'application/json');
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  const org = /^\/organizations\/([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})\//i.exec(path)?.[1];
  if (org) headers.set('X-Organization-Id', org);

  try {
    return await fetch(`${apiBase}${path}`, {
      method: options.method ?? 'GET',
      signal: options.signal,
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
      credentials: 'omit',
      redirect: options.redirect ?? 'error',
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new ApiError('Could not reach the account server. Check your connection and try again.', 0);
  }
}

async function unpack<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => null) as Envelope<T> | null;
  if (!response.ok || body?.success !== true) {
    const details = body?.error?.details;
    const message = Array.isArray(details) ? details.join(' · ') : body?.error?.message;
    if (response.status === 503 && body?.error?.code === 'MAINTENANCE') {
      window.dispatchEvent(new CustomEvent(maintenanceEvent, { detail: message ?? '' }));
    }
    throw new ApiError(message || 'The server could not complete this request.', response.status, body?.error?.code);
  }
  return body.data;
}

export async function publicRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return unpack(await send(path, options));
}

export function authenticate(mode: 'login' | 'register' | 'google' | 'otp/verify', body: object): Promise<Tokens> {
  return publicRequest(`/auth/${mode}`, { method: 'POST', body });
}

/** The API rotates refresh tokens. Requests for the same session share one refresh. */
export function createLiveApi(initialTokens: Tokens, onExpired: () => void) {
  let tokens: Tokens | null = initialTokens;
  let refreshing: Promise<Tokens> | undefined;

  function clearSession() {
    tokens = null;
    storeTokens(null);
  }

  function expire() {
    if (!tokens) return;
    clearSession();
    onExpired();
  }

  function refresh(previous: Tokens) {
    refreshing ??= (async () => {
      try {
        const fresh = await unpack<Tokens>(await send('/auth/refresh', {
          method: 'POST', body: { refreshToken: previous.refreshToken },
        }));
        if (tokens !== previous) throw new ApiError('Your session has ended.', 401);
        tokens = fresh;
        storeTokens(tokens);
        return tokens;
      } catch (error) {
        if (tokens === previous && error instanceof ApiError && [400, 401, 403].includes(error.status)) expire();
        throw error;
      } finally {
        refreshing = undefined;
      }
    })();
    return refreshing;
  }

  async function authorized(path: string, options: RequestOptions = {}): Promise<Response> {
    if (options.preserveSessionOnUnauthorized) {
      // Renews an expired access token first, so a wrong PIN is never sent (and counted) twice.
      await authorized('/me/roles', { signal: options.signal });
      if (!tokens) throw new ApiError('Your session has ended.', 401);
      return send(path, options, tokens.accessToken);
    }
    const previous = tokens;
    if (!previous) throw new ApiError('Please sign in to continue.', 401);
    let response = await send(path, options, previous.accessToken);
    if (response.status !== 401) return response;

    options.signal?.throwIfAborted();
    if (!tokens) throw new ApiError('Your session has ended.', 401);
    const current = tokens === previous ? await refresh(previous) : tokens;
    if (tokens !== current) throw new ApiError('Your session has ended.', 401);
    response = await send(path, options, current.accessToken);
    if (response.status === 401 && tokens === current) expire();
    return response;
  }

  return {
    async request<T>(path: string, options?: RequestOptions) {
      return unpack<T>(await authorized(path, options));
    },
    async file(path: string, signal?: AbortSignal) {
      // Institute media may redirect an authorized download to signed object storage.
      const redirect = /^\/organizations\/[0-9a-f-]+\/media\/[0-9a-f-]+$/i.test(path) ? 'follow' : undefined;
      const response = await authorized(path, { signal, redirect });
      if (!response.ok) await unpack(response);
      return response.blob();
    },
    watchNotifications(onUpdate: () => void) {
      const url = new URL(`${apiBase}/realtime`, window.location.href);
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      let socket: WebSocket | undefined;
      let retry: number | undefined;
      let failures = 0;
      let stopped = false;
      const controller = new AbortController();

      function schedule(needsRefresh = false) {
        if (stopped || !tokens) return;
        const delay = Math.min(300_000, 5_000 * 2 ** Math.min(failures++, 6));
        retry = window.setTimeout(async () => {
          if (needsRefresh) {
            try { await authorized('/users/me/notifications/unread-count', { signal: controller.signal }); }
            catch { schedule(true); return; }
          }
          connect();
        }, delay);
      }

      function connect() {
        if (stopped || !tokens) return;
        try { socket = new WebSocket(url); }
        catch { schedule(); return; }
        const current = socket;
        current.addEventListener('open', () => {
          if (stopped || !tokens) current.close();
          else current.send(JSON.stringify({ token: tokens.accessToken }));
        });
        current.addEventListener('message', (event) => {
          if (stopped || typeof event.data !== 'string') return;
          let message: { type?: string } | null;
          try { message = JSON.parse(event.data); } catch { return; }
          if (message?.type === 'ready') failures = 0;
          if (message?.type === 'ready' || message?.type === 'notification') onUpdate();
        });
        current.addEventListener('close', (event) => schedule(event.code === 4001));
      }

      connect();
      return () => {
        stopped = true;
        controller.abort();
        window.clearTimeout(retry);
        if (socket?.readyState === WebSocket.OPEN) socket.close();
      };
    },
    async keepAccount() {
      await unpack(await authorized('/users/me/deletion', { method: 'DELETE' }));
      if (tokens) {
        tokens = { ...tokens, deletionPendingAt: undefined };
        storeTokens(tokens);
      }
    },
    clearSession,
    async signOut() {
      try {
        await authorized('/auth/logout', { method: 'POST', signal: AbortSignal.timeout(3000) });
      } finally {
        clearSession();
      }
    },
  };
}

export function segment(id: string) {
  return encodeURIComponent(id);
}

export function withQuery(path: string, params: Record<string, string | number | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value));
  }
  return query.size ? `${path}?${query}` : path;
}
