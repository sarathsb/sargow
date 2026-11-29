import { BadRequestException } from '@nestjs/common';
import { AuditService } from './audit.service';

function makeService() {
  const findMany = jest.fn().mockResolvedValue([{ id: 'a1' }]);
  const count = jest.fn().mockResolvedValue(41);
  const prisma = {
    auditLog: { findMany, count },
    $transaction: jest.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
  };
  const service = new AuditService(prisma as never);
  return { service, findMany, count };
}

describe('AuditService.list', () => {
  it('pages, sorts and returns the list contract', async () => {
    const { service, findMany } = makeService();
    const res = await service.list({ page: 3, limit: 20, sort: 'action:asc' });
    expect(res.meta).toEqual({ total: 41, page: 3, limit: 20, totalPages: 3 });
    const args = findMany.mock.calls[0][0];
    expect(args.skip).toBe(40);
    expect(args.take).toBe(20);
    expect(args.orderBy[0]).toEqual({ action: 'asc' });
  });

  it('defaults to newest first', async () => {
    const { service, findMany } = makeService();
    await service.list({});
    expect(findMany.mock.calls[0][0].orderBy[0]).toEqual({ createdAt: 'desc' });
  });

  it('builds filters in the where clause', async () => {
    const { service, findMany, count } = makeService();
    await service.list({
      action: 'user.suspend',
      entityType: 'User',
      from: '2026-11-01T00:00:00Z',
      search: 'ravi',
    });
    const where = findMany.mock.calls[0][0].where;
    expect(where.action).toBe('user.suspend');
    expect(where.entityType).toBe('User');
    expect(where.createdAt.gte).toEqual(new Date('2026-11-01T00:00:00Z'));
    expect(where.OR).toHaveLength(4);
    expect(count.mock.calls[0][0].where).toBe(where);
  });

  it('rejects sorting on a column outside the whitelist', async () => {
    const { service } = makeService();
    await expect(service.list({ sort: 'before:asc' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
