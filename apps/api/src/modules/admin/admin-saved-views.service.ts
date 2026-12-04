import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import type {
  CreateSavedViewDto,
  UpdateSavedViewDto,
} from './dto/admin-saved-views.dto';

const select = {
  id: true,
  tableKey: true,
  name: true,
  state: true,
  updatedAt: true,
} as const;

/** A staff member's own saved table views. Other people's views return 404. */
@Injectable()
export class AdminSavedViewsService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string, tableKey: string) {
    return this.prisma.adminSavedView.findMany({
      where: { userId, tableKey },
      orderBy: { name: 'asc' },
      select,
    });
  }

  async create(userId: string, dto: CreateSavedViewDto) {
    try {
      return await this.prisma.adminSavedView.create({
        data: {
          userId,
          tableKey: dto.tableKey,
          name: dto.name.trim(),
          state: dto.state as Prisma.InputJsonValue,
        },
        select,
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new ConflictException('You already have a view with this name');
      }
      throw e;
    }
  }

  async update(userId: string, id: string, dto: UpdateSavedViewDto) {
    await this.own(userId, id);
    return this.prisma.adminSavedView.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.state !== undefined
          ? { state: dto.state as Prisma.InputJsonValue }
          : {}),
      },
      select,
    });
  }

  async remove(userId: string, id: string) {
    await this.own(userId, id);
    await this.prisma.adminSavedView.delete({ where: { id } });
    return { deleted: true };
  }

  private async own(userId: string, id: string) {
    const row = await this.prisma.adminSavedView.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!row) throw new NotFoundException('View not found');
  }
}
