import {
  BadRequestException,
  ConflictException,
  ValidationPipe,
} from '@nestjs/common';
import { CampaignSender, emailHtml } from './campaign-sender';
import { AdPlacementDto, CampaignDto } from './dto';
import { EngageService } from './engage.service';
import {
  isChild,
  renderAll,
  renderText,
  segmentWhere,
  userLocale,
} from './segments';

const now = new Date('2026-11-21T06:00:00Z');
const actor = { id: 'staff-1' };

describe('segments', () => {
  it('always limits to reachable learners and ANDs every rule', () => {
    const w = segmentWhere(
      {
        plan: 'PREMIUM',
        language: 'ml',
        activeWithinDays: 7,
        ageGroup: 'MINOR',
      },
      now,
    ) as { AND: object[] };
    expect(w.AND[0]).toEqual({
      deletedAt: null,
      isActive: true,
      isSuspended: false,
      bannedAt: null,
    });
    expect(w.AND).toHaveLength(5);
    expect(JSON.stringify(w)).toContain('"birthYear":{"gt":2008}');
    expect(JSON.stringify(w)).toContain('"preferMalayalam":true');
  });

  it('matches levels through the exams of that level', () => {
    const w = segmentWhere({ levels: ['LP'] }, now, ['e1', 'e2']) as {
      AND: object[];
    };
    expect(w.AND[1]).toEqual({
      preference: { is: { preferredExamIds: { hasSome: ['e1', 'e2'] } } },
    });
    const none = segmentWhere({ levels: ['PG'] }, now, []) as { AND: object[] };
    expect(JSON.stringify(none.AND[1])).toContain('-none-');
  });

  it('treats unknown age as a child', () => {
    expect(isChild(null, now)).toBe(true);
    expect(isChild(2010, now)).toBe(true);
    expect(isChild(2000, now)).toBe(false);
  });

  it('fills {{name}}, drops unknown variables and picks the learner language', () => {
    expect(renderText('Hi {{ name }}, {{streak}} days!', { name: 'Anu' })).toBe(
      'Hi Anu,  days!',
    );
    expect(renderText('Hi {{name}}', {})).toBe('Hi Learner');
    expect(
      userLocale({ locale: 'en', preference: { preferMalayalam: true } }),
    ).toBe('ml');
    expect(userLocale({ locale: 'xx' })).toBe('en');
    expect(
      renderAll(
        { title: { en: 'Hi {{name}}', ml: '' }, body: { en: 'b' } },
        'Anu',
      ),
    ).toEqual({ title: { en: 'Hi Anu' }, body: { en: 'b' } });
  });

  it('escapes campaign text in email HTML', () => {
    expect(
      emailHtml('<b>x</b>', 'a & b', 'https://x.test/?a=1&b=2'),
    ).not.toContain('<b>x</b>');
    expect(emailHtml('t', 'a & b', null)).toContain('a &amp; b');
  });
});

describe('dto validation', () => {
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });
  const run = (metatype: new () => object, value: object) =>
    pipe.transform(value, { type: 'body', metatype });

  it('needs English text, a known channel and an http link', async () => {
    await expect(
      run(CampaignDto, {
        name: 'Exam week',
        channels: ['SMS'],
        title: { en: 'x' },
        body: { en: 'y' },
      }),
    ).rejects.toThrow();
    await expect(
      run(CampaignDto, {
        name: 'Exam week',
        channels: ['PUSH'],
        title: { ml: 'x' },
        body: { en: 'y' },
      }),
    ).rejects.toThrow();
    await expect(
      run(CampaignDto, {
        name: 'Exam week',
        channels: ['PUSH'],
        title: { en: 'x' },
        body: { en: 'y' },
        linkUrl: 'javascript:alert(1)',
      }),
    ).rejects.toThrow();
    await expect(
      run(CampaignDto, {
        name: 'Exam week',
        channels: ['PUSH', 'EMAIL'],
        title: { en: 'x' },
        body: { en: 'y' },
      }),
    ).resolves.toBeTruthy();
  });

  it('accepts only AdMob-shaped unit ids', async () => {
    const base = {
      key: 'home_banner',
      name: 'Home banner',
      screen: 'home',
      format: 'BANNER',
    };
    await expect(
      run(AdPlacementDto, { ...base, androidUnitId: 'abc' }),
    ).rejects.toThrow();
    await expect(
      run(AdPlacementDto, {
        ...base,
        androidUnitId: 'ca-app-pub-3940256099942544/6300978111',
      }),
    ).resolves.toBeTruthy();
  });
});

