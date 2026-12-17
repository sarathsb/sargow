import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ContentStatus, Prisma } from '@prisma/client';
import { IsString, IsUUID, MaxLength } from 'class-validator';
import {
  CurrentUser,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { GroupsService } from '../exams/groups.service';
import {
  CreateExamDto,
  CreateSubjectDto,
  CreateTopicDto,
  UpdateExamDto,
  UpdateSubjectDto,
  UpdateTopicDto,
} from './dto/taxonomy.dto';

class FindQueryDto {
  @IsString()
  @MaxLength(80)
  q!: string;
}

class SubjectQueryDto {
  @IsUUID()
  examId!: string;
}

class TopicQueryDto {
  @IsUUID()
  subjectId!: string;
}

type AuthUser = { id: string };

@ApiTags('admin-taxonomy')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@Controller('admin/taxonomy')
export class AdminTaxonomyController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly groups: GroupsService,
  ) {}

  @RequirePermissions('question.read')
  @Get('exams')
  exams() {
    return this.prisma.exam.findMany({
      where: { deletedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        slug: true,
        code: true,
        name: true,
        level: true,
        status: true,
        sortOrder: true,
        _count: { select: { subjects: true, questions: true } },
      },
    });
  }

  @RequirePermissions('question.read')
  @Get('subjects')
  subjects(@Query() query: SubjectQueryDto) {
    return this.prisma.subject.findMany({
      where: { deletedAt: null, examId: query.examId },
      orderBy: [{ sortOrder: 'asc' }],
      select: {
        id: true,
        slug: true,
        name: true,
        examId: true,
        status: true,
        sortOrder: true,
        _count: { select: { topics: true, questions: true } },
      },
    });
  }

  @RequirePermissions('question.read')
  @Get('topics')
  topics(@Query() query: TopicQueryDto) {
    return this.prisma.topic.findMany({
      where: { deletedAt: null, subjectId: query.subjectId },
      orderBy: [{ sortOrder: 'asc' }],
      select: {
        id: true,
        slug: true,
        name: true,
        subjectId: true,
        status: true,
        sortOrder: true,
        _count: {
          select: {
            questions: true,
            studyMaterials: { where: { deletedAt: null } },
          },
        },
      },
    });
  }

  /** Classes, subjects and chapters by name, each with the ids to open it. */
  @RequirePermissions('question.read')
  @Get('find')
  async find(@Query() query: FindQueryDto) {
    const q = query.q.trim();
    if (q.length < 2) return [];
    const like = `%${q.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
    const ids = async (table: 'exams' | 'subjects' | 'topics') =>
      (
        await this.prisma.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM ${Prisma.raw(`"${table}"`)}
          WHERE deleted_at IS NULL AND name::text ILIKE ${like}
          ORDER BY sort_order LIMIT 8`
      ).map((r) => r.id);
    const [examIds, subjectIds, topicIds] = await Promise.all([
      ids('exams'),
      ids('subjects'),
      ids('topics'),
    ]);
    const exam = { select: { id: true, name: true, level: true } };
    const [exams, subjects, topics] = await Promise.all([
      this.prisma.exam.findMany({
        where: { id: { in: examIds } },
        ...exam,
      }),
      this.prisma.subject.findMany({
        where: { id: { in: subjectIds }, exam: { deletedAt: null } },
        select: { id: true, name: true, exam },
      }),
      this.prisma.topic.findMany({
        where: {
          id: { in: topicIds },
          subject: { deletedAt: null, exam: { deletedAt: null } },
        },
        select: {
          id: true,
          name: true,
          subject: { select: { id: true, name: true, exam } },
        },
      }),
    ]);
    return [
      ...exams.map((e) => ({ examId: e.id, level: e.level, path: [e.name] })),
      ...subjects.map((s) => ({
        examId: s.exam.id,
        subjectId: s.id,
        level: s.exam.level,
        path: [s.exam.name, s.name],
      })),
      ...topics.map((t) => ({
        examId: t.subject.exam.id,
        subjectId: t.subject.id,
        topicId: t.id,
        level: t.subject.exam.level,
        path: [t.subject.exam.name, t.subject.name, t.name],
      })),
    ];
  }

  @RequirePermissions('question.create')
  @Post('exams')
  async createExam(@Body() dto: CreateExamDto, @CurrentUser() user: AuthUser) {
    if (dto.level) await this.groups.assertCodes([dto.level]);
    const exam = await this.prisma.exam.create({
      data: {
        slug: dto.slug.trim(),
        code: dto.code.trim().toUpperCase(),
        name: dto.name,
        level: dto.level,
        description: dto.description ?? undefined,
        sortOrder: dto.sortOrder ?? 0,
        status: ContentStatus.DRAFT,
      },
    });
    await this.audit.log({
      actorId: user.id,
      action: 'EXAM_CREATED',
      entityType: 'Exam',
      entityId: exam.id,
      after: exam,
    });
    return exam;
  }

  @RequirePermissions('question.update')
  @Patch('exams/:id')
  async updateExam(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateExamDto,
    @CurrentUser() user: AuthUser,
  ) {
    const exam = await this.prisma.exam.update({
      where: { id },
      data: {
        name:
          dto.name === undefined
            ? undefined
            : (dto.name as Prisma.InputJsonValue),
        description:
          dto.description === undefined
            ? undefined
            : dto.description === null
              ? Prisma.JsonNull
              : (dto.description as Prisma.InputJsonValue),
        status: dto.status,
        sortOrder: dto.sortOrder,
        publishedAt:
          dto.status === ContentStatus.PUBLISHED ? new Date() : undefined,
      },
    });
    await this.audit.log({
      actorId: user.id,
      action: 'EXAM_UPDATED',
      entityType: 'Exam',
      entityId: exam.id,
      after: exam,
    });
    return exam;
  }

  @RequirePermissions('question.create')
  @Post('subjects')
  async createSubject(
    @Body() dto: CreateSubjectDto,
    @CurrentUser() user: AuthUser,
  ) {
    const subject = await this.prisma.subject.create({
      data: {
        examId: dto.examId,
        slug: dto.slug.trim(),
        name: dto.name,
        sortOrder: dto.sortOrder ?? 0,
        status: ContentStatus.DRAFT,
      },
    });
    await this.audit.log({
      actorId: user.id,
      action: 'SUBJECT_CREATED',
      entityType: 'Subject',
      entityId: subject.id,
      after: subject,
    });
    return subject;
  }

  @RequirePermissions('question.update')
  @Patch('subjects/:id')
  async updateSubject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSubjectDto,
    @CurrentUser() user: AuthUser,
  ) {
    const subject = await this.prisma.subject.update({
      where: { id },
      data: {
        name:
          dto.name === undefined
            ? undefined
            : (dto.name as Prisma.InputJsonValue),
        status: dto.status,
        sortOrder: dto.sortOrder,
      },
    });
    await this.audit.log({
      actorId: user.id,
      action: 'SUBJECT_UPDATED',
      entityType: 'Subject',
      entityId: subject.id,
      after: subject,
    });
    return subject;
  }

  @RequirePermissions('question.create')
  @Post('topics')
  async createTopic(
    @Body() dto: CreateTopicDto,
    @CurrentUser() user: AuthUser,
  ) {
    const topic = await this.prisma.topic.create({
      data: {
        subjectId: dto.subjectId,
        slug: dto.slug.trim(),
        name: dto.name,
        sortOrder: dto.sortOrder ?? 0,
        status: ContentStatus.DRAFT,
      },
    });
    await this.audit.log({
      actorId: user.id,
      action: 'TOPIC_CREATED',
      entityType: 'Topic',
      entityId: topic.id,
      after: topic,
    });
    return topic;
  }

  @RequirePermissions('question.update')
  @Patch('topics/:id')
  async updateTopic(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTopicDto,
    @CurrentUser() user: AuthUser,
  ) {
    const topic = await this.prisma.topic.update({
      where: { id },
      data: {
        name:
          dto.name === undefined
            ? undefined
            : (dto.name as Prisma.InputJsonValue),
        status: dto.status,
        sortOrder: dto.sortOrder,
      },
    });
    await this.audit.log({
      actorId: user.id,
      action: 'TOPIC_UPDATED',
      entityType: 'Topic',
      entityId: topic.id,
      after: topic,
    });
    return topic;
  }
}
