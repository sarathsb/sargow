import type { ContentStatus } from '@prisma/client';

/**
 * Content lifecycle (CLAUDE.md): DRAFT → REVIEW → APPROVED → PUBLISHED → ARCHIVED.
 * Learners only ever see PUBLISHED. Each action lists the statuses it may
 * start from, the status it ends in, and which of the content type's
 * permissions it needs (`update` or `publish`, see content-registry.ts).
 */
export const WORKFLOW = {
  submit: { from: ['DRAFT'], to: 'REVIEW', permission: 'update' },
  approve: { from: ['REVIEW'], to: 'APPROVED', permission: 'publish' },
  reject: { from: ['REVIEW', 'APPROVED'], to: 'DRAFT', permission: 'publish' },
  publish: { from: ['APPROVED'], to: 'PUBLISHED', permission: 'publish' },
  schedule: { from: ['APPROVED'], to: 'APPROVED', permission: 'publish' },
  unschedule: { from: ['APPROVED'], to: 'APPROVED', permission: 'publish' },
  unpublish: { from: ['PUBLISHED'], to: 'APPROVED', permission: 'publish' },
  archive: {
    from: ['DRAFT', 'REVIEW', 'APPROVED', 'PUBLISHED'],
    to: 'ARCHIVED',
    permission: 'publish',
  },
  restore: { from: ['ARCHIVED'], to: 'DRAFT', permission: 'update' },
} as const satisfies Record<
  string,
  { from: ContentStatus[]; to: ContentStatus; permission: 'update' | 'publish' }
>;

export type WorkflowAction = keyof typeof WORKFLOW;
export const WORKFLOW_ACTIONS = Object.keys(WORKFLOW) as WorkflowAction[];

export function canTransition(
  action: WorkflowAction,
  from: ContentStatus,
): boolean {
  return (WORKFLOW[action].from as readonly ContentStatus[]).includes(from);
}

/** Actions open to someone with these permissions on an item in this status. */
export function availableActions(
  status: ContentStatus,
  can: (permission: 'update' | 'publish') => boolean,
  scheduled: boolean,
): WorkflowAction[] {
  return WORKFLOW_ACTIONS.filter(
    (a) =>
      canTransition(a, status) &&
      can(WORKFLOW[a].permission) &&
      (a !== 'unschedule' || scheduled),
  );
}
