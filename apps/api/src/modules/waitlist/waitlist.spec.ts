import {
  BadRequestException,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  IS_PUBLIC_KEY,
  PERMISSIONS_KEY,
} from '../../common/decorators/auth.decorators';
import { JoinWaitlistDto, ListWaitlistQueryDto } from './dto/waitlist.dto';
import {
  AdminWaitlistController,
  PublicWaitlistController,
} from './waitlist.controller';
import { WaitlistService } from './waitlist.service';

// Same options as main.ts, so these tests see what the real API accepts.
const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: { enableImplicitConversion: true },
});
const parse = (body: unknown) =>
  pipe.transform(body, {
    type: 'body',
    metatype: JoinWaitlistDto,
  }) as Promise<JoinWaitlistDto>;

const body = (over: Record<string, unknown> = {}) => ({
  name: '  Anu   Mol ',
  phone: '98765 43210',
  role: 'student',
  language: 'ml',
  consent: true,
  consentVersion: '2026-11-20',
  attribution: {
    utmSource: 'Instagram',
    utmCampaign: 'launch_teaser',
    referrerHost: 'l.instagram.com',
    landingPath: '/',
  },
  ...over,
});

describe('JoinWaitlistDto (as the website sends it)', () => {
  it('normalizes name, phone and campaign labels', async () => {
    const dto = await parse(body());
    expect(dto.name).toBe('Anu Mol');
    expect(dto.phone).toBe('+919876543210');
    expect(dto.attribution?.utmSource).toBe('instagram');
  });

  it('lower-cases email', async () => {
    const dto = await parse(
      body({ phone: undefined, email: ' Anu@Example.com ' }),
    );
    expect(dto.email).toBe('anu@example.com');
  });

  it.each([
    ['no consent', { consent: false }],
    ['consent as a string', { consent: 'yes' }],
    ['landline / foreign number', { phone: '0471 2345678' }],
    ['unknown role', { role: 'admin' }],
    ['unknown interest', { interest: 'hacking' }],
    ['one-letter name', { name: 'A' }],
    ['unknown top-level field', { organizationId: 'x' }],
    ['unknown attribution field', { attribution: { fbclid: 'abc' } }],
    ['script in a campaign label', { attribution: { utmSource: '<script>' } }],
    [
      'full URL as referrer host',
      { attribution: { referrerHost: 'https://evil.test/x' } },
    ],
  ])('rejects %s', async (_label, over) => {
    await expect(parse(body(over))).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('WaitlistService.join', () => {
  const setup = () => {
    const prisma = {
      waitlistSignup: {
        upsert: jest.fn().mockResolvedValue({}),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    const audit = { log: jest.fn() };
    return {
      prisma,
      audit,
      service: new WaitlistService(prisma as never, audit as never),
    };
  };

  it('upserts by phone, keeps first-touch campaign on repeat sign-ups', async () => {
    const { prisma, service } = setup();
    await expect(
      service.join(await parse(body({ interest: 'competitive' }))),
    ).resolves.toEqual({ accepted: true });
    const args = prisma.waitlistSignup.upsert.mock.calls[0][0];
    expect(args.where).toEqual({ phone: '+919876543210' });
    expect(args.create).toMatchObject({
      phone: '+919876543210',
      name: 'Anu Mol',
      role: 'student',
      interest: 'competitive',
      language: 'ml',
      consentVersion: '2026-11-20',
      utmSource: 'instagram',
      utmCampaign: 'launch_teaser',
    });
    expect(args.create.consentAt).toBeInstanceOf(Date);
    expect(args.update).not.toHaveProperty('utmSource');
    expect(args.update.signupCount).toEqual({ increment: 1 });
  });

  it('does not wipe a saved interest when a repeat sign-up leaves it blank', async () => {
    const { prisma, service } = setup();
    await service.join(await parse(body()));
    expect(
      prisma.waitlistSignup.upsert.mock.calls[0][0].update,
    ).not.toHaveProperty('interest');
  });

  it('needs exactly one of phone or email', async () => {
    const { service } = setup();
    await expect(
      service.join(await parse(body({ phone: undefined }))),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.join(await parse(body({ email: 'a@b.co' }))),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('falls back to an update when two sign-ups for the same contact race', async () => {
    const { prisma, service } = setup();
    prisma.waitlistSignup.upsert.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('dup', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await expect(service.join(await parse(body()))).resolves.toEqual({
      accepted: true,
    });
    expect(prisma.waitlistSignup.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { phone: '+919876543210' } }),
    );
  });

  it('rethrows other database errors (never reports a failed save as accepted)', async () => {
    const { prisma, service } = setup();
    prisma.waitlistSignup.upsert.mockRejectedValueOnce(new Error('db down'));
    await expect(service.join(await parse(body()))).rejects.toThrow('db down');
  });
});

describe('WaitlistService admin actions', () => {
  const actor = { id: 'admin-1', ip: '1.2.3.4' };

  it('404s on unknown ids', async () => {
    const prisma = {
      waitlistSignup: { findUnique: jest.fn().mockResolvedValue(null) },
    };
    const service = new WaitlistService(
      prisma as never,
      { log: jest.fn() } as never,
    );
    await expect(
      service.setContacted('id', true, actor),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.remove('id', actor)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('deletes on request and audits without contact details', async () => {
    const prisma = {
      waitlistSignup: {
        findUnique: jest.fn().mockResolvedValue({ id: 'w1' }),
        delete: jest.fn().mockResolvedValue({}),
      },
    };
    const audit = { log: jest.fn() };
    const service = new WaitlistService(prisma as never, audit as never);
    await expect(service.remove('w1', actor)).resolves.toEqual({
      deleted: true,
    });
    expect(prisma.waitlistSignup.delete).toHaveBeenCalledWith({
      where: { id: 'w1' },
    });
    const logged = JSON.stringify(audit.log.mock.calls[0][0]);
    expect(logged).toContain('WAITLIST_SIGNUP_DELETED');
    expect(logged).not.toMatch(/phone|email|\+91/);
  });

  it('filters by source, contacted state and search', async () => {
    const prisma = {
      waitlistSignup: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
    };
    const service = new WaitlistService(
      prisma as never,
      { log: jest.fn() } as never,
    );
    const query = Object.assign(new ListWaitlistQueryDto(), {
      source: 'direct',
      contacted: 'no',
      search: 'anu',
    });
    await service.list(query);
    const where = prisma.waitlistSignup.findMany.mock.calls[0][0].where;
    expect(where.utmSource).toBeNull();
    expect(where.contactedAt).toBeNull();
    expect(where.OR).toHaveLength(3);
  });
});

describe('waitlist routes', () => {
  const meta = (key: string, target: object) =>
    Reflect.getMetadata(key, target);

  it('the sign-up route is public and throttled', () => {
    const join = PublicWaitlistController.prototype.join;
    expect(meta(IS_PUBLIC_KEY, join)).toBe(true);
    const throttleKeys = Reflect.getMetadataKeys(join).filter((k) =>
      String(k).startsWith('THROTTLER'),
    );
    expect(throttleKeys.length).toBeGreaterThan(0);
  });

  it.each([
    ['list', 'waitlist.read'],
    ['summary', 'waitlist.read'],
    ['export', 'waitlist.read'],
    ['update', 'waitlist.manage'],
    ['remove', 'waitlist.manage'],
  ] as const)('admin %s needs %s and is not public', (method, permission) => {
    const handler = AdminWaitlistController.prototype[method];
    expect(meta(PERMISSIONS_KEY, handler)).toEqual([permission]);
    expect(meta(IS_PUBLIC_KEY, handler)).toBeUndefined();
  });
});
