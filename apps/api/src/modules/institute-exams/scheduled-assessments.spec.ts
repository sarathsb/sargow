import { OrganizationMemberRole } from '@prisma/client';
import { selfScope } from '../organizations/tenant-scope';
import type { TenantContext } from '../organizations/tenant.service';
import { ScheduledAssessmentsService } from './scheduled-assessments.service';

jest.mock('../notifications/reminders.service', () => ({
  RemindersService: jest.fn(),
}));

const tenant: TenantContext = {
  organizationId: 'org',
  userId: 'learner',
  membershipId: 'member',
  role: OrganizationMemberRole.STUDENT,
  scope: selfScope(),
  permissions: ['assessment.attempt'],
};
const answers = [{ questionId: 'question', selectedKeys: ['A'] }];

function setup(endsAt = new Date(Date.now() + 60_000)) {
  const assessment = {
    id: 'exam',
    quizId: 'quiz',
    batchId: 'batch',
    status: 'SCHEDULED',
    startsAt: new Date(Date.now() - 30_000),
    endsAt,
    durationSec: 240,
    maxAttempts: 2,
  };
  const attempt = {
    id: 'own-attempt',
    userId: tenant.userId,
    scheduledAssessmentId: assessment.id,
    durationSec: 240,
    startedAt: assessment.startsAt,
    status: 'IN_PROGRESS',
  };
  const prisma = {
    scheduledAssessment: { findFirst: jest.fn().mockResolvedValue(assessment) },
    studentProfile: {
      findFirst: jest.fn().mockResolvedValue({
        id: 'student',
        enrollments: [{ batchId: 'batch' }],
      }),
    },
    attempt: {
      findFirst: jest.fn().mockResolvedValue(attempt),
      count: jest.fn().mockResolvedValue(0),
    },
    attemptAnswer: { findMany: jest.fn().mockResolvedValue(answers) },
    quizQuestion: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const quizzes = {
    submitAttempt: jest.fn().mockResolvedValue({ attempt, review: [] }),
  };
  const service = new ScheduledAssessmentsService(
    prisma as never,
    {} as never,
    quizzes as never,
    {} as never,
  );
  return { service, prisma, quizzes, assessment, attempt };
}

describe('scheduled assessment attempt routing', () => {
  it('scores the selected learner attempt within the scheduled assessment', async () => {
    const { service, prisma, quizzes } = setup();
    await service.submit(
      'org',
      'exam',
      { attemptId: 'own-attempt', answers },
      tenant,
    );
    expect(prisma.scheduledAssessment.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'exam', organizationId: 'org', deletedAt: null },
      }),
    );
    expect(prisma.attempt.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: 'own-attempt',
          userId: 'learner',
          scheduledAssessmentId: 'exam',
        }),
      }),
    );
    expect(quizzes.submitAttempt).toHaveBeenCalledWith(
      'learner',
      'own-attempt',
      answers,
      {
        expectedQuizId: 'quiz',
        forceAuto: false,
      },
    );
  });

  it('does not score a supplied attempt that was not found under the learner and assessment', async () => {
    const { service, prisma, quizzes } = setup();
    prisma.attempt.findFirst.mockResolvedValue(null);
    await expect(
      service.submit(
        'org',
        'exam',
        { attemptId: 'other-attempt', answers },
        tenant,
      ),
    ).rejects.toThrow('Assessment attempt not found');
    expect(quizzes.submitAttempt).not.toHaveBeenCalled();
  });

  it('returns saved answers and caps the timer to the exam window when resuming', async () => {
    const { service, assessment, attempt } = setup();
    await expect(service.start('org', 'exam', tenant)).resolves.toMatchObject({
      attempt,
      savedAnswers: answers,
      endsAt: assessment.endsAt.toISOString(),
      resumed: true,
    });
  });

  it('auto-submits the same attempt once the assessment window closes', async () => {
    const { service, quizzes } = setup(new Date(Date.now() - 1000));
    await service.start('org', 'exam', tenant);
    expect(quizzes.submitAttempt).toHaveBeenCalledWith(
      'learner',
      'own-attempt',
      [],
      {
        expectedQuizId: 'quiz',
        forceAuto: true,
      },
    );
  });
});
