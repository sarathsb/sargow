jest.mock('@nestjs/schedule', () => ({
  Cron: () => () => undefined,
  CronExpression: {},
}));

import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { BlogsController } from '../../modules/blogs/blogs.controller';
import { GrowthController } from '../../modules/growth/growth.controller';
import { LiveClassesController } from '../../modules/live-classes/live-classes.controller';
import { REQUIRES_CONSENT_KEY } from '../decorators/requires-consent.decorator';
import { ConsentedOrAdultGuard } from './consented-or-adult.guard';

type Handler = (...args: never[]) => unknown;

/** Public or social surfaces a minor without parental consent must not use. */
const GATED: Array<[string, Handler]> = [
  ['POST /blogs/:id/comments', BlogsController.prototype.addComment],
  ['POST /reviews', GrowthController.prototype.createReview],
  ['POST /bookings/:id/review', LiveClassesController.prototype.review],
  ['POST /live-classes/:id/enroll', LiveClassesController.prototype.enroll],
  ['POST /bookings', LiveClassesController.prototype.book],
  ['POST /live-sessions/:id/join', LiveClassesController.prototype.join],
];

/** Read-only routes stay open in limited mode. */
const OPEN: Array<[string, Handler]> = [
  ['GET /blogs/:id/comments', BlogsController.prototype.comments],
  ['GET /reviews', GrowthController.prototype.listReviews],
  ['GET /live-classes', LiveClassesController.prototype.classes],
  ['GET /bookings/mine', LiveClassesController.prototype.myBookings],
];

const year = new Date().getFullYear();

function context(cls: unknown, handler: Handler): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => cls,
    switchToHttp: () => ({ getRequest: () => ({ user: { id: 'u1' } }) }),
  } as unknown as ExecutionContext;
}

function guardFor(birthYear: number, consent: Date | null) {
  const prisma: any = {
    user: {
      findUnique: jest.fn().mockResolvedValue({
        parentalConsentAt: consent,
        preference: { birthYear },
      }),
    },
  };
  return new ConsentedOrAdultGuard(new Reflector(), prisma);
}

describe('consent-gated routes', () => {
  it.each(GATED)('%s requires consent', (_route, handler) => {
    expect(Reflect.getMetadata(REQUIRES_CONSENT_KEY, handler)).toBe(true);
    expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toContain(
      ConsentedOrAdultGuard,
    );
  });

  it.each(OPEN)('%s stays open', (_route, handler) => {
    expect(Reflect.getMetadata(REQUIRES_CONSENT_KEY, handler)).toBeUndefined();
  });

  it('a limited user gets 403 PARENTAL_CONSENT_REQUIRED on a blog comment; an adult passes', async () => {
    const ctx = context(BlogsController, BlogsController.prototype.addComment);
    let code: string | null = null;
    try {
      await guardFor(year - 12, null).canActivate(ctx);
    } catch (e) {
      expect(e).toBeInstanceOf(ForbiddenException);
      code = ((e as ForbiddenException).getResponse() as { code: string }).code;
    }
    expect(code).toBe('PARENTAL_CONSENT_REQUIRED');
    await expect(guardFor(year - 30, null).canActivate(ctx)).resolves.toBe(
      true,
    );
  });

  it('a limited user can still read comments', async () => {
    const ctx = context(BlogsController, BlogsController.prototype.comments);
    await expect(guardFor(year - 12, null).canActivate(ctx)).resolves.toBe(
      true,
    );
  });
});
