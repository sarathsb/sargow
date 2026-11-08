import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from '../../common/decorators/auth.decorators';
import { AdminInstitutesController } from './admin-institutes.controller';
import { AdminInstitutesService } from './admin-institutes.service';

describe('AdminInstitutesController', () => {
  it('requires the platform organization.read permission', () => {
    const required = new Reflector().get<string[]>(
      PERMISSIONS_KEY,
      AdminInstitutesController,
    );
    expect(required).toEqual(['organization.read']);
  });
});

describe('AdminInstitutesService.overview', () => {
  const empty = () => jest.fn().mockResolvedValue([]);

  it('adds up every institute, excluding cancelled and waived fees', async () => {
    const feeGroupBy = jest.fn().mockResolvedValue([
      {
        organizationId: 'a',
        _sum: { amountInPaise: 1000, paidAmountInPaise: 400 },
      },
    ]);
    const service = new AdminInstitutesService({
      organization: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'a', name: 'A' },
          { id: 'b', name: 'B' },
        ]),
      },
      studentProfile: {
        groupBy: jest.fn().mockResolvedValue([
          { organizationId: 'a', _count: { _all: 3 } },
          { organizationId: 'b', _count: { _all: 2 } },
        ]),
      },
      staffProfile: { groupBy: empty() },
      batch: { groupBy: empty() },
      branch: { groupBy: empty() },
      lead: {
        groupBy: jest.fn().mockResolvedValue([
          { organizationId: 'b', status: 'NEW', _count: { _all: 2 } },
          { organizationId: 'b', status: 'ADMITTED', _count: { _all: 5 } },
          { organizationId: 'b', status: 'LOST', _count: { _all: 1 } },
        ]),
      },
      feeInstallment: { groupBy: feeGroupBy },
    } as never);

    const { totals, institutes } = await service.overview();

    expect(totals).toMatchObject({
      institutes: 2,
      students: 5,
      openLeads: 2,
      feesCollectedInPaise: 400,
      feesPendingInPaise: 600,
    });
    expect(institutes[1]).toMatchObject({ students: 2, openLeads: 2 });
    expect(feeGroupBy.mock.calls[0][0].where.status.notIn).toEqual([
      'CANCELLED',
      'WAIVED',
    ]);
  });
});
