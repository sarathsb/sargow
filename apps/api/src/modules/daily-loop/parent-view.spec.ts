import { NotFoundException } from '@nestjs/common';
import { ParentViewController } from './parent-view.controller';

function build(
  links: Array<{
    parentUserId?: string;
    studentUserId: string;
    status: string;
  }>,
) {
  const prisma: any = {
    familyLink: {
      findFirst: jest.fn().mockImplementation(({ where }: any) =>
        Promise.resolve(
          links.find(
            (l) =>
              (l.parentUserId ?? 'p1') === where.parentUserId &&
              l.studentUserId === where.studentUserId &&
              l.status === where.status,
          )
            ? { id: 'l' }
            : null,
        ),
      ),
    },
  };
  const today: any = {
    forChild: jest.fn().mockResolvedValue({ ok: 'today' }),
    weekFor: jest.fn().mockResolvedValue([{ ok: 'week' }]),
  };
  return { today, controller: new ParentViewController(prisma, today) };
}

describe('ParentViewController', () => {
  it('parent without active link gets 404', async () => {
    const { today, controller } = build([]);
    await expect(controller.today({ id: 'p1' }, 'c1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(controller.week({ id: 'p1' }, 'c1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(today.forChild).not.toHaveBeenCalled();
    expect(today.weekFor).not.toHaveBeenCalled();
  });

  it('parent with revoked link to child B but active to child A sees A, 404 for B', async () => {
    const { today, controller } = build([
      { studentUserId: 'A', status: 'ACTIVE' },
      { studentUserId: 'B', status: 'REVOKED' },
    ]);
    await expect(controller.today({ id: 'p1' }, 'A')).resolves.toEqual({
      ok: 'today',
    });
    await expect(controller.week({ id: 'p1' }, 'A')).resolves.toEqual([
      { ok: 'week' },
    ]);
    await expect(controller.today({ id: 'p1' }, 'B')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(controller.week({ id: 'p1' }, 'B')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(today.forChild).toHaveBeenCalledTimes(1);
    expect(today.weekFor).toHaveBeenCalledTimes(1);
  });

  it('a different parent hitting an ACTIVE link gets 404', async () => {
    const { today, controller } = build([
      { parentUserId: 'p1', studentUserId: 'A', status: 'ACTIVE' },
    ]);
    await expect(controller.today({ id: 'p2' }, 'A')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(today.forChild).not.toHaveBeenCalled();
  });
});
