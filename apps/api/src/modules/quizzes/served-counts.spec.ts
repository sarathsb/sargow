import { questionStats } from '../assessments/assessment-results.service';
import { askedOnly, askedQuery } from './served-questions';

describe('what learners are told about a paper', () => {
  it('takes unpublished questions out of the count and marks', () => {
    const paper = {
      id: 'p',
      totalMarks: 40,
      _count: { questions: 20 },
      questions: [{ marks: 2 }, { marks: 2 }],
    };
    expect(askedOnly(paper)).toEqual({
      id: 'p',
      totalMarks: 36,
      _count: { questions: 18 },
    });
  });

  it('leaves a complete paper alone, with or without a total', () => {
    expect(
      askedOnly({ totalMarks: null, _count: { questions: 2 }, questions: [] }),
    ).toEqual({ totalMarks: null, _count: { questions: 2 } });
  });

  it('asks the database for the questions that will not be served', () => {
    expect(askedQuery.where).toEqual({
      question: {
        OR: [{ status: { not: 'PUBLISHED' } }, { deletedAt: { not: null } }],
      },
    });
  });
});

describe('item analytics', () => {
  it('does not count an attempt that never got the question as a skip', () => {
    const attempts = [
      { id: 'a', score: 1 },
      { id: 'b', score: 0 },
      { id: 'c', score: 0 },
    ];
    const answer = (attemptId: string, selectedKeys: string[]) => ({
      attemptId,
      questionId: 'q',
      selectedKeys,
      isCorrect: selectedKeys.length ? true : null,
      timeSpentSec: null,
    });
    const [stat] = questionStats(
      attempts,
      [answer('a', ['A']), answer('b', [])],
      ['q'],
    );
    expect(stat).toMatchObject({ answered: 1, skipped: 1 });
  });
});
