import { OrganizationMemberRole } from '@prisma/client';

/** Platform-level permissions (existing + org management). */
export const PLATFORM_ORG_PERMISSIONS = [
  'organization.create',
  'organization.read',
  'organization.update',
  'organization.suspend',
] as const;

/** Tenant-scoped permissions resolved via membership role templates. */
export const TENANT_PERMISSIONS = [
  'organization.read',
  'organization.update',
  'branch.read',
  'branch.create',
  'branch.update',
  'branch.archive',
  'academicYear.read',
  'academicYear.create',
  'academicYear.update',
  'academicYear.setCurrent',
  'membership.read',
  'membership.invite',
  'membership.update',
  'membership.remove',
  'course.read',
  'course.create',
  'course.update',
  'course.archive',
  'batch.read',
  'batch.create',
  'batch.update',
  'batch.archive',
  'batch.assignTeacher',
  'lead.read',
  'lead.manage',
  'student.read',
  'student.create',
  'student.update',
  'staff.read',
  'staff.create',
  'staff.update',
  'parent.read',
  'parent.link',
  'parent.unlink',
  'material.read',
  'material.create',
  'material.update',
  'material.publish',
  'assignment.read',
  'assignment.create',
  'assignment.update',
  'assignment.publish',
  'assignment.grade',
  'submission.read',
  'submission.create',
  'assessment.read',
  'assessment.create',
  'assessment.update',
  'assessment.publish',
  'assessment.attempt',
  'assessment.results',
  'attendance.read',
  'attendance.mark',
  'attendance.close',
  'fee.read',
  'fee.manage',
  'fee.assign',
  'fee.discount',
  'fee.pay',
  'fee.collect',
  'fee.report',
  'announcement.read',
  'announcement.create',
  'announcement.publish',
  'notification.send',
  'report.dashboard',
  'report.student',
  'report.batch',
  'report.exam',
  'report.export',
  'timetable.read',
  'timetable.manage',
] as const;

export type TenantPermission = (typeof TENANT_PERMISSIONS)[number];

const OWNER_ADMIN_PERMS: TenantPermission[] = [...TENANT_PERMISSIONS];

const TEACHER_PERMS: TenantPermission[] = [
  'organization.read',
  'branch.read',
  'academicYear.read',
  'membership.read',
  'course.read',
  'batch.read',
  'student.read',
  'staff.read',
  'parent.read',
  'material.read',
  'material.create',
  'material.update',
  'material.publish',
  'assignment.read',
  'assignment.create',
  'assignment.update',
  'assignment.publish',
  'assignment.grade',
  'submission.read',
  'assessment.read',
  'assessment.create',
  'assessment.update',
  'assessment.publish',
  'assessment.results',
  'attendance.read',
  'attendance.mark',
  'attendance.close',
  'fee.read',
  'announcement.read',
  'announcement.create',
  'report.dashboard',
  'report.student',
  'report.batch',
  'report.exam',
  'report.export',
  'timetable.read',
  'timetable.manage',
];

const STUDENT_PERMS: TenantPermission[] = [
  'organization.read',
  'branch.read',
  'academicYear.read',
  'course.read',
  'batch.read',
  'student.read',
  'material.read',
  'assignment.read',
  'submission.read',
  'submission.create',
  'assessment.read',
  'assessment.attempt',
  'attendance.read',
  'fee.read',
  'fee.pay',
  'announcement.read',
  'timetable.read',
];

const PARENT_PERMS: TenantPermission[] = [
  'organization.read',
  'branch.read',
  'academicYear.read',
  'course.read',
  'batch.read',
  'student.read',
  'parent.read',
  'material.read',
  'assignment.read',
  'submission.read',
  'assessment.read',
  'attendance.read',
  'fee.read',
  'fee.pay',
  'announcement.read',
  'timetable.read',
  'report.student',
];

const STAFF_PERMS: TenantPermission[] = [
  'lead.read',
  'lead.manage',
  'organization.read',
  'branch.read',
  'academicYear.read',
  'course.read',
  'batch.read',
  'student.read',
  'staff.read',
  'material.read',
  'assignment.read',
  'submission.read',
  'assessment.read',
  'attendance.read',
  'attendance.mark',
  'fee.read',
  'fee.assign',
  'fee.pay',
  'fee.collect',
  'fee.report',
  'announcement.read',
  'announcement.create',
  'notification.send',
  'report.dashboard',
  'report.student',
  'report.batch',
  'report.exam',
  'report.export',
  'timetable.read',
  'timetable.manage',
];

/**
 * Permissions a mobile-app session may use: those of the roles that use the
 * app (teacher, student, parent). Everything else is institute administration,
 * which is web-only (FR-AUTH-08).
 */
export const MOBILE_TENANT_PERMISSIONS: ReadonlySet<TenantPermission> = new Set(
  [...TEACHER_PERMS, ...STUDENT_PERMS, ...PARENT_PERMS],
);

export function isWebOnlyPermission(permission: TenantPermission): boolean {
  return !MOBILE_TENANT_PERMISSIONS.has(permission);
}

export function defaultPermissionsForRole(
  role: OrganizationMemberRole,
): TenantPermission[] {
  switch (role) {
    case OrganizationMemberRole.OWNER:
    case OrganizationMemberRole.ADMIN:
      return OWNER_ADMIN_PERMS;
    case OrganizationMemberRole.TEACHER:
      return TEACHER_PERMS;
    case OrganizationMemberRole.STUDENT:
      return STUDENT_PERMS;
    case OrganizationMemberRole.PARENT:
      return PARENT_PERMS;
    case OrganizationMemberRole.STAFF:
      return STAFF_PERMS;
    default:
      return STUDENT_PERMS;
  }
}