function service(over: Record<string, unknown> = {}) {
  const prisma = {
    marketingCampaign: {
      findUnique: jest.fn().mockResolvedValue(over.campaign ?? null),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    userPreference: {
      findUnique: jest.fn().mockResolvedValue(over.pref ?? null),
    },
    adPlacement: {
      findMany: jest.fn().mockResolvedValue(over.placements ?? []),
    },
    campaignDelivery: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
  };
  const sender = {
    run: jest.fn().mockResolvedValue(true),
    audienceWhere: jest.fn(),
  };
  const entitlements = {
    hasPremiumAccess: jest.fn().mockResolvedValue(over.premium ?? false),
  };
  const svc = new EngageService(
    prisma as never,
    { log: jest.fn() } as never,
    sender as never,
    entitlements as never,
  );
  return { svc, prisma, sender };
}

describe('campaign lifecycle', () => {
  const draft = {
    id: 'c1',
    status: 'DRAFT',
    channels: ['PUSH'],
    content: { title: { en: 't' }, body: { en: 'b' } },
  };

  it('sends now in the background when no time is given', async () => {
    const { svc, prisma, sender } = service({ campaign: draft });
    await svc.schedule('c1', undefined, actor);
    expect(
      prisma.marketingCampaign.updateMany.mock.calls[0][0].data.status,
    ).toBe('SENDING');
    expect(sender.run).toHaveBeenCalledWith('c1');
  });

  it('refuses past times and campaigns already sent', async () => {
    await expect(
      service({ campaign: draft }).svc.schedule(
        'c1',
        '2020-01-01T00:00:00Z',
        actor,
      ),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service({ campaign: { ...draft, status: 'SENT' } }).svc.schedule(
        'c1',
        undefined,
        actor,
      ),
    ).rejects.toThrow(ConflictException);
  });
});

describe('ads config', () => {
  const placements = [{ key: 'home_banner', format: 'BANNER' }];

  it('gives premium learners no ads', async () => {
    const res = await service({ premium: true, placements }).svc.adsConfig(
      'u1',
    );
    expect(res).toEqual({ enabled: false, reason: 'premium', placements: [] });
  });

  it('makes requests child-directed when age is unknown or under 18', async () => {
    const unknown = await service({ placements }).svc.adsConfig('u1');
    expect(unknown).toMatchObject({
      enabled: true,
      childDirected: true,
      nonPersonalized: true,
      maxAdContentRating: 'G',
    });
    const adult = await service({
      placements,
      pref: { birthYear: 1995 },
    }).svc.adsConfig('u1');
    expect(adult).toMatchObject({
      childDirected: false,
      nonPersonalized: false,
    });
  });
});

describe('CampaignSender', () => {
  it('pauses email at the daily cap and resumes later instead of failing', async () => {
    const prisma = {
      marketingCampaign: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'c1',
          status: 'SENDING',
          channels: ['EMAIL'],
          content: { title: { en: 't' }, body: { en: 'b' } },
          segment: null,
        }),
        update: jest.fn(),
      },
      campaignDelivery: { count: jest.fn().mockResolvedValue(300) },
      user: { findMany: jest.fn() },
      exam: { findMany: jest.fn() },
    };
    const mail = { dailyCap: () => 300 };
    const sender = new CampaignSender(
      prisma as never,
      {} as never,
      mail as never,
      { get: () => undefined } as never,
    );
    expect(await sender.run('c1')).toBe(false);
    expect(prisma.user.findMany).not.toHaveBeenCalled();
    expect(prisma.marketingCampaign.update.mock.calls[0][0].data).toMatchObject(
      { lastError: expect.stringMatching(/Daily email limit/) },
    );
    expect(
      prisma.marketingCampaign.update.mock.calls[0][0].data.status,
    ).toBeUndefined();
  });

  it('records a delivery per learner so a rerun skips them', async () => {
    const users = [
      {
        id: 'u1',
        email: null,
        displayName: 'A',
        locale: 'en',
        preference: null,
      },
    ];
    const prisma = {
      marketingCampaign: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'c1',
          status: 'SENDING',
          channels: ['PUSH'],
          content: { title: { en: 't' }, body: { en: 'b' } },
          linkUrl: null,
          segment: null,
        }),
        update: jest.fn(),
      },
      campaignDelivery: {
        createMany: jest.fn(),
        count: jest.fn().mockResolvedValue(0),
      },
      user: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce(users)
          .mockResolvedValueOnce([]),
      },
      deviceToken: {
        findMany: jest.fn().mockResolvedValue([{ userId: 'u1', token: 't1' }]),
      },
    };
    const fcm = {
      sendToTokens: jest
        .fn()
        .mockResolvedValue({ successCount: 1, configured: true }),
    };
    const sender = new CampaignSender(
      prisma as never,
      fcm as never,
      {} as never,
      { get: () => undefined } as never,
    );
    expect(await sender.run('c1')).toBe(true);
    expect(prisma.campaignDelivery.createMany.mock.calls[0][0]).toMatchObject({
      data: [{ userId: 'u1', channel: 'PUSH', status: 'SENT' }],
      skipDuplicates: true,
    });
    expect(
      JSON.stringify(prisma.user.findMany.mock.calls[0][0].where),
    ).toContain('campaignDeliveries');
    expect(prisma.marketingCampaign.update.mock.calls[0][0].data.status).toBe(
      'SENT',
    );
  });
});
