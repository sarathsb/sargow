import { QuestionsService } from './questions.service';

const question = {
  id: 'q1',
  isPremium: false,
  explanation: { en: 'because' },
  options: [
    { key: 'A', isCorrect: false },
    { key: 'B', isCorrect: true },
  ],
};

function setup(found: unknown, premium = false) {
  const prisma = {
    question: { findFirst: jest.fn().mockResolvedValue(found) },
  };
  const entitlements = {
    hasPremiumAccess: jest.fn().mockResolvedValue(premium),
  };
  return {
    prisma,
    service: new QuestionsService(
      prisma as never,
      {} as never,
      entitlements as never,
    ),
  };
}

describe('past question practice', () => {
  it('marks the chosen options on the server', async () => {
    const { service } = setup(question);
    await expect(service.checkPast('q1', ['B'], 'u')).resolves.toEqual({
      correct: true,
      correctKeys: ['B'],
      explanation: { en: 'because' },
    });
    await expect(service.checkPast('q1', ['A'], 'u')).resolves.toMatchObject({
      correct: false,
    });
  });

  it('answers only published past questions', async () => {
    const { service, prisma } = setup(null);
    await expect(service.checkPast('q1', ['A'], 'u')).rejects.toThrow(
      'not found',
    );
    expect(prisma.question.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'q1',
          year: { not: null },
          status: 'PUBLISHED',
          deletedAt: null,
        },
      }),
    );
  });

  it('keeps premium answers locked', async () => {
    const { service } = setup({ ...question, isPremium: true });
    await expect(service.checkPast('q1', ['B'], 'u')).rejects.toThrow(
      'Premium',
    );
  });
});
