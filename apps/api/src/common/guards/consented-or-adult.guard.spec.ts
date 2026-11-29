import {
  ForbiddenException,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ConsentedOrAdultGuard } from './consented-or-adult.guard';
import {
  ADULT_ONLY_KEY,
  REQUIRES_CONSENT_KEY,
} from '../decorators/requires-consent.decorator';

const year = new Date().getFullYear();

function run(
  meta: string,
  row:
    { birthYear: number | null; consent: Date | null } | 'no-user' | 'no-row',
  preference?: null,
) {
  const reflector = {
    getAllAndOverride: (k: string) => k === meta,
  } as unknown as Reflector;
  const found = typeof row === 'object';
  const prisma: any = {
    user: {
      findUnique: jest.fn().mockResolvedValue(
        found
          ? {
              parentalConsentAt: row.consent,
              preference:
                preference === null ? null : { birthYear: row.birthYear },
            }
          : null,
      ),
    },
  };
  const ctx = {
    getHandler: () => null,
    getClass: () => null,
    switchToHttp: () => ({
      getRequest: () => (row === 'no-user' ? {} : { user: { id: 'u1' } }),
    }),
  } as unknown as ExecutionContext;
  return new ConsentedOrAdultGuard(reflector, prisma).canActivate(ctx);
}

async function codeOf(p: Promise<boolean>) {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(ForbiddenException);
    return ((e as ForbiddenException).getResponse() as { code: string }).code;
  }
  return null;
}

describe('ConsentedOrAdultGuard', () => {
  it('blocks a limited user with PARENTAL_CONSENT_REQUIRED', async () => {
    const p = run(REQUIRES_CONSENT_KEY, {
      birthYear: year - 12,
      consent: null,
    });
    expect(await codeOf(p)).toBe('PARENTAL_CONSENT_REQUIRED');
  });

  it('lets a consented minor through consent-gated routes', async () => {
    await expect(
      run(REQUIRES_CONSENT_KEY, { birthYear: year - 12, consent: new Date() }),
    ).resolves.toBe(true);
  });

  it('lets an adult with null consent pass', async () => {
    await expect(
      run(REQUIRES_CONSENT_KEY, { birthYear: year - 30, consent: null }),
    ).resolves.toBe(true);
  });

  it('blocks purchase for a consented minor with MINOR_PURCHASE_BLOCKED', async () => {
    const p = run(ADULT_ONLY_KEY, {
      birthYear: year - 12,
      consent: new Date(),
    });
    expect(await codeOf(p)).toBe('MINOR_PURCHASE_BLOCKED');
  });

  it('allows an adult to purchase', async () => {
    await expect(
      run(ADULT_ONLY_KEY, { birthYear: year - 30, consent: null }),
    ).resolves.toBe(true);
  });

  it('treats a missing preference row as a minor', async () => {
    const p = run(
      REQUIRES_CONSENT_KEY,
      { birthYear: null, consent: null },
      null,
    );
    expect(await codeOf(p)).toBe('PARENTAL_CONSENT_REQUIRED');
  });

  it('rejects a request with no user as 401', async () => {
    await expect(run(REQUIRES_CONSENT_KEY, 'no-user')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects a user whose row is gone as 401', async () => {
    await expect(run(REQUIRES_CONSENT_KEY, 'no-row')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
