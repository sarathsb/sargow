import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  BatchStatus,
  NotificationKind,
  Prisma,
  QuestionStatus,
  ScheduledAssessmentStatus,
} from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../prisma/prisma.module';
import { isQuietHour } from '../daily-loop/quiet-hours';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { batchScopeWhere } from '../organizations/tenant-scope';
import type { TenantContext } from '../organizations/tenant.service';
import { CreateQuickQuizDto } from './dto/institute-exam.dto';
import {
  pickQuestions,
  QUICK_QUIZ_DEFAULT_QUESTIONS,
  QUICK_QUIZ_MAX_DUE_DAYS,
  QUICK_QUIZ_MIN_QUESTIONS,
  QUICK_QUIZ_RECENT_DAYS,
} from './quick-quiz';
import { QUIZZABLE } from '../written/written-spec';

export const QUICK_QUIZ_CLOCK = 'QUICK_QUIZ_CLOCK';
const DAY_MS = 86_400_000;

@Injectable()
export class QuickQuizService {
  private readonly logger = new Logger(QuickQuizService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    @Optional() @Inject(QUICK_QUIZ_CLOCK) private readonly clock?: () => Date,
  ) {}

  async create(
    organizationId: string,
    dto: CreateQuickQuizDto,
    actorId: string,
    tenant: TenantContext,
  ) {
    const now = this.clock ? this.clock() : new Date();
    const dueAt = new Date(dto.dueAt);
    if (
      dueAt.getTime() <= now.getTime() ||
      dueAt.getTime() > now.getTime() + QUICK_QUIZ_MAX_DUE_DAYS * DAY_MS
    ) {
      throw new BadRequestException(
        `dueAt must be in the future and within ${QUICK_QUIZ_MAX_DUE_DAYS} days`,
      );
    }

    // Scope is filtered in the where: a batch outside the teacher scope is a 404.
    const batch = await this.prisma.batch.findFirst({
      where: {
        AND: [{ id: dto.batchId }, batchScopeWhere(tenant)],
        organizationId,
        deletedAt: null,
        status: { not: BatchStatus.ARCHIVED },
      },
      select: { id: true, courseId: true },
    });
    if (!batch) throw new NotFoundException('Batch not found');

    const topic = await this.prisma.topic.findFirst({
      where: {
        id: dto.topicId,
        status: 'PUBLISHED',
        deletedAt: null,
        subject: { status: 'PUBLISHED', deletedAt: null },
      },
      select: {
        id: true,
        name: true,
        subjectId: true,
        subject: { select: { id: true, examId: true } },
      },
    });
    if (!topic) throw new NotFoundException('Chapter not found');

    const count = dto.questionCount ?? QUICK_QUIZ_DEFAULT_QUESTIONS;
    const candidates = await this.prisma.question.findMany({
      where: {
        topicId: topic.id,
        status: QuestionStatus.PUBLISHED,
        deletedAt: null,
        ...QUIZZABLE,
      },
      select: { id: true },
    });
    if (candidates.length < QUICK_QUIZ_MIN_QUESTIONS) {
      throw new UnprocessableEntityException(
        'Not enough published questions in this chapter',
      );
    }

    const recent = await this.prisma.quizQuestion.findMany({
      where: {
        quiz: {
          scheduledAssessments: {
            some: {
              organizationId,
              batchId: batch.id,
              deletedAt: null,
              createdAt: {
                gte: new Date(now.getTime() - QUICK_QUIZ_RECENT_DAYS * DAY_MS),
              },
            },
          },
        },
      },
      select: { questionId: true },
    });
    const picked = pickQuestions(
      candidates.map((c) => c.id),
      new Set(recent.map((r) => r.questionId)),
      count,
    );

    const name = topic.name as { en?: string; ml?: string } | null;
    const title = `Quick quiz: ${name?.en ?? name?.ml ?? 'Chapter'}`;
    const durationSec = Math.max(10, picked.length) * 60;
    const staff = await this.prisma.staffProfile.findFirst({
      where: { organizationId, userId: actorId },
      select: { id: true },
    });

    const created = await this.prisma.$transaction(async (tx) => {
      const quiz = await tx.quiz.create({
        data: {
          organizationId,
          examId: topic.subject.examId,
          subjectId: topic.subjectId,
          topicId: topic.id,
          slug: `inst-${organizationId.slice(0, 8)}-${randomUUID().slice(0, 8)}`,
          title: { en: title },
          quizType: 'INSTITUTE',
          status: 'PUBLISHED',
          isPremium: false,
          durationSec,
          totalMarks: picked.length,
          negativeMark: new Prisma.Decimal(0),
          publishedAt: now,
          questions: {
            create: picked.map((questionId, index) => ({
              questionId,
              marks: 1,
              sortOrder: index + 1,
            })),
          },
        },
      });
      const assessment = await tx.scheduledAssessment.create({
        data: {
          organizationId,
          batchId: batch.id,
          courseId: batch.courseId,
          quizId: quiz.id,
          title,
          startsAt: now,
          endsAt: dueAt,
          durationSec,
          maxAttempts: 1,
          status: ScheduledAssessmentStatus.LIVE,
          publishedAt: now,
          staffProfileId: staff?.id,
          createdByUserId: actorId,
        },
      });
      return { assessmentId: assessment.id, quizId: quiz.id };
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'QUICK_QUIZ_CREATED',
      entityType: 'ScheduledAssessment',
      entityId: created.assessmentId,
      after: { batchId: batch.id, topicId: topic.id, questions: picked.length },
    });

    // No pushes from 22:00 to 06:59 IST; the quiz still shows in students' Today.
    if (!isQuietHour(now)) {
      await this.notifyBatch(
        organizationId,
        batch.id,
        created.assessmentId,
        title,
      );
    }

    return {
      scheduledAssessmentId: created.assessmentId,
      quizId: created.quizId,
      questionCount: picked.length,
    };
  }

  private async notifyBatch(
    organizationId: string,
    batchId: string,
    assessmentId: string,
    title: string,
  ) {
    try {
      const enrollments = await this.prisma.batchEnrollment.findMany({
        where: { organizationId, batchId, status: 'ACTIVE' },
        select: { student: { select: { userId: true } } },
      });
      await this.notifications.notifyUsers({
        organizationId,
        userIds: enrollments.map((e) => e.student.userId),
        kind: NotificationKind.EXAM_REMINDER,
        title,
        body: 'Your teacher set a quick quiz. Take it before it closes.',
        relatedEntityType: 'ScheduledAssessment',
        relatedEntityId: assessmentId,
        data: { type: 'quick_quiz', assessmentId, route: '/home' },
      });
    } catch (err) {
      this.logger.warn(
        `Quick quiz push failed for ${assessmentId}: ${(err as Error).message}`,
      );
    }
  }
}
