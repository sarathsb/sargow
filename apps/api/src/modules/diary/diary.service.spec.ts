import { DiaryService } from './diary.service';

function setup(rows: Array<Record<string, unknown>> = []) {
  const upsert = jest.fn().mockResolvedValue(undefined);
  const deleteMany = jest.fn().mockResolvedValue({ count: 1 });
  const findMany = jest.fn().mockResolvedValue(rows);
  const prisma = { diaryEntry: { upsert, deleteMany, findMany } };
  return {
    service: new DiaryService(prisma as never),
    upsert,
    deleteMany,
    findMany,
  };
}

// 10:30 IST on 12 Nov 2026.
const now = new Date('2026-11-12T05:00:00.000Z');

describe('DiaryService', () => {
  it('saves today with trimmed answers; blanks become null', async () => {
    const { service, upsert } = setup();
    const page = await service.save(
      'u1',
      '2026-11-12',
      { learned: '  Fractions ', hard: '   ' },
      now,
    );
    expect(page).toEqual({
      date: '2026-11-12',
      learned: 'Fractions',
      hard: null,
      good: null,
    });
    expect(upsert).toHaveBeenCalledWith({
      where: {
        userId_date: {
          userId: 'u1',
          date: new Date('2026-11-12T00:00:00.000Z'),
        },
      },
      create: {
        userId: 'u1',
        date: new Date('2026-11-12T00:00:00.000Z'),
        learned: 'Fractions',
        hard: null,
        good: null,
      },
      update: { learned: 'Fractions', hard: null, good: null },
    });
  });

  it('allows yesterday, not older days or the future', async () => {
    const { service, upsert } = setup();
    await service.save('u1', '2026-11-11', { good: 'Ate mango' }, now);
    expect(upsert).toHaveBeenCalledTimes(1);
    for (const date of ['2026-11-10', '2026-11-13', 'bad', '2026-02-31']) {
      await expect(
        service.save('u1', date, { good: 'x' }, now),
      ).rejects.toMatchObject({
        response: { code: 'DIARY_DATE' },
      });
    }
    expect(upsert).toHaveBeenCalledTimes(1);
  });

  it('uses the IST day: 00:30 IST is already the next day', async () => {
    const { service } = setup();
    const lateUtc = new Date('2026-11-11T19:00:00.000Z'); // 00:30 IST on the 12th
    await expect(
      service.save('u1', '2026-11-12', { good: 'x' }, lateUtc),
    ).resolves.toBeDefined();
    await expect(
      service.save('u1', '2026-11-13', { good: 'x' }, lateUtc),
    ).rejects.toBeDefined();
  });

  it('needs at least one answer and keeps answers short', async () => {
    const { service, upsert } = setup();
    await expect(
      service.save('u1', '2026-11-12', { learned: ' ', hard: '' }, now),
    ).rejects.toMatchObject({
      response: { code: 'DIARY_EMPTY' },
    });
    await expect(
      service.save('u1', '2026-11-12', { learned: 'a'.repeat(301) }, now),
    ).rejects.toMatchObject({ response: { code: 'DIARY_TOO_LONG' } });
    expect(upsert).not.toHaveBeenCalled();
  });

  it("lists only the caller's pages, newest first, as plain dates", async () => {
    const { service, findMany } = setup([
      {
        date: new Date('2026-11-12T00:00:00.000Z'),
        learned: 'a',
        hard: null,
        good: null,
      },
    ]);
    const pages = await service.list('u1', 500);
    expect(pages).toEqual([
      { date: '2026-11-12', learned: 'a', hard: null, good: null },
    ]);
    expect(findMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
      orderBy: { date: 'desc' },
      take: 100,
    });
  });

  it("deletes only the caller's own page", async () => {
    const { service, deleteMany } = setup();
    await service.remove('u1', '2026-11-12');
    expect(deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1', date: new Date('2026-11-12T00:00:00.000Z') },
    });
  });
});
