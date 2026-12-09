import { NotFoundException, ForbiddenException } from '@nestjs/common';
import { QuizzesService } from '../quizzes/quizzes.service';

function service(players: string[]) {
  const quiz = {
    id: 'q1',
    quizType: 'BATTLE',
    organizationId: null,
    isPremium: false,
    questions: [],
    _count: { questions: 0 },
  };
  const prisma: any = {
    quiz: { findFirst: async () => quiz },
    battle: {
      findFirst: async ({ where }: any) => {
        const ids = where.OR.map((o: any) => o.challengerId ?? o.opponentId);
        return ids.some((id: string) => players.includes(id))
          ? { id: 'b1' }
          : null;
      },
    },
  };
  return new QuizzesService(prisma, {} as any, {} as any);
}

describe('battle quiz access', () => {
  it('is visible to its players only', async () => {
    const s = service(['A', 'B']);
    expect(await s.getById('q1', 'A')).toBeTruthy();
    expect(await s.getById('q1', 'B')).toBeTruthy();
    expect(await s.getById('q1', 'Z')).toBeNull();
    expect(await s.getById('q1')).toBeNull();
  });

  it('cannot be started by an outsider', async () => {
    await expect(service(['A']).start('Z', 'q1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('cannot be downloaded for offline play', async () => {
    await expect(service(['A']).offlinePack('A', 'q1')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
