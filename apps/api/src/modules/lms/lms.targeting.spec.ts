import { LearningTargetScope } from '@prisma/client';

type Target = {
  scope: LearningTargetScope;
  branchId?: string | null;
  courseId?: string | null;
  batchId?: string | null;
  studentProfileId?: string | null;
};

function materialVisibleToStudent(
  targets: Target[],
  audience: {
    branchId?: string;
    courseId?: string;
    batchIds: string[];
    studentProfileId?: string;
  },
) {
  return targets.some((t) => {
    if (t.scope === LearningTargetScope.ORGANIZATION) return true;
    if (t.scope === LearningTargetScope.BRANCH) {
      return Boolean(audience.branchId && t.branchId === audience.branchId);
    }
    if (t.scope === LearningTargetScope.COURSE) {
      return Boolean(audience.courseId && t.courseId === audience.courseId);
    }
    if (t.scope === LearningTargetScope.BATCH) {
      return Boolean(t.batchId && audience.batchIds.includes(t.batchId));
    }
    if (t.scope === LearningTargetScope.STUDENT) {
      return Boolean(
        audience.studentProfileId &&
          t.studentProfileId === audience.studentProfileId,
      );
    }
    return false;
  });
}

describe('learning material targeting', () => {
  const audience = {
    branchId: 'branch-1',
    courseId: 'course-1',
    batchIds: ['batch-a'],
    studentProfileId: 'student-1',
  };

  it('shows organization-wide material', () => {
    expect(
      materialVisibleToStudent(
        [{ scope: LearningTargetScope.ORGANIZATION }],
        audience,
      ),
    ).toBe(true);
  });

  it('shows batch-targeted material only for enrolled batch', () => {
    expect(
      materialVisibleToStudent(
        [{ scope: LearningTargetScope.BATCH, batchId: 'batch-a' }],
        audience,
      ),
    ).toBe(true);
    expect(
      materialVisibleToStudent(
        [{ scope: LearningTargetScope.BATCH, batchId: 'batch-b' }],
        audience,
      ),
    ).toBe(false);
  });

  it('shows student-targeted material only to that student', () => {
    expect(
      materialVisibleToStudent(
        [
          {
            scope: LearningTargetScope.STUDENT,
            studentProfileId: 'student-1',
          },
        ],
        audience,
      ),
    ).toBe(true);
    expect(
      materialVisibleToStudent(
        [
          {
            scope: LearningTargetScope.STUDENT,
            studentProfileId: 'student-2',
          },
        ],
        audience,
      ),
    ).toBe(false);
  });
});
