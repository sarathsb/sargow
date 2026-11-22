/**
 * A user is a student unless they are exclusively a parent: at least one ACTIVE
 * parent link, no student profile in any centre and no learner activity.
 */
export function isStudentRole(facts: {
  activeParentLinks: number;
  studentProfiles: number;
  attempts: number;
}): boolean {
  const exclusivelyParent =
    facts.activeParentLinks >= 1 &&
    facts.studentProfiles === 0 &&
    facts.attempts === 0;
  return !exclusivelyParent;
}
