import { Body, Controller, Delete, Get, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../common/decorators/auth.decorators';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { PrismaService } from '../../prisma/prisma.module';
import { SaveExamChecklistDto } from './dto/exam-checklist.dto';

const ID = 'default';

/** `{ sections: null }` means staff have not changed it and the app shows its built-in list. */
async function read(prisma: PrismaService) {
  const row = await prisma.examDayChecklist.findUnique({ where: { id: ID } });
  return { sections: row?.sections ?? null, updatedAt: row?.updatedAt ?? null };
}

@ApiTags('study-plan')
@ApiBearerAuth()
@Controller('me/exam-checklist')
export class ExamChecklistController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  get() {
    return read(this.prisma);
  }
}

@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@Controller('admin/exam-checklist')
export class AdminExamChecklistController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @RequirePermissions('content.publish')
  get() {
    return read(this.prisma);
  }

  /** Learners see the change straight away, so this needs the publish permission. */
  @Put()
  @RequirePermissions('content.publish')
  async save(@Body() dto: SaveExamChecklistDto) {
    const sections = dto.sections.map((s) => ({
      title: { en: s.title.en, ml: s.title.ml },
      items: s.items.map((i) => ({ en: i.en, ml: i.ml })),
    }));
    await this.prisma.examDayChecklist.upsert({
      where: { id: ID },
      create: { id: ID, sections },
      update: { sections },
    });
    return read(this.prisma);
  }

  /** Back to the app's built-in list. */
  @Delete()
  @RequirePermissions('content.publish')
  async reset() {
    await this.prisma.examDayChecklist.deleteMany({ where: { id: ID } });
    return read(this.prisma);
  }
}
