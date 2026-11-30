import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from '../../common/decorators/auth.decorators';
import { AdminQuestionsController } from './admin-questions.controller';
import { QuestionsService } from './questions.service';

type Row = Record<string, unknown> & { id: string; status: string };

function question(id: string, extra: Partial<Row> = {}): Row {
  return {
    id,
    status: 'DRAFT',
    type: 'MCQ',
    examId: 'exam-1',
    stem: { en: `Question ${id}?` },
    explanation: { en: 'Because.' },
    publishedAt: null,
    reviewedById: null,
    options: [
      { key: 'A', text: { en: 'Yes' }, isCorrect: true, sortOrder: 1 },
      { key: 'B', text: { en: 'No' }, isCorrect: false, sortOrder: 2 },
    ],
    ...extra,
  };
}

/** In-memory question table, so status changes carry from one step to the next. */
function setup(...rows: Row[]) {
  const table = new Map(rows.map((r) => [r.id, r]));
  const update = jest.fn(
    ({ where, data }: { where: { id: string }; data: object }) => {
      const next = { ...table.get(where.id)!, ...data };
      table.set(where.id, next);
      return Promise.resolve(next);
    },
  );
  const prisma = {
    question: {
      findFirst: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(table.get(where.id) ?? null),
      ),
      update,
    },
  };
  const service = new QuestionsService(
    prisma as never,
    { log: jest.fn() } as never,
    {} as never,
  );
  const status = (id: string) => table.get(id)?.status;
  return { service, update, status };
}

describe('QuestionsService.bulkPublish', () => {
  it('publishes draft, in-review and approved questions', async () => {
    const { service, status } = setup(
      question('a'),
      question('b', { status: 'REVIEW' }),
      question('c', { status: 'APPROVED' }),
    );
    await expect(
      service.bulkPublish(['a', 'b', 'c'], 'actor'),
    ).resolves.toEqual({ published: 3, failed: [] });
    expect(['a', 'b', 'c'].map(status)).toEqual([
      'PUBLISHED',
      'PUBLISHED',
      'PUBLISHED',
    ]);
  });

  it('leaves an unpublishable question untouched', async () => {
    const { service, update, status } = setup(
      question('a', { explanation: null }),
    );
    const result = await service.bulkPublish(['a'], 'actor');
    expect(result.published).toBe(0);
    expect(result.failed[0].message).toContain('explanation');
    expect(status('a')).toBe('DRAFT');
    expect(update).not.toHaveBeenCalled();
  });

  it('keeps going after a failure', async () => {
    const { service, status } = setup(
      question('bad', { explanation: null }),
      question('good'),
    );
    const result = await service.bulkPublish(['bad', 'good'], 'actor');
    expect(result.published).toBe(1);
    expect(result.failed.map((f) => f.id)).toEqual(['bad']);
    expect(status('good')).toBe('PUBLISHED');
  });

  it('reports published, retired and unknown questions', async () => {
    const { service, update } = setup(
      question('done', { status: 'PUBLISHED' }),
      question('old', { status: 'RETIRED' }),
    );
    const result = await service.bulkPublish(['done', 'old', 'gone'], 'actor');
    expect(result.published).toBe(0);
    expect(result.failed).toEqual([
      { id: 'done', message: 'Already published' },
      { id: 'old', message: 'Retired questions cannot be published' },
      { id: 'gone', message: 'Question not found' },
    ]);
    expect(update).not.toHaveBeenCalled();
  });

  it('publishes a repeated id once', async () => {
    const { service } = setup(question('a'));
    await expect(service.bulkPublish(['a', 'a'], 'actor')).resolves.toEqual({
      published: 1,
      failed: [],
    });
  });

  it('needs the edit, approve and publish permissions', () => {
    const handler = Object.getOwnPropertyDescriptor(
      AdminQuestionsController.prototype,
      'bulkPublish',
    )?.value as () => void;
    expect(new Reflector().get(PERMISSIONS_KEY, handler)).toEqual([
      'question.update',
      'question.approve',
      'question.publish',
    ]);
  });
});
