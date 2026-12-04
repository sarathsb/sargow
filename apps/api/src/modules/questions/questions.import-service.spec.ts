import { questionTextHash } from './question-duplicates';
import { NotFoundException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from '../../common/decorators/auth.decorators';
import { AdminQuestionsController } from './admin-questions.controller';
import { QuestionsService } from './questions.service';

const exam = {
  id: '11111111-1111-4111-8111-111111111111',
  subjects: [
    {
      id: 'sub-1',
      name: { en: 'Indian Polity' },
      topics: [{ id: 'top-1', name: { en: 'Fundamental Rights' } }],
    },
  ],
};

const good = (n: number) => ({
  stem_en: `Question ${n}?`,
  option_a_en: 'Yes',
  option_b_en: 'No',
  correct: 'A',
  subject: 'Indian Polity',
  topic: 'Fundamental Rights',
  tags: 'polity',
});

function setup(
  found: unknown = exam,
  bank: Array<{ id: string; stem?: unknown; textHash?: string | null }> = [],
) {
  const tx = {
    question: {
      create: jest
        .fn()
        .mockImplementation(() => Promise.resolve({ id: `q${Math.random()}` })),
    },
    questionTag: { deleteMany: jest.fn(), create: jest.fn() },
    tag: { upsert: jest.fn().mockResolvedValue({ id: 'tag-1' }) },
  };
  const prisma = {
    exam: { findFirst: jest.fn().mockResolvedValue(found) },
    question: { findMany: jest.fn().mockResolvedValue(bank) },
    $transaction: jest
      .fn()
      .mockImplementation((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const audit = { log: jest.fn() };
  const service = new QuestionsService(
    prisma as never,
    audit as never,
    {} as never,
  );
  return { service, prisma, tx, audit };
}

describe('QuestionsService.importQuestions', () => {
  it('writes nothing on a dry run', async () => {
    const { service, prisma, tx } = setup();
    const report = await service.importQuestions(
      { examId: exam.id, rows: [good(1), good(2)] },
      'actor',
    );
    expect(report).toEqual({
      total: 2,
      valid: 2,
      created: 0,
      skipped: 0,
      errors: [],
      duplicates: [],
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(tx.question.create).not.toHaveBeenCalled();
  });

  it('refuses to commit when any row is bad', async () => {
    const { service, prisma } = setup();
    const report = await service.importQuestions(
      {
        examId: exam.id,
        dryRun: false,
        rows: [good(1), { ...good(2), correct: 'Z' }],
      },
      'actor',
    );
    expect(report.created).toBe(0);
    expect(report.valid).toBe(1);
    expect(report.errors[0].row).toBe(2);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('creates every row as DRAFT in one transaction', async () => {
    const { service, prisma, tx, audit } = setup();
    const report = await service.importQuestions(
      { examId: exam.id, dryRun: false, rows: [good(1), good(2), good(3)] },
      'actor',
    );
    expect(report.created).toBe(3);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.question.create).toHaveBeenCalledTimes(3);
    for (const [arg] of tx.question.create.mock.calls) {
      expect(arg.data).toMatchObject({
        status: 'DRAFT',
        createdById: 'actor',
        examId: exam.id,
        subjectId: 'sub-1',
        topicId: 'top-1',
      });
    }
    expect(audit.log).toHaveBeenCalledTimes(1);
    expect(audit.log.mock.calls[0][0].action).toBe('QUESTIONS_IMPORTED');
  });

  it('returns 404 for an unknown exam', async () => {
    const { service } = setup(null);
    await expect(
      service.importQuestions({ examId: exam.id, rows: [good(1)] }, 'actor'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('protects the import route with question.create', () => {
    const required = new Reflector().get<string[]>(
      PERMISSIONS_KEY,
      (
        AdminQuestionsController.prototype as unknown as Record<
          string,
          () => unknown
        >
      ).import,
    );
    expect(required).toEqual(['question.create']);
  });
});

describe('QuestionsService.importQuestions duplicates', () => {
  it('reports bank duplicates and skips exact ones on save', async () => {
    const row = good(1);
    const hash = questionTextHash({ en: row.stem_en });
    const { service, tx } = setup(exam, [
      { id: 'q-old', stem: { en: row.stem_en }, textHash: hash },
    ]);
    const report = await service.importQuestions(
      { examId: exam.id, rows: [good(1), good(2)], dryRun: false },
      'actor',
    );
    const kinds = report.duplicates.map((d: { kind: string }) => d.kind).sort();
    expect(kinds).toEqual(['exact']);
    expect(report.skipped).toBe(1);
    expect(report.created).toBe(1);
    expect(tx.question.create).toHaveBeenCalledTimes(1);
  });
});
