import { SubscriptionsService } from './subscriptions.service';

describe('SubscriptionsService.listPlans', () => {
  it.each([true, false])(
    'says whether a plan can be bought (%s)',
    async (canCharge) => {
      const prisma = {
        subscriptionPlan: {
          findMany: jest.fn().mockResolvedValue([{ code: 'monthly' }]),
        },
      };
      const service = new SubscriptionsService(
        prisma as never,
        { canCharge: () => canCharge } as never,
        {} as never,
      );
      await expect(service.listPlans()).resolves.toEqual([
        { code: 'monthly', purchasable: canCharge },
      ]);
    },
  );
});
