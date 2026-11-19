import type { ContentStatus } from '@prisma/client';

/**
 * Content lifecycle (CLAUDE.md): DRAFT → REVIEW → APPROVED → PUBLISHED → ARCHIVED.
 * Learners only ever see PUBLISHED. Each action lists the statuses it may
 * start from, the status it ends in, and the permission it needs.
 */
export const WORKFLOW = {
  submit: { from: ['DRAFT'], to: 'REVIEW', permission: 'content.update' },
  approve: { from: ['REVIEW'], to: 'APPROVED', permission: 'content.publish' },
  reject: { from: ['REVIEW', 'APPROVED'], to: 'DRAFT', permission: 'content.publish' },
  publish: { from: ['APPROVED'], to: 'PUBLISHED', permission: 'content.publish' },
  schedule: { from: ['APPROVED'], to: 'APPROVED', permission: 'content.publish' },
  unschedule: { from: ['APPROVED'], to: 'APPROVED', permission: 'content.publish' },
  unpublish: { from: ['PUBLISHED'], to: 'APPROVED', permission: 'content.publish' },
  archive: { from: ['DRAFT', 'REVIEW', 'APPROVED', 'PUBLISHED'], to: 'ARCHIVED', permission: 'content.publish' },
  restore: { from: ['ARCHIVED'], to: 'DRAFT', permission: 'content.update' },
} as const satisfies Record<string, { from: ContentStatus[]; to: ContentStatus; permission: string }>;

export type WorkflowAction = keyof typeof WORKFLOW;
export const WORKFLOW_ACTIONS = Object.keys(WORKFLOW) as WorkflowAction[];

export function canTransition(action: WorkflowAction, from: ContentStatus): boolean {
  return (WORKFLOW[action].from as readonly ContentStatus[]).includes(from);
}

/** Actions open to someone with these permissions on an item in this status. */
export function availableActions(
  status: ContentStatus,
  can: (permission: string) => boolean,
  scheduled: boolean,
): WorkflowAction[] {
  return WORKFLOW_ACTIONS.filter(
    (a) =>
      canTransition(a, status) &&
      can(WORKFLOW[a].permission) &&
      (a !== 'unschedule' || scheduled),
  );
}
