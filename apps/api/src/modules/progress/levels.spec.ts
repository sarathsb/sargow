import { awardXp, levelForXp } from './levels';

describe('XP levels (FR-LDR-04)', () => {
  it('needs 100, 300, 600 XP for levels 2, 3, 4', () => {
    expect([0, 99, 100, 299, 300, 599, 600].map(levelForXp)).toEqual([
      1, 1, 2, 2, 3, 3, 4,
    ]);
  });

  it('raises the stored level when XP crosses the line', async () => {
    const tx = {
      userXp: {
        upsert: jest.fn(async () => ({ totalXp: 305, level: 1 })),
        update: jest.fn(),
      },
    };
    await awardXp(tx as never, 'u1', 10);
    expect(tx.userXp.update).toHaveBeenCalledWith({
      where: { userId: 'u1' },
      data: { level: 3 },
    });
  });

  it('does not write the level when it is unchanged', async () => {
    const tx = {
      userXp: {
        upsert: jest.fn(async () => ({ totalXp: 50, level: 1 })),
        update: jest.fn(),
      },
    };
    await awardXp(tx as never, 'u1', 10);
    expect(tx.userXp.update).not.toHaveBeenCalled();
  });
});
