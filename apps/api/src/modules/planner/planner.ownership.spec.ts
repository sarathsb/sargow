import { NotFoundException } from '@nestjs/common';
import { PlannerService } from './planner.service';

describe('PlannerService ownership', () => {
  it('list scopes by userId', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = new PlannerService({
      plannerItem: { findMany },
    } as never);
    await service.list('user-a', {});
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId: 'user-a' }),
      }),
    );
  });

  it('update/delete refuse foreign items', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const service = new PlannerService({
      plannerItem: { findFirst },
    } as never);
    await expect(
      service.update('user-a', 'item-1', { title: 'x' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.remove('user-a', 'item-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: 'item-1', userId: 'user-a' },
    });
  });
});
