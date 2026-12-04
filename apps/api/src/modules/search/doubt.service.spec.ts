import { DoubtService } from './doubt.service';

const question = (isPremium: boolean) => ({
  id: 'q1',
  stem: { en: 'State Lenz law' },
  explanation: { en: 'Because.' },
  year: 2024,
  isPremium,
  topicId: 't1',
});

function setup(rows: unknown[][], premium = false) {
  const queryRaw = jest.fn();
  for (const r of rows) queryRaw.mockResolvedValueOnce(r);
  const hasPremiumAccess = jest.fn().mockResolvedValue(premium);
  const service = new DoubtService(
    { $queryRaw: queryRaw } as never,
    { hasPremiumAccess } as never,
  );
  return { service, queryRaw, hasPremiumAccess };
}

describe('DoubtService', () => {
  it('does not query when there is nothing to search for', async () => {
    const { service, queryRaw } = setup([]);
    await expect(service.search('what is it?', 'u1')).resolves.toEqual({
      terms: [],
      materials: [],
      questions: [],
    });
    expect(queryRaw).not.toHaveBeenCalled();
  });

  it('hides a premium explanation without access', async () => {
    const { service } = setup([[], [question(true)]]);
    const result = await service.search('lenz law', 'u1');
    expect(result.questions[0]).toMatchObject({
      explanation: null,
      locked: true,
    });
    expect(result.questions[0]).not.toHaveProperty('isPremium');
  });

  it('shows it with access', async () => {
    const { service } = setup([[], [question(true)]], true);
    const result = await service.search('lenz law', 'u1');
    expect(result.questions[0]).toMatchObject({
      explanation: { en: 'Because.' },
      locked: false,
    });
  });

  it('does not check premium when nothing is premium', async () => {
    const { service, hasPremiumAccess } = setup([[], [question(false)]]);
    await service.search('lenz law', 'u1');
    expect(hasPremiumAccess).not.toHaveBeenCalled();
  });
});
