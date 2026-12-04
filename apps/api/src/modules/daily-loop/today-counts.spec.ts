import { TodayService } from './today.service';

const HOUR = 3_600_000;
// Day D = 2026-11-22 IST
const D0 = new Date('2026-11-21T18:30:00.000Z');
const D1 = new Date(D0.getTime() + 24 * HOUR);
const at = new Date(D0.getTime() + 15 * HOUR);
const inD = (h: number) => new Date(D0.getTime() + h * HOUR);
const daysAgo = (n: number, h = 10) =>
  new Date(D0.getTime() - n * 24 * HOUR + h * HOUR);

type Sub = { status: string; submittedAt: Date | null };
type Hw = { id: string; dueAt: Date; subs: Sub[] };

function build(o: {
  hw?: Hw[];
  attempts?: any[];
  planner?: any[];
  assessments?: any[];
}) {
  const prisma: any = {
    batchEnrollment: {
      findMany: jest
        .fn()
        .mockResolvedValue([
          { batchId: 'b1', organizationId: 'o1', batch: { course: null } },
        ]),
    },
    scheduledAssessment: {
      findMany: jest.fn().mockResolvedValue(o.assessments ?? []),
    },
    attempt: {
      findMany: jest.fn(({ where }: any) =>
        Promise.resolve(
          (o.attempts ?? []).filter(
            (a) =>
              a.submittedAt >= where.submittedAt.gte &&
              a.submittedAt < where.submittedAt.lt &&
              a.answered > 0 &&
              ['SUBMITTED', 'AUTO_SUBMITTED'].includes(a.status),
          ),
        ),
      ),
    },
    assignment: {
      findMany: jest.fn(({ where, take }: any) => {
        const d = where.dueAt;
        let rows = (o.hw ?? []).filter(
          (h) => h.dueAt >= d.gte && h.dueAt < d.lt,
        );
        if (where.submissions?.none) {
          const lt = where.submissions.none.submittedAt.lt;
          rows = rows.filter(
            (h) =>
              !h.subs.some(
                (s) =>
                  s.status !== 'NOT_STARTED' &&
                  s.submittedAt &&
                  s.submittedAt < lt,
              ),
          );
        }
        rows = rows.sort((a, b) => b.dueAt.getTime() - a.dueAt.getTime());
        return Promise.resolve(
          (take ? rows.slice(0, take) : rows).map((h) => ({
            id: h.id,
            submissions: h.subs,
          })),
        );
      }),
    },
    plannerItem: { findMany: jest.fn().mockResolvedValue(o.planner ?? []) },
  };
  return new TodayService(prisma);
}

const sub = (h: number, status = 'SUBMITTED'): Sub => ({
  status,
  submittedAt: inD(h),
});

describe('TodayService.taskCountsFor', () => {
  it('counts two overdue homeworks submitted today as 2 due and 2 done', async () => {
    const s = build({
      hw: [
        { id: 'h1', dueAt: daysAgo(2), subs: [sub(5)] },
        { id: 'h2', dueAt: daysAgo(3), subs: [sub(6)] },
      ],
    });
    expect(await s.taskCountsFor('u1', at)).toEqual({ due: 2, done: 2 });
  });

  it('keeps homework submitted yesterday while overdue as due and done for yesterday', async () => {
    const yStart = new Date(D0.getTime() - 24 * HOUR);
    const s = build({
      hw: [
        {
          id: 'h1',
          dueAt: daysAgo(3),
          subs: [
            {
              status: 'SUBMITTED',
              submittedAt: new Date(yStart.getTime() + 8 * HOUR),
            },
          ],
        },
      ],
    });
    expect(
      await s.taskCountsFor('u1', new Date(yStart.getTime() + 12 * HOUR)),
    ).toEqual({ due: 1, done: 1 });
  });

  it('drops overdue homework submitted before the day', async () => {
    const s = build({
      hw: [
        {
          id: 'h1',
          dueAt: daysAgo(2),
          subs: [{ status: 'SUBMITTED', submittedAt: daysAgo(1) }],
        },
      ],
    });
    expect(await s.taskCountsFor('u1', at)).toEqual({ due: 0, done: 0 });
  });

  it('does not count early submission of homework due later', async () => {
    const s = build({
      hw: [
        {
          id: 'h9',
          dueAt: new Date(D1.getTime() + 5 * 24 * HOUR),
          subs: [sub(4)],
        },
      ],
    });
    expect(await s.taskCountsFor('u1', at)).toEqual({ due: 0, done: 0 });
  });

  it('does not count an AUTO_SUBMITTED attempt with no answers', async () => {
    const s = build({
      assessments: [{ id: 'a1' }, { id: 'a2' }],
      attempts: [
        {
          scheduledAssessmentId: 'a1',
          status: 'AUTO_SUBMITTED',
          submittedAt: inD(5),
          answered: 0,
        },
        {
          scheduledAssessmentId: 'a2',
          status: 'SUBMITTED',
          submittedAt: inD(6),
          answered: 3,
        },
      ],
    });
    expect(await s.taskCountsFor('u1', at)).toEqual({ due: 2, done: 1 });
  });

  it('counts a done planner item in both due and done', async () => {
    const s = build({ planner: [{ status: 'DONE' }, { status: 'PENDING' }] });
    expect(await s.taskCountsFor('u1', at)).toEqual({ due: 2, done: 1 });
  });

  it('keeps done <= due over randomised days', async () => {
    let seed = 7;
    const rnd = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };
    for (let i = 0; i < 40; i++) {
      const hw: Hw[] = Array.from({ length: rnd(6) }, (_, k) => ({
        id: `h${k}`,
        dueAt: rnd(2) ? daysAgo(1 + rnd(6)) : inD(1 + rnd(20)),
        subs:
          rnd(3) === 0
            ? []
            : [
                rnd(2)
                  ? sub(rnd(24))
                  : { status: 'SUBMITTED', submittedAt: daysAgo(rnd(4)) },
              ],
      }));
      const planner = Array.from({ length: rnd(4) }, () => ({
        status: rnd(2) ? 'DONE' : 'PENDING',
      }));
      const assessments = Array.from({ length: rnd(3) }, (_, k) => ({
        id: `a${k}`,
      }));
      const attempts = assessments
        .filter(() => rnd(2))
        .map((a) => ({
          scheduledAssessmentId: a.id,
          status: 'SUBMITTED',
          submittedAt: inD(rnd(24)),
          answered: rnd(3),
        }));
      const { due, done } = await build({
        hw,
        planner,
        assessments,
        attempts,
      }).taskCountsFor('u1', at);
      expect(done).toBeLessThanOrEqual(due);
    }
  });
});
