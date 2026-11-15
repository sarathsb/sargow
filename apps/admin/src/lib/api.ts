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
  const json = (await res.json().catch(() => null)) as ApiResponse<T> | null;
  if (!res.ok || !json || json.success === false) {
    throw new Error(json?.error?.message ?? 'Request failed');
  }
  return (json.data as T) ?? (json as unknown as T);
}
