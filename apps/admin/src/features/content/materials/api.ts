import { api } from '../../../lib/api';

/** Uploads a platform-wide file (no institute) and returns the media asset. */
export function uploadPlatformMedia(file: File) {
  const form = new FormData();
  form.append('file', file);
  return api<{ id: string; mimeType: string; url: string | null }>(
    '/admin/media',
    { method: 'POST', body: form },
    { skipOrgHeader: true },
  );
}
