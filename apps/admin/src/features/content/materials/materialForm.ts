/** Client-side checks for the materials form. The API (material-validation.ts) is the authority. */

export const MATERIAL_KINDS = [
  ['NOTE', 'Note'],
  ['PDF', 'PDF'],
  ['TOPIC_REVIEW', 'Topic review (PDF)'],
  ['IMAGE', 'Image / diagram'],
  ['VIDEO', 'Video (MP4)'],
  ['INTERACTIVE', 'Interactive activity'],
  ['CONCEPT_MAP', 'Concept map'],
] as const;

export type MaterialKind = (typeof MATERIAL_KINDS)[number][0];

export type PickedFile = { name: string; type: string };

export type MaterialFormState = {
  slug: string;
  titleEn: string;
  titleMl: string;
  kind: MaterialKind;
  examId: string;
  subjectId: string;
  topicId: string;
  isPremium: boolean;
  durationMin: string;
  file: PickedFile | null;
  /** Mime type of the file already saved, when editing. */
  existingMime: string | null;
  interactiveUrl: string;
  conceptMapText: string;
  bodyEn: string;
  bodyMl: string;
};

export function emptyMaterialForm(): MaterialFormState {
  return {
    slug: '',
    titleEn: '',
    titleMl: '',
    kind: 'PDF',
    examId: '',
    subjectId: '',
    topicId: '',
    isPremium: false,
    durationMin: '',
    file: null,
    existingMime: null,
    interactiveUrl: '',
    conceptMapText: '',
    bodyEn: '',
    bodyMl: '',
  };
}

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

const ACCEPT: Record<MaterialKind, string[]> = {
  NOTE: [],
  PDF: ['application/pdf'],
  TOPIC_REVIEW: ['application/pdf'],
  IMAGE: IMAGE_TYPES,
  VIDEO: ['video/mp4'],
  INTERACTIVE: [],
  CONCEPT_MAP: IMAGE_TYPES,
};

/** Value for the file input's accept attribute ('' = this kind has no file). */
export function acceptFor(kind: MaterialKind): string {
  return ACCEPT[kind].join(',');
}

export function parseConceptMapJson(textValue: string): {
  map?: { nodes: unknown[]; edges: unknown[] };
  error?: string;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(textValue);
  } catch {
    return { error: 'Concept map is not valid JSON' };
  }
  const value = parsed as { nodes?: unknown; edges?: unknown } | null;
  if (!value || !Array.isArray(value.nodes) || !Array.isArray(value.edges)) {
    return { error: 'Concept map needs "nodes" and "edges" arrays' };
  }
  return { map: { nodes: value.nodes, edges: value.edges } };
}

function isHttpsUrl(value: string) {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

export function formErrors(form: MaterialFormState): string[] {
  const errors: string[] = [];
  if (form.slug.trim().length < 2) errors.push('Add a slug');
  if (!form.titleEn.trim()) errors.push('Add an English title');
  if (!form.topicId) errors.push('Choose a chapter');

  const accepted = ACCEPT[form.kind];
  const mime = form.file?.type ?? form.existingMime ?? '';
  const hasFile = accepted.includes(mime);

  switch (form.kind) {
    case 'NOTE':
      if (!form.bodyEn.trim() && !form.bodyMl.trim()) {
        errors.push('Write the note in English or Malayalam');
      }
      break;
    case 'INTERACTIVE':
      if (!isHttpsUrl(form.interactiveUrl.trim())) {
        errors.push('Interactive link must start with https://');
      }
      break;
    case 'CONCEPT_MAP':
      if (form.conceptMapText.trim()) {
        const { error } = parseConceptMapJson(form.conceptMapText);
        if (error) errors.push(error);
      } else if (!hasFile) {
        errors.push('Add concept map JSON or an image');
      }
      break;
    default:
      if (!hasFile) errors.push(`Choose a file: ${acceptFor(form.kind)}`);
  }
  return errors;
}
