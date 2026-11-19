import type { PrismaClient } from '@prisma/client';
import { PSC_EXAMS, PSC_SUBJECTS } from './content/kerala-psc';

const KEYS = ['A', 'B', 'C', 'D'] as const;

/**
 * Kerala PSC syllabus with real notes and practice questions (LDC), plus
 * draft shells for the other PSC exams. Safe to run again: existing exams,
 * subjects and chapters are left as editors changed them; seed-owned notes
 * (version 1) are refreshed; questions are matched by exam, chapter and
 * English text and only created once.
 */
export async function seedKeralaPscContent(
  prisma: PrismaClient,
  categoryId: string,
  adminId: string,
) {
  const now = new Date();
  let notes = 0;
  let questions = 0;

  for (const examSeed of PSC_EXAMS) {
    const exam = await prisma.exam.upsert({
      where: { slug: examSeed.slug },
      update: {},
      create: {
        level: 'COMPETITIVE',
        categoryId,
        slug: examSeed.slug,
        code: examSeed.code,
        name: examSeed.name,
        description: { en: examSeed.description },
        status: examSeed.published ? 'PUBLISHED' : 'DRAFT',
        publishedAt: examSeed.published ? now : null,
        localeCodes: ['en', 'ml'],
      },
    });

    for (const [subjectIndex, subjectSeed] of PSC_SUBJECTS.entries()) {
      // Learners only see subjects that have chapters; empty ones wait for editors.
      const live = examSeed.published && subjectSeed.topics.length > 0;
      const subject = await prisma.subject.upsert({
        where: { examId_slug: { examId: exam.id, slug: subjectSeed.slug } },
        update: {},
        create: {
          examId: exam.id,
          slug: subjectSeed.slug,
          name: subjectSeed.name,
          sortOrder: subjectIndex + 1,
          status: live ? 'PUBLISHED' : 'DRAFT',
        },
      });
      if (!examSeed.published) continue;

      for (const [topicIndex, topicSeed] of subjectSeed.topics.entries()) {
        const topic = await prisma.topic.upsert({
          where: { subjectId_slug: { subjectId: subject.id, slug: topicSeed.slug } },
          update: {},
          create: {
            subjectId: subject.id,
            slug: topicSeed.slug,
            name: topicSeed.name,
            sortOrder: topicIndex + 1,
            status: 'PUBLISHED',
          },
        });

        if (topicSeed.notes) {
          const n = topicSeed.notes;
          const material = await prisma.studyMaterial.upsert({
            where: { slug: n.slug },
            update: { title: n.title, description: { en: n.description } },
            create: {
              examId: exam.id,
              subjectId: subject.id,
              topicId: topic.id,
              slug: n.slug,
              title: n.title,
              description: { en: n.description },
              materialType: 'TEXT',
              kind: 'NOTE',
              status: 'PUBLISHED',
              publishedAt: now,
            },
          });
          await prisma.materialVersion.upsert({
            where: { materialId_version: { materialId: material.id, version: 1 } },
            update: { body: { en: n.body } },
            create: { materialId: material.id, version: 1, body: { en: n.body }, changeNote: 'Initial version' },
          });
          notes += 1;
        }

        for (const qs of topicSeed.questions ?? []) {
          const existing = await prisma.question.findFirst({
            where: { examId: exam.id, topicId: topic.id, stem: { path: ['en'], equals: qs.stem.en } },
            select: { id: true },
          });
          if (existing) continue;
          await prisma.question.create({
            data: {
              examId: exam.id,
              subjectId: subject.id,
              topicId: topic.id,
              type: 'MCQ',
              difficulty: qs.difficulty,
              locale: 'en',
              stem: qs.stem,
              explanation: { en: qs.explanation },
              source: 'Sargow practice set',
              status: 'PUBLISHED',
              publishedAt: now,
              createdById: adminId,
              reviewedById: adminId,
              options: {
                create: qs.options.map((text, i) => ({
                  key: KEYS[i],
                  text: { en: text },
                  isCorrect: i === qs.correct,
                  sortOrder: i + 1,
                })),
              },
            },
          });
          questions += 1;
        }
      }
    }
  }

  return { notes, questions };
}
