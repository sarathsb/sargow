import { SubmissionStatus } from '@prisma/client';
import { AssignmentsService } from './assignments.service';
import { markFromPoints, questionView } from './assignment-written';

const spec = {
  model: { en: 'Plants make food using sunlight.' },
  points: [{ en: 'Sunlight' }, { en: 'Chlorophyll' }, { en: 'Oxygen' }],
};
const question = {
  id: 'q1',
  type: 'SHORT_ANSWER' as const,
  stem: { en: 'Why do plants need sunlight?' },
  explanation: null,
  answerSpec: spec,
};

const teacher: any = {
  organizationId: 'org1',
  userId: 't1',
  role: 'TEACHER',
  scope: { kind: 'BATCH', batchIds: ['b1'], branchIds: [] },
};
const student: any = {
  organizationId: 'org1',
  userId: 's1',
  role: 'STUDENT',
  scope: { kind: 'SELF', batchIds: [], branchIds: [] },
};

function build(over: Record<string, any> = {}) {
  const prisma: any = {
    assignment: {
      findFirst: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({ id: 'a1' }),
      update: jest.fn().mockResolvedValue({ id: 'a1' }),
    },
    assignmentSubmission: {
      findFirst: jest.fn(),
      findUnique: jest.fn().mockResolvedValue(null),
      update: jest.fn().mockImplementation(({ data }) => data),
      count: jest.fn().mockResolvedValue(0),
    },
    question: { findFirst: jest.fn().mockResolvedValue(question) },
    batch: { findFirst: jest.fn().mockResolvedValue({ id: 'b1' }) },
    staffProfile: { findFirst: jest.fn().mockResolvedValue(null) },
    studentProfile: { findFirst: jest.fn().mockResolvedValue({ id: 'sp1' }) },
    batchEnrollment: { findFirst: jest.fn().mockResolvedValue({ id: 'e1' }) },
    ...over,
  };
  const audit: any = { log: jest.fn() };
  return { prisma, service: new AssignmentsService(prisma, audit) };
}

describe('written homework: marks from points', () => {
  it('works out marks from the ticked points', () => {
    expect(
      markFromPoints({
        question,
        pointsHit: [2, 0, 0],
        marksAwarded: undefined,
        maxMarks: 10,
      }),
    ).toEqual({ pointsHit: [0, 2], marksAwarded: 7 });
  });

  it('keeps marks the teacher typed', () => {
    expect(
      markFromPoints({
        question,
        pointsHit: [0],
        marksAwarded: 5,
        maxMarks: 10,
      }).marksAwarded,
    ).toBe(5);
  });

  it('rejects points out of range, points without a question and no marks', () => {
    expect(() =>
      markFromPoints({
        question,
        pointsHit: [3],
        marksAwarded: undefined,
        maxMarks: 10,
      }),
    ).toThrow('out of range');
    expect(() =>
      markFromPoints({
        question: null,
        pointsHit: [0],
        marksAwarded: undefined,
        maxMarks: 10,
      }),
    ).toThrow('written question');
    expect(() =>
      markFromPoints({
        question: null,
        pointsHit: undefined,
        marksAwarded: undefined,
        maxMarks: 10,
      }),
    ).toThrow('required');
    expect(() =>
      markFromPoints({
        question: null,
        pointsHit: undefined,
        marksAwarded: 11,
        maxMarks: 10,
      }),
    ).toThrow('exceeds');
  });

  it('hides the key unless revealed', () => {
    const hidden = questionView(question, false)!;
    expect(hidden).toMatchObject({ pointCount: 3, maxLength: 1000 });
    expect(hidden).not.toHaveProperty('modelAnswer');
    expect(hidden).not.toHaveProperty('points');
    expect(questionView(question, true)).toMatchObject({
      modelAnswer: spec.model,
      points: spec.points,
    });
  });
});

