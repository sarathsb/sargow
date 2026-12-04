import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, QuestionStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { CreateQuestionReportDto } from './dto/question-report.dto';
import { OPEN_REPORT } from './open-reports';

@Injectable()
export class QuestionReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** One open report per learner per question; a repeat returns the first one. */
  async create(
    userId: string,
    questionId: string,
    dto: CreateQuestionReportDto,
  ) {
    const question = await this.prisma.question.findFirst({
      where: {
        id: questionId,
        status: QuestionStatus.PUBLISHED,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!question) throw new NotFoundException('Question not found');

    const open = () =>
      this.prisma.report.findFirst({
        where: { reporterId: userId, questionId, status: OPEN_REPORT },
        select: { id: true },
      });
    const existing = await open();
    if (existing) return { id: existing.id, alreadyReported: true };

    try {
      const created = await this.prisma.report.create({
        data: {
          reporterId: userId,
          questionId,
          entityType: 'Question',
          entityId: questionId,
          reason: dto.reason,
          details: dto.details?.trim() || null,
        },
      });
      return { id: created.id, alreadyReported: false };
    } catch (error) {
      // Two taps at once: the database keeps one, so answer with it.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const raced = await open();
        if (raced) return { id: raced.id, alreadyReported: true };
      }
      throw error;
    }
  }

  /** Never selects who reported. */
  listOpen(questionId: string) {
    return this.prisma.report.findMany({
      where: { questionId, status: OPEN_REPORT },
      orderBy: { createdAt: 'desc' },
      select: { id: true, reason: true, details: true, createdAt: true },
    });
  }

  async close(
    questionId: string,
    status: 'RESOLVED' | 'REJECTED',
    actorId: string,
  ) {
    const { count } = await this.prisma.report.updateMany({
      where: { questionId, status: OPEN_REPORT },
      data: { status },
    });
    if (count) {
      await this.audit.log({
        actorId,
        action: 'QUESTION_REPORTS_CLOSED',
        entityType: 'Question',
        entityId: questionId,
        after: { status, count },
      });
    }
    return { closed: count };
  }
}
