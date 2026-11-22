import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CourseStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import {
  AcademicQueryDto,
  CreateCourseDto,
  UpdateCourseDto,
} from './dto/academic.dto';

@Injectable()
export class CoursesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list(organizationId: string, query: AcademicQueryDto = {}) {
    const where: Prisma.CourseWhereInput = {
      organizationId,
      deletedAt: null,
      ...(query.status ? { status: query.status as CourseStatus } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { code: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    return this.prisma.course.findMany({
      where,
      orderBy: { name: 'asc' },
    });
  }

  private async assertSyllabus(examId: string) {
    const exam = await this.prisma.exam.findFirst({
      where: { id: examId, status: 'PUBLISHED', deletedAt: null },
      select: { id: true },
    });
    if (!exam) {
      throw new BadRequestException('Syllabus must be a published exam');
    }
  }

  async create(organizationId: string, dto: CreateCourseDto, actorId: string) {
    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.course.findUnique({
      where: { organizationId_code: { organizationId, code } },
    });
    if (existing) throw new BadRequestException('Course code already exists');

    if (dto.examId) await this.assertSyllabus(dto.examId);

    const course = await this.prisma.course.create({
      data: {
        organizationId,
        name: dto.name.trim(),
        code,
        description: dto.description,
        duration: dto.duration,
        examId: dto.examId ?? undefined,
        status: (dto.status as CourseStatus) ?? CourseStatus.ACTIVE,
      },
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'COURSE_CREATED',
      entityType: 'Course',
      entityId: course.id,
      after: course,
    });
    return course;
  }

  async update(
    organizationId: string,
    courseId: string,
    dto: UpdateCourseDto,
    actorId: string,
  ) {
    const existing = await this.prisma.course.findFirst({
      where: { id: courseId, organizationId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Course not found');

    if (dto.examId) await this.assertSyllabus(dto.examId);

    const updated = await this.prisma.course.update({
      where: { id: courseId },
      data: {
        name: dto.name?.trim(),
        description: dto.description,
        duration: dto.duration,
        examId: dto.examId,
        status: dto.status as CourseStatus | undefined,
      },
    });

    await this.audit.log({
      actorId,
      organizationId,
      action: 'COURSE_UPDATED',
      entityType: 'Course',
      entityId: courseId,
      before: existing,
      after: updated,
    });
    return updated;
  }
}
