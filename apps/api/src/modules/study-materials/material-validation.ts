import { MaterialKind } from '@prisma/client';

export type ConceptMap = {
  nodes: { id: string; label: Record<string, string> }[];
  edges: { from: string; to: string; label?: Record<string, string> }[];
};

const DEFAULT_INTERACTIVE_HOSTS = ['www.geogebra.org', 'phet.colorado.edu'];
const MAX_NODES = 80;
const MAX_EDGES = 200;

/** Parses INTERACTIVE_ALLOWED_HOSTS (comma-separated). */
export function parseAllowedHosts(raw: string | undefined): string[] {
  if (raw === undefined) return [...DEFAULT_INTERACTIVE_HOSTS];
  return raw
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter((h) => h.length > 0);
}

/** https only, and the hostname must match an allowed host exactly. */
export function isAllowedInteractiveUrl(
  url: string,
  allowedHosts: string[],
): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  return (
    parsed.protocol === 'https:' &&
    allowedHosts.includes(parsed.hostname.toLowerCase())
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasLocalizedText(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return ['en', 'ml', 'hi'].some(
    (lang) => typeof value[lang] === 'string' && value[lang].trim().length > 0,
  );
}

export function conceptMapErrors(map: unknown): string[] {
  if (
    !isRecord(map) ||
    !Array.isArray(map.nodes) ||
    !Array.isArray(map.edges)
  ) {
    return ['Concept map needs "nodes" and "edges" arrays'];
  }
  const errors: string[] = [];
  const nodes = map.nodes as unknown[];
  const edges = map.edges as unknown[];
  if (nodes.length < 1 || nodes.length > MAX_NODES) {
    errors.push(`Concept map needs 1 to ${MAX_NODES} nodes`);
  }
  if (edges.length > MAX_EDGES) {
    errors.push(`Concept map allows at most ${MAX_EDGES} edges`);
  }
  const ids = new Set<string>();
  nodes.forEach((node, i) => {
    if (!isRecord(node) || typeof node.id !== 'string' || !node.id.trim()) {
      errors.push(`Node ${i + 1} needs an id`);
      return;
    }
    if (ids.has(node.id)) errors.push(`Duplicate node id "${node.id}"`);
    ids.add(node.id);
    if (!hasLocalizedText(node.label)) {
      errors.push(`Node "${node.id}" needs an English or Malayalam label`);
    }
  });
  edges.forEach((edge, i) => {
    if (!isRecord(edge)) {
      errors.push(`Edge ${i + 1} is not an object`);
      return;
    }
    const { from, to } = edge;
    if (typeof from !== 'string' || !ids.has(from)) {
      errors.push(`Edge ${i + 1} starts at an unknown node`);
    }
    if (typeof to !== 'string' || !ids.has(to)) {
      errors.push(`Edge ${i + 1} ends at an unknown node`);
    }
    if (from === to) errors.push(`Edge ${i + 1} points to itself`);
  });
  return errors;
}

/** A question paper is filed by exam and year; the subject is optional. */
export function questionPaperErrors(p: {
  examId?: string | null;
  paperType?: string | null;
  paperYear?: number | null;
}): string[] {
  const errors: string[] = [];
  if (!p.examId) errors.push('Choose the class or exam of the question paper');
  if (!p.paperType) errors.push('Say if it is a previous year or model paper');
  if (!p.paperYear) errors.push('Add the year of the question paper');
  return errors;
}

export function materialPayloadErrors(
  kind: MaterialKind,
  p: {
    mediaMime?: string | null;
    body?: unknown;
    interactiveUrl?: string | null;
    conceptMap?: unknown;
  },
  allowedHosts: string[],
): string[] {
  const mime = p.mediaMime ?? '';
  switch (kind) {
    case MaterialKind.NOTE:
      return hasLocalizedText(p.body)
        ? []
        : ['A note needs body text in English or Malayalam'];
    case MaterialKind.PDF:
    case MaterialKind.TOPIC_REVIEW:
    case MaterialKind.FORMULA_SHEET:
    case MaterialKind.QUESTION_PAPER:
      return mime === 'application/pdf' ? [] : ['Attach a PDF file'];
    case MaterialKind.IMAGE:
      return mime.startsWith('image/') ? [] : ['Attach an image file'];
    case MaterialKind.VIDEO:
      return mime === 'video/mp4' ? [] : ['Attach an MP4 video'];
    case MaterialKind.INTERACTIVE:
      return p.interactiveUrl &&
        isAllowedInteractiveUrl(p.interactiveUrl, allowedHosts)
        ? []
        : [
            `Interactive link must be https on an allowed site: ${allowedHosts.join(', ')}`,
          ];
    case MaterialKind.CONCEPT_MAP:
      if (p.conceptMap !== undefined && p.conceptMap !== null) {
        return conceptMapErrors(p.conceptMap);
      }
      return mime.startsWith('image/')
        ? []
        : ['A concept map needs map data or an image'];
    default:
      return [`Unknown material kind ${String(kind)}`];
  }
}
