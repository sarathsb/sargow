const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000/api/v1';

type ApiResponse<T> = {
  success: boolean;
  data?: T;
  message?: string;
  error?: { code: string; message: string };
  requestId?: string;
};

function getToken() {
  return localStorage.getItem('vm_access_token');
}

export function getActiveOrganizationId() {
  return localStorage.getItem('vm_organization_id');
}

export const ORG_CHANGED_EVENT = 'vm:org-changed';

export function setActiveOrganizationId(id: string | null) {
  if (!id) localStorage.removeItem('vm_organization_id');
  else localStorage.setItem('vm_organization_id', id);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(ORG_CHANGED_EVENT, { detail: id }),
    );
  }
}

export function setTokens(accessToken: string, refreshToken?: string) {
  localStorage.setItem('vm_access_token', accessToken);
  if (refreshToken) localStorage.setItem('vm_refresh_token', refreshToken);
}

export function clearTokens() {
  localStorage.removeItem('vm_access_token');
  localStorage.removeItem('vm_refresh_token');
}

type ReauthPrompt = () => Promise<string | null>;
let askReauth: ReauthPrompt = async () => null;

/** The password dialog registers here; it resolves to a re-auth token, or null if cancelled. */
export function setReauthPrompt(prompt: ReauthPrompt) {
  askReauth = prompt;
}

/** Runs `send` again with a re-auth token when the API asks for the password. */
async function withReauth(res: Response, headers: Headers, send: () => Promise<Response>) {
  if (res.status !== 403) return res;
  const body = (await res.clone().json().catch(() => null)) as ApiResponse<unknown> | null;
  if (body?.error?.code !== 'REAUTH_REQUIRED') return res;
  const token = await askReauth();
  if (!token) return res;
  headers.set('X-Reauth-Token', token);
  return send();
}

let renewing: Promise<string | null> | null = null;

/** Swaps the refresh token for a new access token; parallel calls share one request. */
function renewSession() {
  renewing ??= (async () => {
    const refreshToken = localStorage.getItem('vm_refresh_token');
    if (!refreshToken) return null;
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as ApiResponse<{
        accessToken: string;
        refreshToken?: string;
      }>;
      if (!json.data?.accessToken) return null;
      setTokens(json.data.accessToken, json.data.refreshToken);
      return json.data.accessToken;
    } catch {
      return null;
    }
  })().finally(() => {
    renewing = null;
  });
  return renewing;
}

export async function api<T>(
  path: string,
  options: RequestInit = {},
  opts?: { organizationId?: string | null; skipOrgHeader?: boolean },
): Promise<T> {
  const headers = new Headers(options.headers);
  // FormData sets its own multipart boundary.
  if (!(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  if (!opts?.skipOrgHeader) {
    const orgId =
      opts?.organizationId === undefined
        ? getActiveOrganizationId()
        : opts.organizationId;
    if (orgId) headers.set('X-Organization-Id', orgId);
  }

  let res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (res.status === 401 && token) {
    const renewed = await renewSession();
    if (!renewed) {
      clearTokens();
      window.location.assign('/login');
      throw new Error('Your session has expired. Please sign in again.');
    }
    headers.set('Authorization', `Bearer ${renewed}`);
    res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  }
  res = await withReauth(res, headers, () => fetch(`${API_BASE}${path}`, { ...options, headers }));
  const json = (await res.json().catch(() => null)) as ApiResponse<T> | null;
  if (!res.ok || !json || json.success === false) {
    throw new ApiError(
      json?.error?.message ?? 'Request failed',
      res.status,
      json?.error?.code,
      json?.requestId,
    );
  }
  return (json.data as T) ?? (json as unknown as T);
}

/** Error thrown by `api()`; `status` lets screens show no-permission vs. not-found vs. failure. */
export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly requestId?: string;

  constructor(message: string, status: number, code?: string, requestId?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

/** Downloads a file endpoint (e.g. a CSV export) with the user's auth. */
export async function downloadFile(path: string, fallbackName: string, extraHeaders?: Record<string, string>) {
  const headers = new Headers(extraHeaders);
  const send = (token: string | null) => {
    if (token) headers.set('Authorization', `Bearer ${token}`);
    return fetch(`${API_BASE}${path}`, { headers });
  };
  let res = await send(getToken());
  if (res.status === 401) res = await send(await renewSession());
  res = await withReauth(res, headers, () => fetch(`${API_BASE}${path}`, { headers }));
  if (!res.ok) {
    const json = (await res.json().catch(() => null)) as ApiResponse<unknown> | null;
    throw new ApiError(json?.error?.message ?? 'Download failed', res.status, json?.error?.code, json?.requestId);
  }
  const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** Builds a query string, skipping empty values. */
export function toQuery(params: Record<string, string | number | undefined | null>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') q.set(k, String(v));
  }
  const s = q.toString();
  return s ? `?${s}` : '';
}

/** Admin list contract (docs/admin-redesign-plan.md §3.4). */
export type PageMeta = { total: number; page: number; limit: number; totalPages: number };
export type Paged<T> = { items: T[]; meta: PageMeta };
