import { Injectable, NotFoundException } from '@nestjs/common';
import { ContentStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import type { AddCardsDto, CardKind } from './revision.dto';

const published = { status: ContentStatus.PUBLISHED, deletedAt: null };

/** Flashcards, answer writing and viva questions, by chapter. */
@Injectable()
export class RevisionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Chapters of a track that have published cards of this kind. */
  async decks(trackSlug: string, kind: CardKind) {
    const topics = await this.prisma.topic.findMany({
      where: {
        ...published,
        subject: { exam: { slug: trackSlug } },
        revisionCards: { some: { kind, status: ContentStatus.PUBLISHED } },
      },
      orderBy: [{ subject: { sortOrder: 'asc' } }, { sortOrder: 'asc' }],
      select: {
        id: true,
        name: true,
        subject: { select: { name: true } },
        _count: {
          select: {
            revisionCards: {
              where: { kind, status: ContentStatus.PUBLISHED },
            },
          },
        },
      },
    });
    return topics.map((t) => ({
      topicId: t.id,
      name: t.name,
      subjectName: t.subject.name,
      count: t._count.revisionCards,
    }));
  }

  cards(topicId: string, kind: CardKind) {
    return this.prisma.revisionCard.findMany({
      where: {
        topicId,
        kind,
        status: ContentStatus.PUBLISHED,
        topic: published,
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      take: 300,
      select: {
        id: true,
        front: true,
        back: true,
        marks: true,
        imageUrl: true,
      },
    });
  }

  adminList(topicId: string, kind: CardKind) {
    return this.prisma.revisionCard.findMany({
      where: { topicId, kind },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      take: 500,
    });
  }

  async add(dto: AddCardsDto, actorId: string) {
    const topic = await this.prisma.topic.findFirst({
      where: { id: dto.topicId, deletedAt: null },
      select: { id: true },
    });
    if (!topic) throw new NotFoundException('Chapter not found');
    const last = await this.prisma.revisionCard.count({
      where: { topicId: dto.topicId, kind: dto.kind },
    });
    const { count } = await this.prisma.revisionCard.createMany({
      data: dto.cards.map((c, i) => ({
        topicId: dto.topicId,
        kind: dto.kind,
        front: c.front,
        back: c.back,
        marks: c.marks ?? null,
        imageUrl: c.imageUrl ?? null,
        sortOrder: last + i,
        status: dto.published ? ContentStatus.PUBLISHED : ContentStatus.DRAFT,
      })),
    });
    await this.log('ADDED', dto.topicId, actorId, {
      kind: dto.kind,
      count,
      published: dto.published,
    });
    return { added: count };
  }

  async setPublished(id: string, on: boolean, actorId: string) {
    await this.mustExist(id);
    await this.prisma.revisionCard.update({
      where: { id },
      data: { status: on ? ContentStatus.PUBLISHED : ContentStatus.DRAFT },
    });
    await this.log(on ? 'PUBLISHED' : 'HIDDEN', id, actorId);
    return { published: on };
  }

  async remove(id: string, actorId: string) {
    const before = await this.mustExist(id);
    await this.prisma.revisionCard.delete({ where: { id } });
    await this.log('DELETED', id, actorId, undefined, before);
    return { removed: true };
  }

  private async mustExist(id: string) {
    const row = await this.prisma.revisionCard.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Card not found');
    return row;
  }

  private log(
    verb: string,
    id: string,
    actorId: string,
    after?: unknown,
    before?: unknown,
  ) {
    return this.audit.log({
      actorId,
      action: `REVISION_CARD_${verb}`,
      entityType: 'RevisionCard',
      entityId: id,
      before,
      after,
    });
  }
}
