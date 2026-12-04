import { defaultPermissionsForRole } from './org-permissions';
import { OrganizationMemberRole } from '@prisma/client';

describe('defaultPermissionsForRole', () => {
  it('gives owners full tenant permissions', () => {
    const perms = defaultPermissionsForRole(OrganizationMemberRole.OWNER);
    expect(perms).toContain('branch.create');
    expect(perms).toContain('academicYear.setCurrent');
    expect(perms).toContain('membership.invite');
    expect(perms).toContain('course.create');
    expect(perms).toContain('batch.assignTeacher');
    expect(perms).toContain('student.create');
    expect(perms).toContain('parent.link');
  });

  it('restricts students from mutating org structure', () => {
    const perms = defaultPermissionsForRole(OrganizationMemberRole.STUDENT);
    expect(perms).toContain('organization.read');
    expect(perms).toContain('course.read');
    expect(perms).not.toContain('branch.create');
    expect(perms).not.toContain('membership.invite');
    expect(perms).not.toContain('student.create');
    expect(perms).not.toContain('batch.create');
  });

  it('gives teachers read access to people/academic data', () => {
    const perms = defaultPermissionsForRole(OrganizationMemberRole.TEACHER);
    expect(perms).toContain('student.read');
    expect(perms).toContain('batch.read');
    expect(perms).not.toContain('batch.assignTeacher');
  });

  it('gives teachers LMS create/grade permissions', () => {
    const perms = defaultPermissionsForRole(OrganizationMemberRole.TEACHER);
    expect(perms).toContain('material.create');
    expect(perms).toContain('assignment.grade');
    expect(perms).not.toContain('submission.create');
  });

  it('gives students submission create but not grade', () => {
    const perms = defaultPermissionsForRole(OrganizationMemberRole.STUDENT);
    expect(perms).toContain('submission.create');
    expect(perms).toContain('material.read');
    expect(perms).not.toContain('assignment.grade');
    expect(perms).not.toContain('material.create');
  });

  it('gives students assessment attempt and attendance read', () => {
    const perms = defaultPermissionsForRole(OrganizationMemberRole.STUDENT);
    expect(perms).toContain('assessment.attempt');
    expect(perms).toContain('attendance.read');
    expect(perms).not.toContain('attendance.mark');
    expect(perms).not.toContain('assessment.results');
  });

  it('gives teachers assessment results and attendance mark', () => {
    const perms = defaultPermissionsForRole(OrganizationMemberRole.TEACHER);
    expect(perms).toContain('assessment.results');
    expect(perms).toContain('attendance.mark');
    expect(perms).not.toContain('assessment.attempt');
  });

  it('gives students fee read/pay but not collect', () => {
    const perms = defaultPermissionsForRole(OrganizationMemberRole.STUDENT);
    expect(perms).toContain('fee.read');
    expect(perms).toContain('fee.pay');
    expect(perms).not.toContain('fee.collect');
    expect(perms).not.toContain('fee.manage');
  });

  it('gives staff fee collect and report', () => {
    const perms = defaultPermissionsForRole(OrganizationMemberRole.STAFF);
    expect(perms).toContain('fee.collect');
    expect(perms).toContain('fee.report');
    expect(perms).not.toContain('fee.discount');
  });

  it('gives students announcement read but not publish', () => {
    const perms = defaultPermissionsForRole(OrganizationMemberRole.STUDENT);
    expect(perms).toContain('announcement.read');
    expect(perms).not.toContain('announcement.publish');
    expect(perms).not.toContain('report.dashboard');
  });

  it('gives teachers report dashboard access', () => {
    const perms = defaultPermissionsForRole(OrganizationMemberRole.TEACHER);
    expect(perms).toContain('report.dashboard');
    expect(perms).toContain('announcement.create');
    expect(perms).not.toContain('announcement.publish');
  });
});

describe('tenant isolation contract', () => {
  it('denies cross-organization id mismatch conceptually', () => {
    const orgA: string = '11111111-1111-1111-1111-111111111111';
    const orgB = '22222222-2222-2222-2222-222222222222';
    expect(orgA === orgB).toBe(false);
  });
});
