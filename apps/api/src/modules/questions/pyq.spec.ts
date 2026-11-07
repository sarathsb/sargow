import { QuestionsService } from './questions.service';

describe('QuestionsService.listPyq', () => {
  const free = { id: 'q1', isPremium: false, explanation: { en: 'free' } };
  const paid = { id: 'q2', isPremium: true, explanation: { en: 'paid' } };
  function build(rows: object[], premium: boolean) {
    const findMany = jest.fn().mockResolvedValue(rows);
    const service = new QuestionsService(
      { question: { findMany } } as never,
      {} as never,
      { hasPremiumAccess: jest.fn().mockResolvedValue(premium) } as never,
    );
    return { service, findMany };
  }

  it('returns only published questions with a year, and no answer options', async () => {
    const { service, findMany } = build([], false);
    await service.listPyq('t1', 'u1');
    const args = findMany.mock.calls[0][0];
    expect(args.where).toMatchObject({
      topicId: 't1',
      year: { not: null },
      status: 'PUBLISHED',
    });
    expect(args.select.options).toBeUndefined();
  });

  it('hides premium answers without access', async () => {
    const { service } = build([free, paid], false);
    const rows = await service.listPyq('t1', 'u1');
    expect(rows[0]).toMatchObject({
      explanation: { en: 'free' },
      locked: false,
    });
    expect(rows[1]).toMatchObject({ explanation: null, locked: true });
  });

  it('shows premium answers with access', async () => {
    const { service } = build([paid], true);
    const rows = await service.listPyq('t1', 'u1');
    expect(rows[0]).toMatchObject({
      explanation: { en: 'paid' },
      locked: false,
    });
  });
});