describe('AssignmentsService with a written question', () => {
  it('only attaches published written questions', async () => {
    const { prisma, service } = build();
    prisma.question.findFirst.mockResolvedValueOnce({
      type: 'MCQ',
      answerSpec: null,
    });
    await expect(
      service.create(
        'org1',
        {
          batchId: 'b1',
          title: 'HW',
          dueAt: new Date().toISOString(),
          questionId: 'q2',
        },
        't1',
      ),
    ).rejects.toThrow('short or long answer');
    prisma.question.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.create(
        'org1',
        {
          batchId: 'b1',
          title: 'HW',
          dueAt: new Date().toISOString(),
          questionId: 'q3',
        },
        't1',
      ),
    ).rejects.toThrow('not found');
    expect(prisma.question.findFirst.mock.calls[0][0].where).toMatchObject({
      status: 'PUBLISHED',
      deletedAt: null,
    });

    await service.create(
      'org1',
      {
        batchId: 'b1',
        title: 'HW',
        dueAt: new Date().toISOString(),
        questionId: 'q1',
      },
      't1',
    );
    expect(prisma.assignment.create.mock.calls[0][0].data.questionId).toBe(
      'q1',
    );
  });

  it('will not change the question once students have answered', async () => {
    const { prisma, service } = build();
    prisma.assignment.findFirst.mockResolvedValue({
      id: 'a1',
      questionId: 'q1',
    });
    prisma.assignmentSubmission.count.mockResolvedValue(2);
    await expect(
      service.update('org1', 'a1', { questionId: null }, 't1'),
    ).rejects.toThrow('already answered');
  });

  it('marks by points and saves the ticks', async () => {
    const { prisma, service } = build();
    prisma.assignmentSubmission.findFirst.mockResolvedValue({
      id: 'sub1',
      submittedAt: new Date(),
      assignment: { batchId: 'b1', maxMarks: 6, question },
    });
    const saved = await service.grade(
      'org1',
      'a1',
      'sub1',
      { pointsHit: [1, 2] },
      't1',
      teacher,
    );
    expect(saved).toMatchObject({
      marksAwarded: 4,
      pointsHit: [1, 2],
      status: SubmissionStatus.GRADED,
    });
  });

  it("refuses a teacher outside the submission's batch", async () => {
    const { prisma, service } = build();
    prisma.assignmentSubmission.findFirst.mockResolvedValue({
      id: 'sub1',
      submittedAt: new Date(),
      assignment: { batchId: 'b9', maxMarks: 6, question },
    });
    await expect(
      service.grade('org1', 'a1', 'sub1', { pointsHit: [0] }, 't1', teacher),
    ).rejects.toThrow('Batch access denied');
    expect(prisma.assignmentSubmission.update).not.toHaveBeenCalled();
  });

  it('refuses to mark before anything is submitted', async () => {
    const { prisma, service } = build();
    prisma.assignmentSubmission.findFirst.mockResolvedValue({
      id: 'sub1',
      submittedAt: null,
      assignment: { batchId: 'b1', maxMarks: 6, question },
    });
    await expect(
      service.grade('org1', 'a1', 'sub1', { marksAwarded: 3 }, 't1', teacher),
    ).rejects.toThrow('Nothing submitted');
  });

  it('limits a batch teacher to their batches in the list and detail', async () => {
    const { prisma, service } = build();
    await service.list('org1', teacher, {});
    expect(prisma.assignment.findMany.mock.calls[0][0].where).toMatchObject({
      batchId: { in: ['b1'] },
    });
    prisma.assignment.findFirst.mockResolvedValue(null);
    await expect(service.get('org1', 'a1', teacher)).rejects.toThrow(
      'not found',
    );
    expect(prisma.assignment.findFirst.mock.calls[0][0].where).toMatchObject({
      batchId: { in: ['b1'] },
    });
  });

  it('shows students the key only after marking', async () => {
    const { prisma, service } = build();
    prisma.assignment.findFirst.mockResolvedValue({
      id: 'a1',
      batchId: 'b1',
      status: 'PUBLISHED',
      question,
    });
    prisma.assignmentSubmission.findUnique.mockResolvedValueOnce({
      status: SubmissionStatus.SUBMITTED,
    });
    const before: any = await service.get('org1', 'a1', student);
    expect(before.question).not.toHaveProperty('modelAnswer');

    prisma.assignmentSubmission.findUnique.mockResolvedValueOnce({
      status: SubmissionStatus.GRADED,
      pointsHit: [0],
    });
    const after: any = await service.get('org1', 'a1', student);
    expect(after.question.modelAnswer).toEqual(spec.model);
    expect(after.mySubmission.pointsHit).toEqual([0]);
  });

  it('caps a short answer at its length and needs text', async () => {
    const { prisma, service } = build();
    prisma.assignment.findFirst.mockResolvedValue({
      id: 'a1',
      batchId: 'b1',
      status: 'PUBLISHED',
      dueAt: new Date(Date.now() + 86_400_000),
      question: { type: 'SHORT_ANSWER' },
    });
    await expect(
      service.submit('org1', 'a1', { textAnswer: 'x'.repeat(1001) }, student),
    ).rejects.toThrow('longer than 1000');
    await expect(
      service.submit('org1', 'a1', { textAnswer: '   ' }, student),
    ).rejects.toThrow('Write your answer');
  });
});
