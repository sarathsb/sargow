import { buildWeeklyReport, summariseWeek } from './weekly-report';

const log = (activeSeconds: number, tasksDone = 0, quizzesDone = 0) => ({
  activeSeconds,
  quizzesDone,
  questionsAnswered: 0,
  tasksDone,
});

describe('weekly report', () => {
  it('sums minutes and tasks and counts only days with activity', () => {
    const w = summariseWeek('Anu', [
      log(1800, 2),
      log(0),
      log(600, 1),
      log(0, 0, 1),
    ]);
    expect(w).toEqual({
      name: 'Anu',
      minutes: 40,
      daysStudied: 3,
      tasksDone: 3,
    });
  });

  it('says plainly when nothing was studied, in both languages', () => {
    const w = summariseWeek('Anu', [log(0)]);
    expect(buildWeeklyReport([w], 'en').body).toBe(
      'Anu did not study this week.',
    );
    expect(buildWeeklyReport([w], 'ml').body).toContain('പഠിച്ചില്ല');
  });

  it('uses a fallback name and joins children', () => {
    const body = buildWeeklyReport(
      [
        { name: ' ', minutes: 90, daysStudied: 5, tasksDone: 8 },
        { name: 'Ravi', minutes: 10, daysStudied: 1, tasksDone: 0 },
      ],
      'en',
    ).body;
    expect(body).toBe(
      'Your child: 5 of 7 days, 90 min, 8 tasks done. · Ravi: 1 of 7 days, 10 min, 0 tasks done.',
    );
  });
});
