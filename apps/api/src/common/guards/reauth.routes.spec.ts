jest.mock('@nestjs/schedule', () => ({
  Cron: () => () => undefined,
  CronExpression: {},
}));
import { AdminSecurityController } from '../../modules/admin/admin-security.controller';
import { AdminUsersController } from '../../modules/admin/admin-users.controller';
import { FeesController } from '../../modules/fees/fees.controller';
import { AdminLiveController } from '../../modules/live-classes/admin-live.controller';
import { AdminBillingController } from '../../modules/payments/admin-billing.controller';
import { ReportsController } from '../../modules/reports/reports.controller';
import { AdminWaitlistController } from '../../modules/waitlist/waitlist.controller';
import { ReauthGuard } from './reauth.guard';

const guarded = (controller: { prototype: object }, method: string) => {
  const handler = (controller.prototype as Record<string, unknown>)[method];
  expect(handler).toBeDefined();
  return (Reflect.getMetadata('__guards__', handler as object) ?? []).includes(
    ReauthGuard,
  );
};

describe('sensitive actions ask for the password again', () => {
  it.each([
    [AdminUsersController, 'setRoles'],
    [AdminUsersController, 'export'],
    [AdminSecurityController, 'createRole'],
    [AdminSecurityController, 'updateRole'],
    [AdminSecurityController, 'deleteRole'],
    [AdminSecurityController, 'invite'],
    [AdminBillingController, 'refund'],
    [FeesController, 'createRefund'],
    [AdminLiveController, 'refunded'],
    [AdminWaitlistController, 'export'],
    [ReportsController, 'exportCsv'],
    [ReportsController, 'enqueueExport'],
  ] as const)('%p %s', (controller, method) => {
    expect(guarded(controller as never, method)).toBe(true);
  });
});
