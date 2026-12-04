import { NotFoundException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Prisma, ReportReason } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { PERMISSIONS_KEY } from '../../common/decorators/auth.decorators';
import { AdminQuestionsController } from './admin-questions.controller';
import {
  CloseQuestionReportsDto,
  CreateQuestionReportDto,
} from './dto/question-report.dto';
import { QuestionReportsService } from './question-reports.service';
import { QuestionsService } from './questions.service';

function setup() {
  const prisma = {
    question: { findFirst: jest.fn().mockResolvedValue({ id: 'q' }) },
    report: {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: 'r1' }),
      findMany: jest.fn().mockResolvedValue([]),
      updateMany: jest.fn().mockResolvedValue({ count: 2 }),
    },
  };
  const audit = { log: jest.fn() };
  return {
    prisma,
    audit,
    service: new QuestionReportsService(prisma as never, audit as never),
  };
}
const dto = { reason: ReportReason.WRONG_ANSWER };

describe('reporting a question', () => {
  it('saves a report', async () => {
    const { service, prisma } = setup();
    await expect(
      service.create('u', 'q', { ...dto, details: '  B is right  ' }),
    ).resolves.toEqual({ id: 'r1', alreadyReported: false });
    expect(prisma.report.create.mock.calls[0][0].data).toEqual({
      reporterId: 'u',
      questionId: 'q',
      entityType: 'Question',
      entityId: 'q',
      reason: 'WRONG_ANSWER',
      details: 'B is right',
    });
  });

  it('stores an empty note as null', async () => {
    const { service, prisma } = setup();
    await service.create('u', 'q', { ...dto, details: '   ' });
    expect(prisma.report.create.mock.calls[0][0].data.details).toBeNull();
  });

  it('returns the open report on a repeat', async () => {
    const { service, prisma } = setup();
    prisma.report.findFirst.mockResolvedValue({ id: 'r0' });
    await expect(service.create('u', 'q', dto)).resolves.toEqual({
      id: 'r0',
      alreadyReported: true,
    });
    expect(prisma.report.create).not.toHaveBeenCalled();
  });

  it('returns it when two requests race', async () => {
    const { service, prisma } = setup();
    prisma.report.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'r0' });
    prisma.report.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('dup', {
        code: 'P2002',
        clientVersion: '6',
      }),
    );
    await expect(service.create('u', 'q', dto)).resolves.toEqual({
      id: 'r0',
      alreadyReported: true,
    });
  });

  it('404s for an unpublished or deleted question', async () => {
    const { service, prisma } = setup();
    prisma.question.findFirst.mockResolvedValue(null);
    await expect(service.create('u', 'q', dto)).rejects.toThrow(
      NotFoundException,
    );
    expect(prisma.question.findFirst.mock.calls[0][0].where).toEqual({
      id: 'q',
      status: 'PUBLISHED',
      deletedAt: null,
    });
  });

  it('rejects a long note and an unknown reason', () => {
    const errors = (body: object) =>
      validateSync(plainToInstance(CreateQuestionReportDto, body)).map(
        (e) => e.property,
      );
    expect(errors({ reason: 'TYPO', details: 'x'.repeat(500) })).toEqual([]);
    expect(errors({ reason: 'TYPO', details: 'x'.repeat(501) })).toEqual([
      'details',
    ]);
    expect(errors({ reason: 'BORING' })).toEqual(['reason']);
    expect(
      validateSync(
        plainToInstance(CloseQuestionReportsDto, { status: 'OPEN' }),
      ),
    ).toHaveLength(1);
  });
});

describe('editors and reports', () => {
  it('lists open reports without the reporter', async () => {
    const { service, prisma } = setup();
    await service.listOpen('q');
    expect(prisma.report.findMany.mock.calls[0][0]).toMatchObject({
      where: { questionId: 'q', status: { in: ['OPEN', 'IN_REVIEW'] } },
      select: { id: true, reason: true, details: true, createdAt: true },
    });
    expect(prisma.report.findMany.mock.calls[0][0].select).not.toHaveProperty(
      'reporterId',
    );
  });

  it('closes every open report and audits once', async () => {
    const { service, audit } = setup();
    await expect(service.close('q', 'RESOLVED', 'editor')).resolves.toEqual({
      closed: 2,
    });
    expect(audit.log).toHaveBeenCalledTimes(1);
    expect(audit.log.mock.calls[0][0]).toMatchObject({
      action: 'QUESTION_REPORTS_CLOSED',
      entityId: 'q',
      actorId: 'editor',
    });
  });

  it('writes no audit when there was nothing to close', async () => {
    const { service, prisma, audit } = setup();
    prisma.report.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.close('q', 'REJECTED', 'editor')).resolves.toEqual({
      closed: 0,
    });
    expect(audit.log).not.toHaveBeenCalled();
  });

  it('needs question.read to see and question.update to close', () => {
    const need = (name: 'reports' | 'closeReports') =>
      new Reflector().get(
        PERMISSIONS_KEY,
        AdminQuestionsController.prototype[name],
      );
    expect(need('reports')).toEqual(['question.read']);
    expect(need('closeReports')).toEqual(['question.update']);
  });

  function listing() {
    const prisma = {
      question: {
        findMany: jest.fn().mockResolvedValue([{ id: 'a' }, { id: 'b' }]),
        count: jest.fn().mockResolvedValue(2),
      },
      report: {
        groupBy: jest.fn().mockResolvedValue([
          { questionId: 'b', _count: { questionId: 3 } },
          { questionId: 'a', _count: { questionId: 1 } },
        ]),
      },
      $transaction: jest.fn((all: Promise<unknown>[]) => Promise.all(all)),
    };
    return {
      prisma,
      service: new QuestionsService(prisma as never, {} as never, {} as never),
    };
  }

  it('orders reported questions by open report count and keeps filters and totals', async () => {
    const { service, prisma } = listing();
    const result = await service.list({
      reported: 'true',
      examId: 'e',
      page: 1,
      limit: 1,
    });
    expect(prisma.report.groupBy.mock.calls[0][0].where).toMatchObject({
      status: { in: ['OPEN', 'IN_REVIEW'] },
      question: { deletedAt: null, examId: 'e' },
    });
    expect(result.items.map((q) => [q.id, q.openReportCount])).toEqual([
      ['b', 3],
    ]);
    expect(result.meta.total).toBe(2);
  });

  it('adds an open report count to the normal list', async () => {
    const { service } = listing();
    const result = await service.list({});
    expect(result.items.map((q) => q.openReportCount)).toEqual([1, 3]);
  });
});
