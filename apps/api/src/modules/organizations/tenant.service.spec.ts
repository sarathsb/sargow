import { ForbiddenException } from '@nestjs/common';
import { TenantService } from './tenant.service';

describe('TenantService.assertResourceOrganization', () => {
  const service = new TenantService({} as never);

  it('allows matching organization ids', async () => {
    await expect(
      service.assertResourceOrganization('org-a', 'org-a'),
    ).resolves.toBeUndefined();
  });

  it('denies cross-organization access', async () => {
    await expect(
      service.assertResourceOrganization('org-a', 'org-b'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('denies missing resource organization', async () => {
    await expect(
      service.assertResourceOrganization(null, 'org-a'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
