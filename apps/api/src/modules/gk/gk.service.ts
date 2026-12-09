import { Injectable, NotFoundException } from '@nestjs/common';
import { ContentStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import type { FactDto, UpdateFactDto } from './dto';
import { pickFactIndex } from './gk';

const SHOWN = {
  id: true,
  text: true,
  category: true,
} as const;

@Injectable()
export class GkService {
  constructor(private readonly prisma: PrismaService) {}

  /** Today's fact, or null when no fact is published yet. */
  async today(now = new Date()) {
    const facts = await this.prisma.gkFact.findMany({
      where: { status: ContentStatus.PUBLISHED, deletedAt: null },
      orderBy: { id: 'asc' },
      select: SHOWN,
    });
    const i = pickFactIndex(facts.length, now);
    return i < 0 ? null : facts[i];
  }

  private data(dto: FactDto | UpdateFactDto, current?: { text: unknown }) {
    const old = (current?.text ?? {}) as { en?: string; ml?: string };
    const en = dto.en ?? old.en ?? '';
    const ml = dto.ml ?? old.ml;
    return {
      text: ml ? { en, ml } : { en },
      ...(dto.category !== undefined ? { category: dto.category } : {}),
      ...(dto.publish === true
        ? { status: ContentStatus.PUBLISHED, publishedAt: new Date() }
        : dto.publish === false
          ? { status: ContentStatus.DRAFT, publishedAt: null }
          : {}),
    };
  }

  list(status?: ContentStatus) {
    return this.prisma.gkFact.findMany({
      where: { deletedAt: null, ...(status ? { status } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 500,
    });
  }

  async import(facts: FactDto[]) {
    const created = await this.prisma.gkFact.createMany({
      data: facts.map((f) => this.data(f) as never),
    });
    return { created: created.count };
  }

  async update(id: string, dto: UpdateFactDto) {
    const fact = await this.prisma.gkFact.findFirst({
      where: { id, deletedAt: null },
    });
    if (!fact) throw new NotFoundException('Fact not found');
    return this.prisma.gkFact.update({
      where: { id },
      data: this.data(dto, fact),
    });
  }

  async remove(id: string) {
    const done = await this.prisma.gkFact.updateMany({
      where: { id, deletedAt: null },
      data: { deletedAt: new Date(), status: ContentStatus.ARCHIVED },
    });
    if (done.count === 0) throw new NotFoundException('Fact not found');
    return { deleted: true };
  }
}
