// @nestjs/schedule ships ESM that Jest can't load; the cron decorator isn't under test.
jest.mock('@nestjs/schedule', () => ({ Cron: () => () => undefined }));

import { DailyLoopScheduler } from './daily-loop.scheduler';
import { buildWeeklyEmail } from './weekly-report';

const week = { name: 'Anu', minutes: 40, daysStudied: 3, tasksDone: 3 };

describe('buildWeeklyEmail', () => {
  it('has a subject, a line per child and the opt-out hint', () => {
    const m = buildWeeklyEmail(
      [week, { ...week, name: 'Ravi', daysStudied: 0 }],
      'en',
    );
    expect(m.subject).toBe('Sargow: Sunday Care Report');
    expect(m.text).toContain('Anu: 3 of 7 days, 40 min, 3 tasks done.');
    expect(m.text).toContain('Ravi did not study this week.');
    expect(m.text).toContain('Me, Notifications');
    expect(m.html).toContain('<li>Anu: 3 of 7 days');
  });
  it('writes Malayalam when asked', () => {
    expect(buildWeeklyEmail([week], 'ml').text).toContain('ദിവസം');
  });
  it('escapes a name that carries markup', () => {
    const m = buildWeeklyEmail([{ ...week, name: '<b>x</b>' }], 'en');
    expect(m.html).not.toContain('<b>x</b>');
    expect(m.html).toContain('&lt;b&gt;x&lt;/b&gt;');
  });
});

describe('weekly report email', () => {
  const run = async (user: any, configured = true, sendError?: Error) => {
    const send = jest.fn(async () => {
      if (sendError) throw sendError;
    });
    const prisma: any = { user: { findUnique: jest.fn(async () => user) } };
    const scheduler: any = new DailyLoopScheduler(
      prisma,
      {} as any,
      {} as any,
      undefined,
      { isConfigured: () => configured, send } as any,
    );
    await scheduler.emailWeekly('p1', [week]);
    return send;
  };
  const parent = {
    email: 'p@example.com',
    emailVerified: true,
    isActive: true,
    locale: 'en',
    preference: { weeklyEmailOptOut: false },
  };

  it('emails a verified parent', async () => {
    const send = await run(parent);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'p@example.com',
        subject: 'Sargow: Sunday Care Report',
      }),
    );
  });
  it('uses the parent language', async () => {
    const send = await run({ ...parent, locale: 'ml' });
    expect((send.mock.calls[0] as any)[0].text).toContain('ദിവസം');
  });
  it('skips opted-out, unverified, missing-email and inactive parents', async () => {
    for (const u of [
      { ...parent, preference: { weeklyEmailOptOut: true } },
      { ...parent, emailVerified: false },
      { ...parent, email: null },
      { ...parent, isActive: false },
      null,
    ]) {
      expect(await run(u)).not.toHaveBeenCalled();
    }
  });
  it('does nothing when email is not configured', async () => {
    expect(await run(parent, false)).not.toHaveBeenCalled();
  });
  it('swallows a mail failure', async () => {
    await expect(
      run(parent, true, new Error('smtp down')),
    ).resolves.toBeDefined();
  });
});
