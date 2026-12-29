import { z } from 'zod';
import { acceptFor, MATERIAL_KINDS, type MaterialKind, parseConceptMapJson } from '../content/materials/materialForm';

/** Kinds that need an uploaded file (a concept map may use JSON instead). */
export const FILE_KINDS: MaterialKind[] = ['PDF', 'TOPIC_REVIEW', 'IMAGE', 'VIDEO', 'CONCEPT_MAP', 'FORMULA_SHEET', 'QUESTION_PAPER'];

/** Client-side checks for the material editor. The API (material-validation.ts) is the authority. */
const loc = z.object({ en: z.string(), ml: z.string(), hi: z.string() });
export const materialSchema = z
  .object({
    slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Lowercase words joined by dashes').max(120),
    kind: z.enum(MATERIAL_KINDS.map(([k]) => k) as [MaterialKind, ...MaterialKind[]]),
    locale: z.enum(['en', 'ml', 'hi']),
    title: loc.refine((v) => v.en.trim().length > 0, { message: 'English title is required', path: ['en'] }),
    description: loc,
    body: loc,
    tax: z.object({ examId: z.string(), subjectId: z.string(), topicId: z.string() }),
    isPremium: z.boolean(),
    durationMin: z.string().regex(/^\d{0,4}$/, 'Minutes as a number'),
    interactiveUrl: z.string(),
    conceptMapText: z.string(),
    mediaId: z.string(),
    paperType: z.enum(['PREVIOUS', 'MODEL']),
    paperYear: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.kind === 'QUESTION_PAPER') {
      // A paper covers many chapters, so it is filed by exam and year; the subject is optional.
      if (!v.tax.examId) ctx.addIssue({ code: 'custom', path: ['tax'], message: 'Choose the class or exam' });
      if (!/^(199\d|20\d{2})$/.test(v.paperYear.trim())) ctx.addIssue({ code: 'custom', path: ['paperYear'], message: 'Add the year, e.g. 2025' });
    } else if (!v.tax.topicId) ctx.addIssue({ code: 'custom', path: ['tax'], message: 'Choose a chapter' });
    if (v.kind === 'NOTE' && !Object.values(v.body).some((b) => b.replace(/<[^>]+>/g, '').trim())) {
      ctx.addIssue({ code: 'custom', path: ['body', 'en'], message: 'Write the note' });
    }
    if (v.kind === 'INTERACTIVE' && !/^https:\/\//.test(v.interactiveUrl.trim())) {
      ctx.addIssue({ code: 'custom', path: ['interactiveUrl'], message: 'Link must start with https://' });
    }
    if (v.kind === 'CONCEPT_MAP' && v.conceptMapText.trim()) {
      const { error } = parseConceptMapJson(v.conceptMapText);
      if (error) ctx.addIssue({ code: 'custom', path: ['conceptMapText'], message: error });
    }
    if (FILE_KINDS.includes(v.kind) && !v.mediaId && !(v.kind === 'CONCEPT_MAP' && v.conceptMapText.trim())) {
      ctx.addIssue({ code: 'custom', path: ['mediaId'], message: `Upload a file: ${acceptFor(v.kind)}` });
    }
  });
export type MaterialValues = z.infer<typeof materialSchema>;
