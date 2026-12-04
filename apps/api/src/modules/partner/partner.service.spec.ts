import { BadRequestException } from '@nestjs/common';
import { PartnerService } from './partner.service';

type Row = { kind: string; nickname: string } | null;
type Streak = {
  currentStreak: number;
  longestStreak: number;
  lastActivityDate: Date | null;
  shields: number;
} | null;

function setup(
  partner: Row = null,
  streak: Streak = null,
  promise: { trigger: string; minutes: number } | null = null,
) {
  const upsert = jest.fn().mockResolvedValue(undefined);
  const promiseUpsert = jest.fn().mockResolvedValue(undefined);
  const promiseDelete = jest.fn().mockResolvedValue({ count: 1 });
  const prisma = {
    studyPartner: {
      findUnique: jest.fn().mockImplementation(() => Promise.resolve(partner)),
      upsert,
    },
    userStreak: { findUnique: jest.fn().mockResolvedValue(streak) },
    studyPromise: {
      findUnique: jest.fn().mockResolvedValue(promise),
      upsert: promiseUpsert,
      deleteMany: promiseDelete,
    },
  };
  return {
    service: new PartnerService(prisma as never),
    upsert,
    promiseUpsert,
    promiseDelete,
  };
}

describe('PartnerService', () => {
  // 10:30 IST on 12 Nov 2026.
  const now = new Date('2026-11-12T05:00:00.000Z');
  const day = (s: string) => new Date(`${s}T00:00:00.000Z`);

  it('before picking: no partner, still shows streak and shields', async () => {
    const { service } = setup(null, {
      currentStreak: 9,
      longestStreak: 9,
      lastActivityDate: day('2026-11-12'),
      shields: 2,
    });
    const view = await service.get('u1', now);
    expect(view.partner).toBeNull();
    expect(view.streak).toBe(9);
    expect(view.shields).toBe(2);
    expect(view.kinds).toEqual(['PENCHO', 'DEEPU', 'VEZHU', 'KIRAN']);
  });

  it('a new learner has zeros, never nulls', async () => {
    const { service } = setup();
    const view = await service.get('u1', now);
    expect(view).toMatchObject({ streak: 0, longestStreak: 0, shields: 0 });
    expect(view.promise).toBeNull();
  });

  it('growth stage follows the longest streak, not the current one', async () => {
    const { service } = setup(
      { kind: 'DEEPU', nickname: 'Dee' },
      {
        currentStreak: 0,
        longestStreak: 14,
        lastActivityDate: day('2026-10-01'),
        shields: 0,
      },
    );
    const view = await service.get('u1', now);
    expect(view.streak).toBe(0);
    expect(view.partner).toMatchObject({
      kind: 'DEEPU',
      nickname: 'Dee',
      stage: 4,
    });
  });

  it('a shield keeps the shown streak after one missed day', async () => {
    const { service } = setup(null, {
      currentStreak: 9,
      longestStreak: 9,
      lastActivityDate: day('2026-11-10'),
      shields: 1,
    });
    expect((await service.get('u1', now)).streak).toBe(9);
  });

  it('saves a clean, trimmed nickname for the caller only', async () => {
    const { service, upsert } = setup();
    await service.save('u1', { kind: 'KIRAN', nickname: '  Kuttu ' });
    expect(upsert).toHaveBeenCalledWith({
      where: { userId: 'u1' },
      create: { userId: 'u1', kind: 'KIRAN', nickname: 'Kuttu' },
      update: { kind: 'KIRAN', nickname: 'Kuttu' },
    });
  });

  it('rejects a bad nickname with a code and saves nothing', async () => {
    const { service, upsert } = setup();
    await expect(
      service.save('u1', { kind: 'PENCHO', nickname: 'Kuttu 123' }),
    ).rejects.toMatchObject({ response: { code: 'NICKNAME_BAD_CHARACTERS' } });
    await expect(
      service.save('u1', { kind: 'PENCHO', nickname: 'f u c k' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(upsert).not.toHaveBeenCalled();
  });
});

describe('Study Promise', () => {
  it('shows the saved promise and the choices', async () => {
    const { service } = setup(null, null, {
      trigger: 'AFTER_SCHOOL',
      minutes: 15,
    });
    const view = await service.get('u1');
    expect(view.promise).toEqual({ trigger: 'AFTER_SCHOOL', minutes: 15 });
    expect(view.promiseMinutes).toEqual([5, 10, 15, 20, 30]);
    expect(view.promiseTriggers).toContain('AFTER_TUITION');
  });

  it('saves one promise per learner, replacing the old one', async () => {
    const { service, promiseUpsert } = setup();
    await service.savePromise('u1', { trigger: 'AFTER_TEA', minutes: 20 });
    expect(promiseUpsert).toHaveBeenCalledWith({
      where: { userId: 'u1' },
      create: { userId: 'u1', trigger: 'AFTER_TEA', minutes: 20 },
      update: { trigger: 'AFTER_TEA', minutes: 20 },
    });
  });

  it('refuses minutes that are not on the list', async () => {
    const { service, promiseUpsert } = setup();
    await expect(
      service.savePromise('u1', { trigger: 'AFTER_TEA', minutes: 45 }),
    ).rejects.toMatchObject({ response: { code: 'PROMISE_MINUTES' } });
    expect(promiseUpsert).not.toHaveBeenCalled();
  });

  it('can be taken back', async () => {
    const { service, promiseDelete } = setup();
    await service.clearPromise('u1');
    expect(promiseDelete).toHaveBeenCalledWith({ where: { userId: 'u1' } });
  });
});
