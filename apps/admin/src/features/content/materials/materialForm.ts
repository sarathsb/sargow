/** Client-side checks for the materials form. The API (material-validation.ts) is the authority. */

export const MATERIAL_KINDS = [
  ['NOTE', 'Note'],
  ['PDF', 'PDF'],
  ['TOPIC_REVIEW', 'Topic review (PDF)'],
  ['IMAGE', 'Image / diagram'],
  ['VIDEO', 'Video (MP4)'],
  ['INTERACTIVE', 'Interactive activity'],
  ['CONCEPT_MAP', 'Concept map'],
  ['FORMULA_SHEET', 'Formula and definition sheet (PDF)'],
  ['QUESTION_PAPER', 'Question paper (PDF)'],
] as const;

export type MaterialKind = (typeof MATERIAL_KINDS)[number][0];

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

const ACCEPT: Record<MaterialKind, string[]> = {
  NOTE: [],
  PDF: ['application/pdf'],
  TOPIC_REVIEW: ['application/pdf'],
  IMAGE: IMAGE_TYPES,
  VIDEO: ['video/mp4'],
  INTERACTIVE: [],
  CONCEPT_MAP: IMAGE_TYPES,
  FORMULA_SHEET: ['application/pdf'],
  QUESTION_PAPER: ['application/pdf'],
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

