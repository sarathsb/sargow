/**
 * A web name for a new class, subject or chapter; `attempt` > 0 adds a number
 * after a clash, then random letters once numbering keeps clashing.
 */
export function slugFor(name: string, attempt: number, max = 80): string {
  const base =
    name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || `item-${Date.now().toString(36)}`;
  const suffix = !attempt ? '' : attempt < 3 ? `-${attempt + 1}` : `-${Math.random().toString(36).slice(2, 6).padEnd(4, '0')}`;
  return `${base.slice(0, max - suffix.length)}${suffix}`;
}
