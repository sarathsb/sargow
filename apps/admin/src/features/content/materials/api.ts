import { api } from '../../../lib/api';
import type { Localized } from '../api';
import type { MaterialKind } from './materialForm';

export type AdminMaterial = {
  id: string;
  slug: string;
  title: Localized;
  kind: MaterialKind;
  materialType: string;
  durationSec: number | null;
  currentVersion: number;
  isPremium: boolean;
  status: string;
  publishedAt: string | null;
  exam: { id: string; name: Localized } | null;
  topic: { id: string; name: Localized } | null;
};

export type MaterialInput = {
  slug: string;
  title: Record<string, string>;
  kind: MaterialKind;
  examId?: string;
  subjectId?: string;
  topicId?: string;
  isPremium?: boolean;
  durationSec?: number;
  mediaId?: string;
  body?: Record<string, string>;
  interactiveUrl?: string;
  conceptMap?: Record<string, unknown>;
};

const noOrg = { skipOrgHeader: true };

/** Uploads a platform-wide file (no institute) and returns the media asset. */
export function uploadPlatformMedia(file: File) {
  const form = new FormData();
  form.append('file', file);
  return api<{ id: string; mimeType: string }>(
    '/admin/media',
    { method: 'POST', body: form },
    noOrg,
  );
}

export function listMaterials() {
  return api<{ items: AdminMaterial[] }>(
    '/admin/study-materials?limit=100',
    {},
    noOrg,
  );
}

export function createMaterial(body: MaterialInput) {
  return api<AdminMaterial>(
    '/admin/study-materials',
    { method: 'POST', body: JSON.stringify(body) },
    noOrg,
  );
}

export function updateMaterial(id: string, body: Partial<MaterialInput>) {
  return api<AdminMaterial>(
    `/admin/study-materials/${id}`,
    { method: 'PATCH', body: JSON.stringify(body) },
    noOrg,
  );
}

export function publishMaterial(id: string) {
  return api(`/admin/study-materials/${id}/publish`, { method: 'POST' }, noOrg);
}
