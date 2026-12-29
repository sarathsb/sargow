import { MaterialKind } from '@prisma/client';

const DIRECT_KINDS = new Set<string>([
  MaterialKind.VIDEO,
  MaterialKind.IMAGE,
  MaterialKind.TOPIC_REVIEW,
  MaterialKind.INTERACTIVE,
  MaterialKind.CONCEPT_MAP,
  MaterialKind.FORMULA_SHEET,
  MaterialKind.QUESTION_PAPER,
]);

/**
 * Maps the legacy free-text `materialType` to a MaterialKind.
 * Same rules as the backfill in migration 20261115090000_material_kinds.
 */
export function kindFromLegacyType(
  type: string | null | undefined,
): MaterialKind {
  const t = (type ?? '').trim().toUpperCase();
  if (t.startsWith('NOTE') || t === 'TEXT') return MaterialKind.NOTE;
  if (DIRECT_KINDS.has(t)) return t as MaterialKind;
  return MaterialKind.PDF;
}
