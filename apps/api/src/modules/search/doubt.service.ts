import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { EntitlementsService } from '../subscriptions/entitlements.service';
import { doubtTerms, likePattern } from './doubt.util';

const PER_KIND = 8;

export interface MaterialRow {
  id: string;
  title: Prisma.JsonValue;
  kind: string;
  isPremium: boolean;
  topicId: string | null;
}

export interface QuestionRow {
  id: string;
  stem: Prisma.JsonValue;
  explanation: Prisma.JsonValue;
  year: number;
  isPremium: boolean;
  topicId: string | null;
}

/** How many of the words appear in `text`. */
function score(text: Prisma.Sql, patterns: string[]): Prisma.Sql {
  return Prisma.join(
    patterns.map(
      (p) => Prisma.sql`(CASE WHEN ${text} ILIKE ${p} THEN 1 ELSE 0 END)`,
    ),
    ' + ',
  );
}

/** Finds published notes and past questions for a typed doubt. No AI. */
@Injectable()
export class DoubtService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementsService,
  ) {}

  async search(q: string, userId: string, topicId?: string) {
    const terms = doubtTerms(q);
    if (!terms.length) return { terms, materials: [], questions: [] };
    const patterns = terms.map(likePattern);
    const [materials, rows] = await Promise.all([
      this.materials(patterns, topicId),
      this.questions(patterns, topicId),
    ]);
    const premium =
      rows.some((r) => r.isPremium) &&
      (await this.entitlements.hasPremiumAccess(userId));
    const questions = rows.map(({ isPremium, ...row }) => {
      const locked = isPremium && !premium;
      return { ...row, explanation: locked ? null : row.explanation, locked };
    });
    return { terms, materials, questions };
  }

  private materials(patterns: string[], topicId?: string) {
    // A premium note's text is never matched, so searching cannot probe it.
    const text = Prisma.sql`concat_ws(' ', m.title->>'en', m.title->>'ml',
      CASE WHEN m.is_premium THEN NULL ELSE v.body->>'en' END,
      CASE WHEN m.is_premium THEN NULL ELSE v.body->>'ml' END)`;
    return this.prisma.$queryRaw<MaterialRow[]>`
      SELECT id, title, kind, "isPremium", "topicId" FROM (
        SELECT m.id, m.title, m.kind::text AS kind, m.is_premium AS "isPremium",
          m.topic_id AS "topicId", m.published_at, ${score(text, patterns)} AS score
        FROM study_materials m
        LEFT JOIN material_versions v
          ON v.material_id = m.id AND v.version = m.current_version
        WHERE m.status = 'PUBLISHED' AND m.deleted_at IS NULL
      ) found
      WHERE score > 0
      ORDER BY score DESC, ${this.chapterFirst(topicId)} published_at DESC NULLS LAST
      LIMIT ${PER_KIND}`;
  }

  private questions(patterns: string[], topicId?: string) {
    const text = Prisma.sql`concat_ws(' ', qn.stem->>'en', qn.stem->>'ml')`;
    return this.prisma.$queryRaw<QuestionRow[]>`
      SELECT id, stem, explanation, year, "isPremium", "topicId" FROM (
        SELECT qn.id, qn.stem, qn.explanation, qn.year, qn.is_premium AS "isPremium",
          qn.topic_id AS "topicId", qn.published_at, ${score(text, patterns)} AS score
        FROM questions qn
        WHERE qn.status = 'PUBLISHED' AND qn.deleted_at IS NULL AND qn.year IS NOT NULL
      ) found
      WHERE score > 0
      ORDER BY score DESC, ${this.chapterFirst(topicId)} year DESC
      LIMIT ${PER_KIND}`;
  }

  private chapterFirst(topicId?: string): Prisma.Sql {
    return topicId
      ? Prisma.sql`("topicId" IS NOT DISTINCT FROM ${topicId}::uuid) DESC,`
      : Prisma.empty;
  }
}
