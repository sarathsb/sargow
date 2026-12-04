import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CourseLessonKind, Prisma } from '@prisma/client';
import { pageMeta, paginate } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { can, type Caller } from '../content-admin/content-admin.service';
import type {
  CohortDto,
  EnrollDto,
  EnrollmentQueryDto,
  OutlineDto,
  SaveCourseDto,
} from './courses.dto';

const PERM = 'catalogCourse.manage';

/** Learner courses and crash courses: details, outline, cohorts and enrolments. */
@Injectable()
export class CoursesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private need(caller: Caller, p = PERM) {
    if (!can(caller, p)) throw new ForbiddenException(`You need ${p}`);
  }

  private async load(id: string) {
    const c = await this.prisma.catalogCourse.findFirst({
      where: { id, deletedAt: null },
    });
    if (!c) throw new NotFoundException('Course not found');
    return c;
  }

  private async checkPlans(ids: string[] | undefined) {
    if (!ids?.length) return;
    const n = await this.prisma.subscriptionPlan.count({
      where: { id: { in: ids } },
    });
    if (n !== new Set(ids).size)
      throw new BadRequestException('Unknown plan in includedInPlanIds');
  }

  async create(dto: SaveCourseDto, caller: Caller) {
    this.need(caller);
    if (!dto.title || !dto.slug)
      throw new BadRequestException('Title and slug are required');
    await this.checkPlans(dto.includedInPlanIds);
    try {
      const c = await this.prisma.catalogCourse.create({
        data: {
          slug: dto.slug,
          title: dto.title,
          description: dto.description ?? undefined,
          examId: dto.examId ?? null,
          level: dto.level ?? null,
          coverUrl: dto.coverUrl ?? null,
          priceInPaise: dto.priceInPaise ?? null,
          includedInPlanIds: dto.includedInPlanIds ?? [],
        },
      });
      await this.log('CREATED', c.id, undefined, c, caller);
      return c;
    } catch (e) {
      throw this.conflict(e);
    }
  }

  async update(id: string, dto: SaveCourseDto, caller: Caller) {
    this.need(caller);
    const before = await this.load(id);
    await this.checkPlans(dto.includedInPlanIds);
    try {
      const after = await this.prisma.catalogCourse.update({
        where: { id },
        data: {
          ...(dto.slug !== undefined ? { slug: dto.slug } : {}),
          ...(dto.title !== undefined ? { title: dto.title } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description ?? Prisma.JsonNull }
            : {}),
          ...(dto.examId !== undefined ? { examId: dto.examId } : {}),
          ...(dto.level !== undefined ? { level: dto.level } : {}),
          ...(dto.coverUrl !== undefined ? { coverUrl: dto.coverUrl } : {}),
          ...(dto.priceInPaise !== undefined
            ? { priceInPaise: dto.priceInPaise }
            : {}),
          ...(dto.includedInPlanIds !== undefined
            ? { includedInPlanIds: dto.includedInPlanIds }
            : {}),
        },
      });
      await this.log('UPDATED', id, before, after, caller);
      return after;
    } catch (e) {
      throw this.conflict(e);
    }
  }

  async detail(id: string, caller: Caller) {
    this.need(caller, 'content.read');
    const c = await this.prisma.catalogCourse.findFirst({
      where: { id, deletedAt: null },
      include: {
        modules: {
          orderBy: { sortOrder: 'asc' },
          include: { lessons: { orderBy: { sortOrder: 'asc' } } },
        },
        cohorts: {
          orderBy: { startsAt: 'asc' },
          include: { _count: { select: { enrollments: true } } },
        },
        _count: { select: { enrollments: true } },
      },
    });
    if (!c) throw new NotFoundException('Course not found');
    return c;
  }

  /** Replaces modules and lessons. Lessons must point at content that exists. */
  async saveOutline(id: string, dto: OutlineDto, caller: Caller) {
    this.need(caller);
    await this.load(id);
    const lessons = dto.modules.flatMap((m) => m.lessons);
    const refs = (kind: CourseLessonKind) =>
      lessons
        .filter((l) => l.kind === kind)
        .map((l) => l.refId!)
        .filter(Boolean);
    for (const l of lessons) {
      if (l.kind === 'VIDEO') {
        if (!l.videoUrl?.startsWith('https://'))
          throw new BadRequestException(
            `Lesson "${l.title.en}" needs an https video link`,
          );
      } else if (!l.refId) {
        throw new BadRequestException(
          `Lesson "${l.title.en}" needs the ${l.kind.toLowerCase().replace('_', ' ')} it points to`,
        );
      }
    }
    const check = async (
      kind: CourseLessonKind,
      count: (ids: string[]) => Promise<number>,
    ) => {
      const ids = [...new Set(refs(kind))];
      if (ids.length && (await count(ids)) !== ids.length)
        throw new BadRequestException(
          `A ${kind.toLowerCase().replace('_', ' ')} lesson points to something that doesn't exist`,
        );
    };
    await check('MATERIAL', (ids) =>
      this.prisma.studyMaterial.count({
        where: { id: { in: ids }, deletedAt: null },
      }),
    );
    await check('QUIZ', (ids) =>
      this.prisma.quiz.count({ where: { id: { in: ids }, deletedAt: null } }),
    );
    await check('MOCK_TEST', (ids) =>
      this.prisma.mockTest.count({
        where: { id: { in: ids }, deletedAt: null },
      }),
    );
    await check('LIVE_SESSION', (ids) =>
      this.prisma.liveSession.count({ where: { id: { in: ids } } }),
    );

    await this.prisma.$transaction(async (tx) => {
      await tx.catalogCourseModule.deleteMany({ where: { courseId: id } });
      for (const [mi, m] of dto.modules.entries()) {
        const mod = await tx.catalogCourseModule.create({
          data: { courseId: id, title: m.title, sortOrder: mi },
        });
        if (m.lessons.length) {
          await tx.catalogCourseLesson.createMany({
            data: m.lessons.map((l, li) => ({
              moduleId: mod.id,
              title: l.title,
              kind: l.kind,
              refId: l.kind === 'VIDEO' ? null : l.refId,
              videoUrl: l.kind === 'VIDEO' ? l.videoUrl : null,
              durationMin: l.durationMin ?? null,
              isPreview: l.isPreview ?? false,
              sortOrder: li,
            })),
          });
        }
      }
    });
    await this.log(
      'OUTLINE_SET',
      id,
      undefined,
      { modules: dto.modules.length, lessons: lessons.length },
      caller,
    );
    return this.detail(id, caller);
  }

  async saveCohort(
    courseId: string,
    cohortId: string | null,
    dto: CohortDto,
    caller: Caller,
  ) {
    this.need(caller);
    await this.load(courseId);
    if (new Date(dto.startsAt) >= new Date(dto.endsAt))
      throw new BadRequestException('The cohort must start before it ends');
    const data = {
      name: dto.name.trim(),
      startsAt: new Date(dto.startsAt),
      endsAt: new Date(dto.endsAt),
      capacity: dto.capacity ?? null,
    };
    let row;
    if (cohortId) {
      const found = await this.prisma.courseCohort.findFirst({
        where: { id: cohortId, courseId },
        include: { _count: { select: { enrollments: true } } },
      });
      if (!found) throw new NotFoundException('Cohort not found');
      if (data.capacity !== null && data.capacity < found._count.enrollments) {
        throw new BadRequestException(
          `${found._count.enrollments} learners are already enrolled`,
        );
      }
      row = await this.prisma.courseCohort.update({
        where: { id: cohortId },
        data,
      });
    } else {
      row = await this.prisma.courseCohort.create({
        data: { ...data, courseId },
      });
    }
    await this.log(
      cohortId ? 'COHORT_UPDATED' : 'COHORT_CREATED',
      courseId,
      undefined,
      row,
      caller,
    );
    return row;
  }

  async enrollments(courseId: string, q: EnrollmentQueryDto, caller: Caller) {
    this.need(caller, 'content.read');
    await this.load(courseId);
    const { skip, take, page, limit } = paginate(q.page, q.limit);
    const search = q.search?.trim();
    const where: Prisma.CourseEnrollmentWhereInput = {
      courseId,
      ...(q.cohortId ? { cohortId: q.cohortId } : {}),
      ...(q.status ? { status: q.status } : {}),
      ...(search
        ? {
            user: {
              OR: [
                { email: { contains: search, mode: 'insensitive' } },
                { displayName: { contains: search, mode: 'insensitive' } },
              ],
            },
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.courseEnrollment.findMany({
        where,
        skip,
        take,
        orderBy: { enrolledAt: 'desc' },
        include: {
          user: {
            select: { id: true, displayName: true, email: true, phone: true },
          },
          cohort: { select: { id: true, name: true } },
        },
      }),
      this.prisma.courseEnrollment.count({ where }),
    ]);
    return { items, meta: pageMeta(total, page, limit) };
  }

  /** Staff enrol a learner by email (e.g. a scholarship or a manual payment). */
  async enroll(courseId: string, dto: EnrollDto, caller: Caller) {
    this.need(caller);
    await this.load(courseId);
    const user = await this.prisma.user.findFirst({
      where: { email: dto.email.trim().toLowerCase(), deletedAt: null },
      select: { id: true },
    });
    if (!user) throw new NotFoundException('No learner with that email');
    if (dto.cohortId) {
      const cohort = await this.prisma.courseCohort.findFirst({
        where: { id: dto.cohortId, courseId },
        include: {
          _count: { select: { enrollments: { where: { status: 'ACTIVE' } } } },
        },
      });
      if (!cohort) throw new NotFoundException('Cohort not found');
      if (
        cohort.capacity !== null &&
        cohort._count.enrollments >= cohort.capacity
      )
        throw new ConflictException('This cohort is full');
    }
    const row = await this.prisma.courseEnrollment.upsert({
      where: { courseId_userId: { courseId, userId: user.id } },
      create: {
        courseId,
        userId: user.id,
        cohortId: dto.cohortId ?? null,
        source: 'ADMIN',
      },
      update: { status: 'ACTIVE', cohortId: dto.cohortId ?? null },
    });
    await this.log(
      'ENROLLED',
      courseId,
      undefined,
      { userId: user.id, cohortId: dto.cohortId ?? null },
      caller,
    );
    return row;
  }

  async cancelEnrollment(
    courseId: string,
    enrollmentId: string,
    caller: Caller,
  ) {
    this.need(caller);
    const row = await this.prisma.courseEnrollment.findFirst({
      where: { id: enrollmentId, courseId },
    });
    if (!row) throw new NotFoundException('Enrolment not found');
    const after = await this.prisma.courseEnrollment.update({
      where: { id: enrollmentId },
      data: { status: 'CANCELLED' },
    });
    await this.log('ENROLLMENT_CANCELLED', courseId, row, after, caller);
    return after;
  }

  private conflict(e: unknown) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
      return new ConflictException('That slug is already used');
    return e;
  }

  private log(
    verb: string,
    id: string,
    before: unknown,
    after: unknown,
    caller: Caller,
  ) {
    return this.audit.log({
      actorId: caller.id,
      action: `CATALOG_COURSE_${verb}`,
      entityType: 'CatalogCourse',
      entityId: id,
      before,
      after,
      ipAddress: caller.ip,
    });
  }
}
