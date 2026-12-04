import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listAuditLogs } from './api';
import { api } from '../../lib/api';

vi.mock('../../lib/api', () => ({ api: vi.fn(), getActiveOrganizationId: () => null }));

const page = (items: unknown[]) => ({ items, meta: { total: items.length, page: 1, limit: 40, totalPages: 1 } });

describe('listAuditLogs', () => {
  beforeEach(() => vi.mocked(api).mockReset());

  it('returns the audit rows from the paged response', async () => {
    const row = { id: '1', action: 'A', entityType: 'User', createdAt: '2026-12-04' };
    vi.mocked(api).mockResolvedValue(page([row]));
    expect(await listAuditLogs()).toEqual([row]);
  });

  it('returns an empty list when there are no rows', async () => {
    vi.mocked(api).mockResolvedValue(page([]));
    expect(await listAuditLogs()).toEqual([]);
  });
});
