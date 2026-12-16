import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.module';
import { CreateGroupDto, UpdateGroupDto } from './groups.dto';

const CODE_MAX = 30;

/** "High School" -> HIGH_SCHOOL. Empty when the name has no Latin letters. */
function baseCode(name: string): string {
  const code = name
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!/[A-Z]/.test(code)) return '';
  return (/^[A-Z]/.test(code) ? code : `G_${code}`).slice(0, CODE_MAX);
}

@Injectable()
export class GroupsService {
  constructor(private readonly prisma: PrismaService) {}

  list(activeOnly: boolean) {
    return this.prisma.educationGroup.findMany({
      where: activeOnly ? { isActive: true } : {},
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async create(dto: CreateGroupDto) {
    const base = baseCode(dto.name.en);
    if (!base) {
      throw new BadRequestException(
        'The English name needs at least one English letter',
      );
    }
    const taken = new Set((await this.list(false)).map((g) => g.code));
    let code = base;
    for (let n = 2; taken.has(code); n++) {
      code = `${base.slice(0, CODE_MAX - String(n).length - 1)}_${n}`;
    }
    const last = await this.prisma.educationGroup.aggregate({
      _max: { sortOrder: true },
    });
    return this.prisma.educationGroup.create({
      data: {
        code,
        name: dto.name,
        caption: dto.caption?.trim() ?? '',
        color: dto.color,
        tab: dto.tab,
        sortOrder: (last._max.sortOrder ?? -1) + 1,
      },
    });
  }

  private async find(code: string) {
    const group = await this.prisma.educationGroup.findUnique({
      where: { code },
    });
    if (!group) throw new NotFoundException('Group not found');
    return group;
  }

  async update(code: string, dto: UpdateGroupDto) {
    await this.find(code);
    return this.prisma.educationGroup.update({
      where: { code },
      data: {
        name: dto.name,
        caption: dto.caption?.trim(),
        color: dto.color,
        tab: dto.tab,
        isActive: dto.isActive,
      },
    });
  }

  async reorder(codes: string[]) {
    await this.assertCodes(codes);
    await this.prisma.$transaction(
      codes.map((code, sortOrder) =>
        this.prisma.educationGroup.update({
          where: { code },
          data: { sortOrder },
        }),
      ),
    );
  }

  async remove(code: string) {
    const group = await this.find(code);
    if (group.isSystem) {
      throw new BadRequestException(
        'Built-in groups cannot be deleted. Hide it instead.',
      );
    }
    const [exams, teachers] = await Promise.all([
      this.prisma.exam.count({ where: { level: code } }),
      this.prisma.teacherProfile.count({ where: { levels: { has: code } } }),
    ]);
    if (exams || teachers) {
      throw new BadRequestException(
        'This group is in use by classes or teachers. Hide it instead.',
      );
    }
    await this.prisma.educationGroup.delete({ where: { code } });
    return group;
  }

  /** 400 when any code is not a group. */
  async assertCodes(codes: string[]): Promise<void> {
    if (!codes.length) return;
    const found = await this.prisma.educationGroup.findMany({
      where: { code: { in: codes } },
      select: { code: true },
    });
    const known = new Set(found.map((g) => g.code));
    const unknown = codes.filter((c) => !known.has(c));
    if (unknown.length) {
      throw new BadRequestException(`Unknown group: ${unknown.join(', ')}`);
    }
  }
}
